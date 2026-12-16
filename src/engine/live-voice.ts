import { GoogleGenAI, Modality, type LiveServerMessage } from "@google/genai";
import { InkActionSchema, type InkAction } from "./beat-schema.ts";

interface LiveSessionLike {
  sendRealtimeInput(params: Parameters<ReturnType<GoogleGenAI["live"]["connect"]> extends Promise<infer S> ? never : never>): void;
}

interface SessionHandle {
  sendRealtimeInput(params: { audio?: { data: string; mimeType: string } }): void;
  sendToolResponse(params: {
    functionResponses: Array<{ id?: string; name?: string; response: Record<string, unknown> }>;
  }): void;
  close(): void;
}

export interface LiveVoiceCallbacks {
  onInkActions?: (actions: InkAction[]) => void;
  onLabCommand?: (action: string, payload: Record<string, unknown>) => void;
  onInterrupt?: () => void;
  onStatus?: (status: "open" | "closed" | "error", detail?: string) => void;
  onTranscript?: (text: string) => void;
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * Optional Live Voice conversation over Gemini Live using an ephemeral server
 * token (never a long-lived credential). Mic capture and playback audio are
 * handled with native Web Audio; tool calls are validated through InkLab's
 * InkActionSchema before touching the stage or lab.
 */
export class LiveVoiceSession {
  private session: SessionHandle | null = null;
  private callbacks: LiveVoiceCallbacks = {};
  private mediaStream: MediaStream | null = null;
  private inputCtx: AudioContext | null = null;
  private outputCtx: AudioContext | null = null;
  private inputSource: MediaStreamAudioSourceNode | null = null;
  private inputProcessor: ScriptProcessorNode | null = null;
  private inputGain: GainNode | null = null;
  private activeSources = new Set<AudioBufferSourceNode>();
  private playbackTime = 0;
  private stopped = false;
  private readonly outputRate = 24000;

  async start(params: {
    token: string;
    model: string;
    callbacks: LiveVoiceCallbacks;
  }): Promise<void> {
    this.callbacks = params.callbacks;
    this.stopped = false;

    this.mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
    });

    const client = new GoogleGenAI({ apiKey: params.token });
    const session = await client.live.connect({
      model: params.model,
      config: { responseModalities: [Modality.AUDIO] },
      callbacks: {
        onopen: () => this.callbacks.onStatus?.("open"),
        onmessage: (message) => this.handleMessage(message),
        onerror: (event) => {
          const detail = event instanceof ErrorEvent ? event.message : "Live voice error";
          this.callbacks.onStatus?.("error", detail);
        },
        onclose: () => {
          this.callbacks.onStatus?.("closed");
        },
      },
    });
    if (this.stopped) {
      session.close();
      return;
    }
    this.session = session as unknown as SessionHandle;

    const AudioCtor: typeof AudioContext =
      window.AudioContext ||
      ((window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext);
    this.inputCtx = new AudioCtor({ sampleRate: 16000 });
    this.inputSource = this.inputCtx.createMediaStreamSource(this.mediaStream);
    this.inputProcessor = this.inputCtx.createScriptProcessor(4096, 1, 1);
    this.inputGain = this.inputCtx.createGain();
    this.inputGain.gain.value = 0;

    this.inputProcessor.onaudioprocess = (event) => {
      if (this.stopped || !this.session) return;
      const input = event.inputBuffer.getChannelData(0);
      const pcm16 = new Int16Array(input.length);
      for (let i = 0; i < input.length; i += 1) {
        const sample = Math.max(-1, Math.min(1, input[i]));
        pcm16[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
      }
      try {
        this.session.sendRealtimeInput({
          audio: {
            data: bytesToBase64(new Uint8Array(pcm16.buffer)),
            mimeType: "audio/pcm;rate=16000",
          },
        });
      } catch {
        // Socket may have closed mid-stream.
      }
    };
    this.inputSource.connect(this.inputProcessor);
    this.inputProcessor.connect(this.inputGain);
    this.inputGain.connect(this.inputCtx.destination);
  }

  private handleMessage(message: LiveServerMessage): void {
    if (this.stopped) return;
    const content = message.serverContent;
    if (content?.interrupted) {
      this.stopPlayback();
      this.callbacks.onInterrupt?.();
    }
    const parts = content?.modelTurn?.parts ?? [];
    for (const part of parts) {
      const inline = part.inlineData;
      if (inline?.data && typeof inline.mimeType === "string" && inline.mimeType.startsWith("audio/pcm")) {
        this.playPcm(inline.data, inline.mimeType);
      }
      if (typeof part.text === "string" && part.text.trim()) {
        this.callbacks.onTranscript?.(part.text);
      }
    }
    const calls = message.toolCall?.functionCalls;
    if (calls && calls.length > 0) {
      this.handleToolCalls(calls);
    }
  }

  private handleToolCalls(
    calls: Array<{ id?: string; name?: string; args?: Record<string, unknown> }>,
  ): void {
    const responses: Array<{ id?: string; name?: string; response: Record<string, unknown> }> = [];
    for (const call of calls.slice(0, 6)) {
      let result: Record<string, unknown> = { ok: false };
      if (call.name === "apply_ink_actions") {
        const rawActions = Array.isArray(call.args?.actions) ? call.args.actions : [];
        const valid: InkAction[] = [];
        for (const raw of rawActions.slice(0, 4)) {
          const parsed = InkActionSchema.safeParse(raw);
          if (parsed.success && parsed.data.tool !== "background_image") {
            valid.push(parsed.data);
          }
        }
        if (valid.length > 0) this.callbacks.onInkActions?.(valid);
        result = { ok: true, applied: valid.length };
      } else if (call.name === "run_lab_command") {
        const action = typeof call.args?.action === "string" ? call.args.action : "";
        const payload =
          call.args?.payload &&
          typeof call.args.payload === "object" &&
          !Array.isArray(call.args.payload)
            ? (call.args.payload as Record<string, unknown>)
            : {};
        if (action) this.callbacks.onLabCommand?.(action, payload);
        result = { ok: Boolean(action) };
      }
      responses.push({ id: call.id, name: call.name, response: result });
    }
    if (responses.length > 0 && this.session) {
      try {
        this.session.sendToolResponse({ functionResponses: responses });
      } catch {
        // ignore closed socket
      }
    }
  }

  private ensureOutputContext(): AudioContext | null {
    if (this.outputCtx) return this.outputCtx;
    try {
      const AudioCtor: typeof AudioContext =
        window.AudioContext ||
        ((window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext);
      this.outputCtx = new AudioCtor({ sampleRate: this.outputRate });
    } catch {
      this.outputCtx = null;
    }
    return this.outputCtx;
  }

  private playPcm(base64: string, mimeType: string): void {
    const ctx = this.ensureOutputContext();
    if (!ctx) return;
    const rateMatch = mimeType.match(/rate=(\d+)/);
    const sampleRate = rateMatch ? Number(rateMatch[1]) : this.outputRate;
    try {
      const bytes = base64ToBytes(base64);
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const sampleCount = Math.floor(bytes.byteLength / 2);
      if (sampleCount <= 0) return;
      const buffer = ctx.createBuffer(1, sampleCount, sampleRate);
      const channel = buffer.getChannelData(0);
      channel[0] = 0;
      channel[0] = view.getInt16(0, true) / 32768;
      for (let i = 1; i < sampleCount; i += 1) {
        channel[i] = view.getInt16(i * 2, true) / 32768;
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      const startAt = Math.max(ctx.currentTime + 0.02, this.playbackTime);
      source.start(startAt);
      this.playbackTime = startAt + buffer.duration;
      this.activeSources.add(source);
      source.onended = () => this.activeSources.delete(source);
      if (ctx.state === "suspended") {
        void ctx.resume().catch(() => {});
      }
    } catch {
      // Ignore malformed audio frames.
    }
  }

  stopPlayback(): void {
    for (const source of this.activeSources) {
      try {
        source.stop();
      } catch {
        // already stopped
      }
    }
    this.activeSources.clear();
    this.playbackTime = 0;
  }

  stop(): void {
    this.stopped = true;
    this.stopPlayback();
    try {
      this.session?.close();
    } catch {
      // ignore
    }
    this.session = null;
    if (this.inputSource) {
      try {
        this.inputSource.disconnect();
      } catch {
        // ignore
      }
      this.inputSource = null;
    }
    if (this.inputProcessor) {
      this.inputProcessor.onaudioprocess = null;
      try {
        this.inputProcessor.disconnect();
      } catch {
        // ignore
      }
      this.inputProcessor = null;
    }
    if (this.inputGain) {
      try {
        this.inputGain.disconnect();
      } catch {
        // ignore
      }
      this.inputGain = null;
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => track.stop());
      this.mediaStream = null;
    }
    if (this.inputCtx) {
      void this.inputCtx.close().catch(() => {});
      this.inputCtx = null;
    }
    if (this.outputCtx) {
      void this.outputCtx.close().catch(() => {});
      this.outputCtx = null;
    }
  }
}
