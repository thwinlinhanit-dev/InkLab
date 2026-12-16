import { evaluateConditionExpression } from "../condition-expression.ts";

export type ChordQuality = "major" | "minor" | "diminished" | "augmented";

export interface MusicLabState {
  selectedNote: string;
  selectedKey: string;
  lastIntervalSemitones: number | null;
  lastIntervalRoot: string | null;
  lastTriadRoot: string | null;
  lastTriadQuality: ChordQuality | null;
  lastProgressionKey: string | null;
  lastProgressionDegrees: number[];
  /** Notes (scientific pitch names) queued for the most recent audio command. */
  audioSequence: string[];
  /** Incremented on every play command so the UI effect fires exactly once. */
  playbackNonce: number;
}

export const NOTE_PITCH_CLASSES: Record<string, number> = {
  C: 0, "C#": 1, DB: 1, D: 2, "D#": 3, EB: 3, E: 4, F: 5, "F#": 6, GB: 6,
  G: 7, "G#": 8, AB: 8, A: 9, "A#": 10, BB: 10, B: 11,
};

export const CIRCLE_OF_FIFTHS = [
  "C", "G", "D", "A", "E", "B", "F#", "Db", "Ab", "Eb", "Bb", "F",
] as const;

export const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11] as const;
export const MINOR_SCALE = [0, 2, 3, 5, 7, 8, 10] as const;
export const CHORD_INTERVALS: Record<ChordQuality, readonly number[]> = {
  major: [0, 4, 7],
  minor: [0, 3, 7],
  diminished: [0, 3, 6],
  augmented: [0, 4, 8],
};
export const CHORD_QUALITIES: ChordQuality[] = ["major", "minor", "diminished", "augmented"];
export const INTERVAL_LIBRARY: Array<{ semitones: number; name: string }> = [
  { semitones: 1, name: "Minor 2nd" },
  { semitones: 2, name: "Major 2nd" },
  { semitones: 3, name: "Minor 3rd" },
  { semitones: 4, name: "Major 3rd" },
  { semitones: 5, name: "Perfect 4th" },
  { semitones: 7, name: "Perfect 5th" },
  { semitones: 8, name: "Minor 6th" },
  { semitones: 9, name: "Major 6th" },
  { semitones: 12, name: "Octave" },
];

export function canonicalPitchClass(name: string): string {
  const pc = NOTE_PITCH_CLASSES[name.trim().toUpperCase()];
  if (pc === undefined) return "C";
  return ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"][pc];
}

export function noteToMidi(note: string): number {
  const match = /^([A-Ga-g])([#b]?)(-?\d)$/.exec(note.trim());
  if (!match) return 60;
  const key = `${match[1].toUpperCase()}${match[2]}`.toUpperCase();
  const pc = NOTE_PITCH_CLASSES[key] ?? 0;
  const octave = Number(match[3]);
  return 12 * (octave + 1) + pc;
}

export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function noteToFrequency(note: string): number {
  return midiToFrequency(noteToMidi(note));
}

export function midiToNoteName(midi: number): string {
  const rounded = Math.round(midi);
  const pc = ((rounded % 12) + 12) % 12;
  const octave = Math.floor(rounded / 12) - 1;
  return `${["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"][pc]}${octave}`;
}

export function getScaleNotes(key: string, scale: readonly number[] = MAJOR_SCALE): string[] {
  const pc = NOTE_PITCH_CLASSES[key.trim().toUpperCase()] ?? 0;
  const base = 60 + pc;
  return scale.map((step) => midiToNoteName(base + step));
}

/** Two-octave piano keys starting at C4 (25 keys, C4..C6 inclusive). */
export function getPianoKeys(): Array<{ note: string; midi: number; isBlack: boolean }> {
  const keys: Array<{ note: string; midi: number; isBlack: boolean }> = [];
  for (let midi = 60; midi <= 84; midi += 1) {
    const pc = midi % 12;
    keys.push({
      note: midiToNoteName(midi),
      midi,
      isBlack: [1, 3, 6, 8, 10].includes(pc),
    });
  }
  return keys;
}

export function getIntervalNotes(root: string, semitones: number): string[] {
  const midi = noteToMidi(root);
  return [midiToNoteName(midi), midiToNoteName(midi + Math.max(0, Math.min(24, semitones)))];
}

export function getTriadNotes(root: string, quality: ChordQuality): string[] {
  const pc = NOTE_PITCH_CLASSES[root.trim().toUpperCase()] ?? 0;
  const base = 60 + pc;
  return CHORD_INTERVALS[quality].map((step) => midiToNoteName(base + step));
}

/** Builds a diatonic progression using 1-based scale degrees, e.g. [1, 4, 5, 1]. */
export function getProgressionNotes(key: string, degrees: readonly number[]): string[] {
  const scale = getScaleNotes(key, MAJOR_SCALE);
  const notes: string[] = [];
  for (const degree of degrees) {
    const d = Math.max(1, Math.min(7, Math.round(degree)));
    const root = scale[d - 1];
    const rootMidi = noteToMidi(root);
    notes.push(
      midiToNoteName(rootMidi),
      midiToNoteName(rootMidi + MAJOR_SCALE[2]),
      midiToNoteName(rootMidi + MAJOR_SCALE[4]),
    );
  }
  return notes;
}

export function describeInterval(semitones: number): string {
  return INTERVAL_LIBRARY.find((i) => i.semitones === semitones)?.name ?? `${semitones} semitones`;
}

export function createInitialMusicState(cfg: Record<string, unknown>): MusicLabState {
  const rawNote = typeof cfg.selectedNote === "string" ? cfg.selectedNote : "C4";
  return {
    selectedNote: /^[A-Ga-g][#b]?\d$/.test(rawNote) ? rawNote : "C4",
    selectedKey: typeof cfg.selectedKey === "string" ? canonicalPitchClass(cfg.selectedKey) : "C",
    lastIntervalSemitones: typeof cfg.lastIntervalSemitones === "number" ? cfg.lastIntervalSemitones : null,
    lastIntervalRoot: typeof cfg.lastIntervalRoot === "string" ? cfg.lastIntervalRoot : null,
    lastTriadRoot: typeof cfg.lastTriadRoot === "string" ? cfg.lastTriadRoot : null,
    lastTriadQuality:
      typeof cfg.lastTriadQuality === "string" && CHORD_QUALITIES.includes(cfg.lastTriadQuality as ChordQuality)
        ? (cfg.lastTriadQuality as ChordQuality)
        : null,
    lastProgressionKey: typeof cfg.lastProgressionKey === "string" ? canonicalPitchClass(cfg.lastProgressionKey) : null,
    lastProgressionDegrees: Array.isArray(cfg.lastProgressionDegrees)
      ? cfg.lastProgressionDegrees.map(Number).filter((n) => Number.isFinite(n)).slice(0, 12)
      : [],
    audioSequence: [],
    playbackNonce: 0,
  };
}

function evalSingleMusicCondition(state: MusicLabState, atom: string): boolean {
  const trimmed = atom.trim();
  if (!trimmed) return false;
  const [kind, rawArg = ""] = trimmed.split(":");
  if (kind === "note_is") return state.selectedNote.toUpperCase() === rawArg.trim().toUpperCase();
  if (kind === "key_is") return canonicalPitchClass(state.selectedKey) === canonicalPitchClass(rawArg);
  if (kind === "interval_semitones") {
    return state.lastIntervalSemitones !== null && state.lastIntervalSemitones === Number(rawArg);
  }
  if (kind === "interval_near") {
    const [target, tol] = rawArg.split(",").map(Number);
    return (
      state.lastIntervalSemitones !== null &&
      Math.abs(state.lastIntervalSemitones - target) <= (Number.isNaN(tol) ? 0 : tol)
    );
  }
  if (kind === "triad_quality") {
    const list = rawArg.split("|");
    return state.lastTriadQuality !== null && list.includes(state.lastTriadQuality);
  }
  if (kind === "triad_root_is") {
    if (!state.lastTriadRoot) return false;
    return canonicalPitchClass(state.lastTriadRoot) === canonicalPitchClass(rawArg);
  }
  if (kind === "progression_length_gte") return state.lastProgressionDegrees.length >= Number(rawArg);
  if (kind === "progression_length_lte") return state.lastProgressionDegrees.length <= Number(rawArg);
  if (kind === "progression_contains_degree") {
    return state.lastProgressionDegrees.includes(Number(rawArg));
  }
  if (kind === "progression_key_is") {
    return state.lastProgressionKey !== null && canonicalPitchClass(state.lastProgressionKey) === canonicalPitchClass(rawArg);
  }
  if (kind === "has_notes") return state.audioSequence.length > 0;
  if (kind === "note_octave_gte") return Math.floor(noteToMidi(state.selectedNote) / 12) - 1 >= Number(rawArg);
  if (kind === "note_octave_lte") return Math.floor(noteToMidi(state.selectedNote) / 12) - 1 <= Number(rawArg);
  return false;
}

export function evaluateMusicCondition(state: MusicLabState, expectedCondition: string): boolean {
  return evaluateConditionExpression(expectedCondition, (atom) =>
    evalSingleMusicCondition(state, atom),
  );
}
