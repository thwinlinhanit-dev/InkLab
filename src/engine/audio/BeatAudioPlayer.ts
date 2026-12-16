export interface InkTiming {
  delayMs?: number;
  durationMs?: number;
}

export interface BeatDurationSource extends InkTiming {
  inkActions?: ReadonlyArray<InkTiming>;
  actions?: ReadonlyArray<InkTiming>;
}

export type BeatDurationInput = number | ReadonlyArray<InkTiming> | BeatDurationSource;

export interface BeatPlaybackOptions {
  audioBase64?: string;
  audioMimeType?: string;
  speech: string;
  durationMs?: number;
  inkActions?: ReadonlyArray<InkTiming>;
  muted: boolean;
  onEnded: () => void;
}

type SpeechApi = Pick<SpeechSynthesis, "speak" | "cancel" | "pause" | "resume">;

/**
 * Synchronizes beat audio playback with a clean silent timer fallback when
 * audio is omitted, muted, or blocked by browser autoplay rules.
 *
 * When Gemini TTS is unavailable (keyless free/local providers), beats speak
 * through the browser's built-in speech synthesis instead of staying silent.
 */
export class BeatAudioPlayer {
  private audioEl: HTMLAudioElement | null = null;
  private timerId: ReturnType<typeof setTimeout> | null = null;
  private remainingMs = 0;
  private startedAt = 0;
  private onEndedCallback: (() => void) | null = null;
  private isPaused = false;
  private usingTimer = false;
  private audioUnlocked = false;
  private usingBrowserSpeech = false;
  private speechGeneration = 0;

  static estimateDurationMs(speech: string, input?: BeatDurationInput): number {
    const speechEstimate = Math.max(2000, Math.min(9500, speech.length * 55));
    const isInkList = (value: unknown): value is ReadonlyArray<InkTiming> =>
      Array.isArray(value);
    let durationFloor = 0;
    let inkActions: ReadonlyArray<InkTiming> = [];

    if (typeof input === "number") {
      durationFloor = Number.isFinite(input) ? Math.max(0, input) : 0;
    } else if (isInkList(input)) {
      inkActions = input;
    } else if (input && typeof input === "object") {
      if (typeof input.durationMs === "number" && Number.isFinite(input.durationMs)) {
        durationFloor = Math.max(0, input.durationMs);
      }
      if (isInkList(input.inkActions)) {
        inkActions = input.inkActions;
      } else if (isInkList(input.actions)) {
        inkActions = input.actions;
      } else if (typeof input.delayMs === "number") {
        inkActions = [input];
      }
    }

    const lastInkEndMs = inkActions.reduce((maxEnd, action) => {
      if (!action) return maxEnd;
      const delayMs =
        typeof action.delayMs === "number" && Number.isFinite(action.delayMs)
          ? Math.max(0, action.delayMs)
          : 0;
      const durationMs =
        typeof action.durationMs === "number" && Number.isFinite(action.durationMs)
          ? Math.max(0, action.durationMs)
          : 0;
      return Math.max(maxEnd, delayMs + durationMs);
    }, 0);

    return Math.max(
      speechEstimate,
      durationFloor,
      lastInkEndMs > 0 ? lastInkEndMs + 300 : 0,
    );
  }

  /** True when this browser can speak a beat without Gemini audio. */
  static isBrowserSpeechSupported(): boolean {
    return (
      typeof globalThis.SpeechSynthesisUtterance === "function" &&
      Boolean((globalThis as { speechSynthesis?: unknown }).speechSynthesis)
    );
  }

  /**
   * Must be called synchronously inside a user gesture (click/submit) before
   * awaiting network responses so later beat audio is allowed to autoplay.
   */
  unlock(): void {
    if (this.audioUnlocked) return;
    this.audioUnlocked = true;
    try {
      // Tiny silent WAV data URI used purely to unlock the element playback channel.
      const silentAudio = new Audio(
        "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAABErAAABAAgAZGF0YQAAAAA=",
      );
      silentAudio.muted = true;
      void silentAudio
        .play()
        .then(() => silentAudio.pause())
        .catch(() => {});
    } catch {
      // Ignore environments without HTMLAudioElement support.
    }
    try {
      // Chrome also requires a gesture before the first utterance on some
      // platforms; an empty one primes the queue without making noise.
      if (BeatAudioPlayer.isBrowserSpeechSupported()) {
        const primer = new SpeechSynthesisUtterance(" ");
        primer.volume = 0;
        this.speechApi()?.speak(primer);
      }
    } catch {
      // Ignore environments without speech synthesis support.
    }
  }

  play(opts: BeatPlaybackOptions): void {
    this.stop();
    this.isPaused = false;
    this.onEndedCallback = opts.onEnded;

    const fallbackMs = BeatAudioPlayer.estimateDurationMs(opts.speech, {
      durationMs: opts.durationMs,
      inkActions: opts.inkActions,
    });

    if (opts.muted) {
      this.startTimerFallback(fallbackMs);
      return;
    }

    if (opts.audioBase64) {
      const mime = opts.audioMimeType || "audio/wav";
      const src = `data:${mime};base64,${opts.audioBase64}`;
      const audio = new Audio(src);
      this.audioEl = audio;
      this.usingTimer = false;

      audio.onended = () => {
        if (!this.isPaused && this.audioEl === audio) {
          this.cleanup();
          opts.onEnded();
        }
      };

      audio.onerror = () => {
        if (this.audioEl !== audio) return;
        this.clearAudioOnly();
        if (!this.tryBrowserSpeech(opts.speech, fallbackMs)) {
          this.startTimerFallback(fallbackMs);
        }
      };

      audio.play().catch(() => {
        // Autoplay restriction or unsupported codec: speak with the browser
        // when possible, otherwise seamlessly use the silent timer.
        if (this.audioEl !== audio) return;
        this.clearAudioOnly();
        if (!this.tryBrowserSpeech(opts.speech, fallbackMs)) {
          this.startTimerFallback(fallbackMs);
        }
      });
      return;
    }

    if (this.tryBrowserSpeech(opts.speech, fallbackMs)) return;
    this.startTimerFallback(fallbackMs);
  }

  private speechApi(): SpeechApi | null {
    return (
      (globalThis as { speechSynthesis?: SpeechApi }).speechSynthesis ?? null
    );
  }

  /**
   * Speaks `speech` with the Web Speech API. Returns false when unsupported so
   * the caller can fall back to the silent timer.
   */
  private tryBrowserSpeech(speech: string, fallbackMs: number): boolean {
    const text = speech.trim();
    const api = this.speechApi();
    const UtteranceCtor = globalThis.SpeechSynthesisUtterance;
    if (!text || !api || typeof UtteranceCtor !== "function") return false;

    this.clearAudioOnly();
    this.clearBrowserSpeech();
    this.clearTimer();
    this.usingTimer = false;
    this.usingBrowserSpeech = true;
    const generation = ++this.speechGeneration;
    // Speech is usually slower than the visual estimate; the watchdog keeps a
    // stalled or silently-blocked engine from hanging the beat.
    const watchdogMs = Math.min(180_000, Math.max(fallbackMs, text.length * 90 + 2_000));

    try {
      const utterance = new UtteranceCtor(text);
      utterance.lang = "en-US";
      utterance.rate = 1;
      utterance.pitch = 1;
      utterance.onend = () => {
        if (generation !== this.speechGeneration || this.isPaused) return;
        this.cleanup();
        this.onEndedCallback?.();
      };
      utterance.onerror = () => {
        if (generation !== this.speechGeneration) return;
        this.startTimerFallback(Math.min(fallbackMs, 4000));
      };
      this.startWatchdog(watchdogMs);
      api.speak(utterance);
      return true;
    } catch {
      this.clearBrowserSpeech();
      this.clearTimer();
      return false;
    }
  }

  private startWatchdog(ms: number): void {
    this.clearTimer();
    this.remainingMs = ms;
    this.startedAt = Date.now();
    this.timerId = setTimeout(() => {
      this.timerId = null;
      this.cleanup();
      this.onEndedCallback?.();
    }, ms);
  }

  private startTimerFallback(ms: number): void {
    this.clearAudioOnly();
    this.clearBrowserSpeech();
    this.clearTimer();
    this.usingTimer = true;
    this.remainingMs = ms;
    this.startedAt = Date.now();
    this.timerId = setTimeout(() => {
      this.timerId = null;
      this.cleanup();
      this.onEndedCallback?.();
    }, ms);
  }

  pause(): void {
    if (this.isPaused) return;
    this.isPaused = true;

    if (this.audioEl && !this.usingTimer) {
      this.audioEl.pause();
    } else if (this.usingTimer && this.timerId !== null) {
      clearTimeout(this.timerId);
      this.timerId = null;
      const elapsed = Date.now() - this.startedAt;
      this.remainingMs = Math.max(250, this.remainingMs - elapsed);
    } else if (this.usingBrowserSpeech) {
      try {
        this.speechApi()?.pause();
      } catch {
        // ignore
      }
      if (this.timerId !== null) {
        clearTimeout(this.timerId);
        this.timerId = null;
        const elapsed = Date.now() - this.startedAt;
        this.remainingMs = Math.max(250, this.remainingMs - elapsed);
      }
    }
  }

  resume(): void {
    if (!this.isPaused) return;
    this.isPaused = false;

    if (this.audioEl && !this.usingTimer) {
      this.audioEl.play().catch(() => {
        this.startTimerFallback(Math.max(1200, this.remainingMs || 2200));
      });
    } else if (this.usingTimer) {
      this.startedAt = Date.now();
      this.timerId = setTimeout(() => {
        this.timerId = null;
        this.cleanup();
        this.onEndedCallback?.();
      }, this.remainingMs);
    } else if (this.usingBrowserSpeech) {
      try {
        this.speechApi()?.resume();
      } catch {
        // ignore
      }
      if (this.timerId === null) {
        this.startedAt = Date.now();
        this.timerId = setTimeout(() => {
          this.timerId = null;
          this.cleanup();
          this.onEndedCallback?.();
        }, Math.max(1200, this.remainingMs || 2200));
      }
    }
  }

  stop(): void {
    this.isPaused = false;
    this.cleanup();
    this.onEndedCallback = null;
  }

  private clearAudioOnly(): void {
    if (this.audioEl) {
      this.audioEl.onended = null;
      this.audioEl.onerror = null;
      try {
        this.audioEl.pause();
      } catch {
        // ignore
      }
      this.audioEl = null;
    }
  }

  private clearTimer(): void {
    if (this.timerId !== null) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
  }

  private clearBrowserSpeech(): void {
    if (!this.usingBrowserSpeech) return;
    this.usingBrowserSpeech = false;
    this.speechGeneration += 1;
    try {
      this.speechApi()?.cancel();
    } catch {
      // ignore
    }
  }

  private cleanup(): void {
    this.clearAudioOnly();
    this.clearTimer();
    this.clearBrowserSpeech();
    this.usingTimer = false;
  }
}
