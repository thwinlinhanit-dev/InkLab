import type { WordTiming } from "../beat-schema.ts";

interface TimedInkAction {
  delayMs?: number;
  wordCue?: string;
}

function normalizeWord(word: string): string {
  return word.toLowerCase().replace(/[^a-z0-9']/g, "");
}

/**
 * Resolves the trigger delay for an ink action. When the beat has TTS word
 * timings and the action declares a `wordCue`, the action fires when that word
 * is spoken. Otherwise it falls back to the authored `delayMs`.
 */
export function resolveInkActionDelayMs(
  action: TimedInkAction,
  wordTimings: ReadonlyArray<WordTiming> | undefined | null,
): number {
  const fallback = typeof action.delayMs === "number" && Number.isFinite(action.delayMs)
    ? Math.max(0, action.delayMs)
    : 0;
  if (!action.wordCue || !wordTimings || wordTimings.length === 0) return fallback;

  const cue = normalizeWord(action.wordCue);
  if (!cue) return fallback;

  const sorted = [...wordTimings].sort((a, b) => a.startMs - b.startMs);
  // Prefer an exact word match; otherwise a phrase cue matches its first word.
  const exact = sorted.find((t) => normalizeWord(t.word) === cue);
  if (exact) return Math.max(0, exact.startMs);
  const firstCueWord = normalizeWord(action.wordCue.split(/\s+/)[0] ?? "");
  const prefix = sorted.find((t) => normalizeWord(t.word) === firstCueWord);
  if (prefix) return Math.max(0, prefix.startMs);
  return fallback;
}

/**
 * Deterministic estimated word timings used when the TTS provider returns
 * audio without word-level timestamps. Timing data is proportional to speech
 * length; when audio is absent the client simply keeps using delayMs.
 */
export function estimateWordTimings(speech: string, durationMs: number): WordTiming[] {
  const words = speech.trim().split(/\s+/).filter(Boolean).slice(0, 80);
  if (words.length === 0 || durationMs <= 0) return [];
  const totalChars = words.reduce((sum, w) => sum + Math.max(1, w.length + 1), 0);
  let cursor = 0;
  return words.map((word) => {
    const span = (Math.max(1, word.length + 1) / totalChars) * durationMs;
    const startMs = Math.round(cursor);
    cursor += span;
    return { word, startMs, endMs: Math.round(cursor) };
  });
}
