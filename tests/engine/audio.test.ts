import { afterEach, describe, expect, it, vi } from "vitest";
import { BeatAudioPlayer } from "../../src/engine/audio/BeatAudioPlayer.ts";

describe("BeatAudioPlayer duration estimation", () => {
  it("keeps the legacy speech-only fallback", () => {
    expect(BeatAudioPlayer.estimateDurationMs("Hi")).toBe(2000);
    expect(BeatAudioPlayer.estimateDurationMs("A".repeat(400))).toBe(9500);
  });

  it("waits for the last ink action plus a 300ms settle buffer", () => {
    const actions = [
      { delayMs: 0, durationMs: 400 },
      { delayMs: 4300, durationMs: 600 },
    ];
    expect(BeatAudioPlayer.estimateDurationMs("Short narration", actions)).toBe(5200);
    expect(
      BeatAudioPlayer.estimateDurationMs("Short narration", { inkActions: actions }),
    ).toBe(5200);
    expect(
      BeatAudioPlayer.estimateDurationMs("A".repeat(400), { inkActions: actions }),
    ).toBe(9500);
    expect(BeatAudioPlayer.estimateDurationMs("Short", 6200)).toBe(6200);
  });
});

class FakeUtterance {
  text: string;
  lang = "";
  rate = 1;
  pitch = 1;
  volume = 1;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(text: string) {
    this.text = text;
  }
}

interface SpeechMock {
  speak: ReturnType<typeof vi.fn>;
  cancel: ReturnType<typeof vi.fn>;
  pause: ReturnType<typeof vi.fn>;
  resume: ReturnType<typeof vi.fn>;
}

function installBrowserSpeech(): { api: SpeechMock; utterances: FakeUtterance[] } {
  const utterances: FakeUtterance[] = [];
  const api: SpeechMock = {
    speak: vi.fn((utterance: FakeUtterance) => utterances.push(utterance)),
    cancel: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
  };
  vi.stubGlobal("speechSynthesis", api);
  vi.stubGlobal("SpeechSynthesisUtterance", FakeUtterance);
  return { api, utterances };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("BeatAudioPlayer browser speech fallback", () => {
  it("speaks a beat through the Web Speech API when Gemini audio is absent", () => {
    const { api, utterances } = installBrowserSpeech();
    const player = new BeatAudioPlayer();
    const onEnded = vi.fn();

    player.play({ speech: "A pointer is just an address.", muted: false, onEnded });

    expect(BeatAudioPlayer.isBrowserSpeechSupported()).toBe(true);
    expect(api.speak).toHaveBeenCalledTimes(1);
    expect(utterances[0].text).toBe("A pointer is just an address.");
    expect(utterances[0].lang).toBe("en-US");
    expect(onEnded).not.toHaveBeenCalled();

    utterances[0].onend?.();
    expect(onEnded).toHaveBeenCalledTimes(1);
  });

  it("stays silent when the learner has muted voice", () => {
    vi.useFakeTimers();
    const { api } = installBrowserSpeech();
    const player = new BeatAudioPlayer();
    const onEnded = vi.fn();

    player.play({ speech: "Hi", muted: true, onEnded });

    expect(api.speak).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1999);
    expect(onEnded).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onEnded).toHaveBeenCalledTimes(1);
  });

  it("uses the silent timer when speech synthesis is unsupported", () => {
    vi.useFakeTimers();
    vi.stubGlobal("speechSynthesis", undefined);
    vi.stubGlobal("SpeechSynthesisUtterance", undefined);
    const player = new BeatAudioPlayer();
    const onEnded = vi.fn();

    player.play({ speech: "Hi", muted: false, onEnded });

    expect(BeatAudioPlayer.isBrowserSpeechSupported()).toBe(false);
    vi.advanceTimersByTime(2000);
    expect(onEnded).toHaveBeenCalledTimes(1);
  });

  it("falls back to the timer when the speech engine errors", () => {
    vi.useFakeTimers();
    const { utterances } = installBrowserSpeech();
    const player = new BeatAudioPlayer();
    const onEnded = vi.fn();

    player.play({ speech: "Hi", muted: false, onEnded });
    utterances[0].onerror?.();

    vi.advanceTimersByTime(2000);
    expect(onEnded).toHaveBeenCalledTimes(1);
  });

  it("cancels speech on stop and ignores stale end events", () => {
    const { api, utterances } = installBrowserSpeech();
    const player = new BeatAudioPlayer();
    const onEnded = vi.fn();

    player.play({ speech: "Stop me", muted: false, onEnded });
    player.stop();

    expect(api.cancel).toHaveBeenCalled();
    utterances[0].onend?.();
    expect(onEnded).not.toHaveBeenCalled();
  });

  it("pauses and resumes browser speech", () => {
    const { api } = installBrowserSpeech();
    const player = new BeatAudioPlayer();
    const onEnded = vi.fn();

    player.play({ speech: "Pause me", muted: false, onEnded });
    player.pause();
    expect(api.pause).toHaveBeenCalledTimes(1);

    player.resume();
    expect(api.resume).toHaveBeenCalledTimes(1);
    expect(onEnded).not.toHaveBeenCalled();
    player.stop();
  });
});
