import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { CheckCircle2, Play, Square, Volume2 } from "lucide-react";
import type { Topic } from "../../curriculum/schema.ts";
import type { LabController, LabStateSnapshot } from "../registry.ts";
import {
  CHORD_QUALITIES,
  CIRCLE_OF_FIFTHS,
  INTERVAL_LIBRARY,
  canonicalPitchClass,
  createInitialMusicState,
  describeInterval,
  evaluateMusicCondition,
  getIntervalNotes,
  getPianoKeys,
  getProgressionNotes,
  getScaleNotes,
  getTriadNotes,
  noteToMidi,
  noteToFrequency,
  type ChordQuality,
  type MusicLabState,
} from "./music-logic.ts";

interface Props {
  topic: Topic;
  ref?: Ref<LabController>;
  onStateChange?: (snapshot: LabStateSnapshot) => void;
}

const PIANO_KEYS = getPianoKeys();
const WHITE_KEYS = PIANO_KEYS.filter((k) => !k.isBlack);
const BLACK_KEYS = PIANO_KEYS.filter((k) => k.isBlack).map((k) => {
  const whiteBefore = PIANO_KEYS.filter((w) => !w.isBlack && w.midi < k.midi).length;
  return { ...k, leftPct: (whiteBefore / WHITE_KEYS.length) * 100 };
});

export function MusicTheoryLab({ topic, ref, onStateChange }: Props) {
  const cfg = topic.initialLabConfig ?? {};
  const [state, setState] = useState<MusicLabState>(() => createInitialMusicState(cfg));
  const [lastAction, setLastAction] = useState("loaded_topic");
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [nowPlayingLabel, setNowPlayingLabel] = useState<string | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const activeNodesRef = useRef<OscillatorNode[]>([]);
  const lastHandledNonceRef = useRef(0);

  useEffect(() => {
    setState(createInitialMusicState(topic.initialLabConfig ?? {}));
    setLastAction("loaded_topic");
    setNowPlayingLabel(null);
  }, [topic.id, topic.initialLabConfig]);

  const stopActiveAudio = useCallback(() => {
    for (const osc of activeNodesRef.current) {
      try {
        osc.stop();
      } catch {
        // Oscillator may already have ended.
      }
    }
    activeNodesRef.current = [];
  }, []);

  const ensureAudioContext = useCallback((): AudioContext | null => {
    if (typeof window === "undefined") return null;
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!audioCtxRef.current) {
      audioCtxRef.current = new Ctor();
    }
    return audioCtxRef.current;
  }, []);

  const unlockAudio = useCallback(() => {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    setAudioUnlocked(true);
  }, [ensureAudioContext]);

  const playSequence = useCallback(
    (notes: string[], stepMs = 260) => {
      const ctx = ensureAudioContext();
      if (!ctx || ctx.state !== "running") return;
      stopActiveAudio();
      const start = ctx.currentTime + 0.04;
      notes.forEach((note, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.value = noteToFrequency(note);
        const t0 = start + (idx * stepMs) / 1000;
        const t1 = t0 + 0.42;
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(0.18, t0 + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, t1);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t0);
        osc.stop(t1 + 0.03);
        activeNodesRef.current.push(osc);
      });
    },
    [ensureAudioContext, stopActiveAudio],
  );

  useEffect(() => {
    if (!audioUnlocked) return;
    if (state.playbackNonce === 0 || state.playbackNonce === lastHandledNonceRef.current) return;
    lastHandledNonceRef.current = state.playbackNonce;
    if (state.audioSequence.length === 0) {
      stopActiveAudio();
      setNowPlayingLabel(null);
      return;
    }
    playSequence(state.audioSequence, state.audioSequence.length > 5 ? 180 : 280);
  }, [audioUnlocked, playSequence, state.audioSequence, state.playbackNonce, stopActiveAudio]);

  useEffect(() => {
    return () => {
      stopActiveAudio();
      void audioCtxRef.current?.close().catch(() => {});
    };
  }, [stopActiveAudio]);

  const buildSnapshot = useCallback((): LabStateSnapshot => {
    const summaryText = `Music lab: note=${state.selectedNote}, key=${state.selectedKey} major, interval=${
      state.lastIntervalSemitones === null ? "none" : describeInterval(state.lastIntervalSemitones)
    }, triad=${state.lastTriadRoot && state.lastTriadQuality ? `${state.lastTriadRoot} ${state.lastTriadQuality}` : "none"}, progression=${
      state.lastProgressionDegrees.length > 0 ? `${state.lastProgressionKey ?? state.selectedKey} [${state.lastProgressionDegrees.join("-")}]` : "none"
    }.`;
    return {
      labId: "music-theory",
      summaryText,
      structuredState: { ...state },
      lastUserAction: lastAction,
      error: null,
    };
  }, [lastAction, state]);

  useEffect(() => {
    onStateChange?.(buildSnapshot());
  }, [buildSnapshot, onStateChange]);

  const applyCommand = useCallback(
    (action: string, payload: Record<string, unknown>) => {
      setState((prev) => {
        const nextNonce = prev.playbackNonce + 1;
        if (action === "restore_snapshot") {
          const snap = payload.snapshot && typeof payload.snapshot === "object"
            ? (payload.snapshot as { structuredState?: Record<string, unknown> })
            : null;
          const restored = (snap?.structuredState ?? payload) as Partial<MusicLabState>;
          return { ...prev, ...restored, audioSequence: [], playbackNonce: prev.playbackNonce };
        }
        if (action === "select_note" && typeof payload.note === "string") {
          const note = payload.note.trim();
          return { ...prev, selectedNote: /^[A-Ga-g][#b]?\d$/.test(note) ? note : prev.selectedNote };
        }
        if (action === "select_key" && typeof payload.key === "string") {
          return { ...prev, selectedKey: canonicalPitchClass(payload.key) };
        }
        if (action === "play_note" && typeof payload.note === "string") {
          const note = payload.note.trim();
          if (!/^[A-Ga-g][#b]?\d$/.test(note)) return prev;
          return { ...prev, selectedNote: note, audioSequence: [note], playbackNonce: nextNonce };
        }
        if (action === "play_interval") {
          const semitones = Math.max(0, Math.min(24, Math.round(Number(payload.semitones ?? 7))));
          const root = typeof payload.root === "string" ? payload.root : prev.selectedNote;
          return {
            ...prev,
            lastIntervalRoot: root,
            lastIntervalSemitones: semitones,
            audioSequence: getIntervalNotes(root, semitones),
            playbackNonce: nextNonce,
          };
        }
        if (action === "play_triad") {
          const quality = CHORD_QUALITIES.includes(payload.quality as ChordQuality)
            ? (payload.quality as ChordQuality)
            : "major";
          const root = typeof payload.root === "string" ? canonicalPitchClass(payload.root) : prev.selectedKey;
          return {
            ...prev,
            lastTriadRoot: root,
            lastTriadQuality: quality,
            audioSequence: getTriadNotes(root, quality),
            playbackNonce: nextNonce,
          };
        }
        if (action === "play_progression") {
          const key = typeof payload.key === "string" ? canonicalPitchClass(payload.key) : prev.selectedKey;
          const rawDegrees = Array.isArray(payload.degrees) ? payload.degrees : [1, 4, 5, 1];
          const degrees = rawDegrees
            .map(Number)
            .filter((n) => Number.isFinite(n))
            .map((n) => Math.max(1, Math.min(7, Math.round(n))))
            .slice(0, 12);
          if (degrees.length === 0) return prev;
          return {
            ...prev,
            lastProgressionKey: key,
            lastProgressionDegrees: degrees,
            audioSequence: getProgressionNotes(key, degrees),
            playbackNonce: nextNonce,
          };
        }
        if (action === "stop_audio") {
          return { ...prev, audioSequence: [], playbackNonce: nextNonce };
        }
        return prev;
      });
      if (action === "select_note" || action === "select_key" || action === "restore_snapshot") {
        setNowPlayingLabel(null);
      }
      setLastAction(`labCommand:${action}`);
    },
    [],
  );

  useImperativeHandle(
    ref,
    () => ({
      executeCommand: applyCommand,
      getSnapshot: buildSnapshot,
      checkCondition(expectedCondition: string) {
        return evaluateMusicCondition(state, expectedCondition);
      },
    }),
    [applyCommand, buildSnapshot, state],
  );

  const playNotes = (notes: string[], label: string) => {
    unlockAudio();
    setNowPlayingLabel(label);
    playSequence(notes, notes.length > 5 ? 180 : 300);
  };

  const scaleNotes = getScaleNotes(state.selectedKey);
  const waveformNotes = state.audioSequence.length > 0 ? state.audioSequence.slice(0, 3) : getTriadNotes(state.selectedKey, "major");
  const waveformPoints = Array.from({ length: 120 }, (_, i) => {
    const t = i / 119;
    const sum = waveformNotes.reduce(
      (acc, note) => acc + Math.sin(2 * Math.PI * t * 2 * (noteToMidi(note) / Math.max(1, noteToMidi(waveformNotes[0])))),
      0,
    );
    const y = 60 - (sum / Math.max(1, waveformNotes.length)) * 42;
    return `${(t * 560).toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");

  return (
    <div className="flex flex-col gap-4 w-full">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <Volume2 className={`w-4 h-4 ${audioUnlocked ? "text-success-700" : "text-slate-500"}`} />
          <span className="font-semibold text-slate-800">Music Theory &amp; Ear Training</span>
          <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${audioUnlocked ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-slate-100 text-slate-600"}`}>
            {audioUnlocked ? "Web Audio unlocked" : "Click any key to enable audio"}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {nowPlayingLabel ? (
            <span className="text-xs font-mono text-sky-700 bg-sky-50 border border-sky-200 rounded-md px-2 py-1">{nowPlayingLabel}</span>
          ) : null}
          <button
            type="button"
            onClick={() => {
              applyCommand("stop_audio", {});
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          >
            <Square className="w-3.5 h-3.5" />
            Stop
          </button>
        </div>
      </div>

      {/* Piano */}
      <div className="border border-slate-200 rounded-xl bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-slate-800">Two-Octave Piano (C4 – C6)</span>
          <span className="font-mono text-slate-600">
            Selected: {state.selectedNote} · {noteToFrequency(state.selectedNote).toFixed(2)} Hz · Key: {state.selectedKey} major
          </span>
        </div>
        <div className="relative h-36 sm:h-44 w-full select-none rounded-lg bg-slate-900 p-1.5 overflow-hidden">
          <div className="relative flex h-full w-full gap-[2px]">
            {WHITE_KEYS.map((key) => {
              const selected = key.note === state.selectedNote;
              return (
                <button
                  key={key.note}
                  type="button"
                  aria-label={`Play ${key.note}`}
                  onClick={() => {
                    unlockAudio();
                    setNowPlayingLabel(key.note);
                    playNotes([key.note], key.note);
                    setState((s) => ({ ...s, selectedNote: key.note }));
                    setLastAction(`piano:${key.note}`);
                  }}
                  className={`relative flex-1 rounded-b-md border border-slate-300 pt-1 text-xs font-mono font-semibold transition-colors flex items-end justify-center pb-1.5 ${
                    selected ? "bg-sky-200 text-sky-950" : "bg-white text-slate-500 hover:bg-slate-100"
                  }`}
                >
                  {key.note}
                </button>
              );
            })}
            {BLACK_KEYS.map((key) => {
              const selected = key.note === state.selectedNote;
              return (
                <button
                  key={key.note}
                  type="button"
                  aria-label={`Play ${key.note}`}
                  onClick={() => {
                    unlockAudio();
                    setNowPlayingLabel(key.note);
                    playNotes([key.note], key.note);
                    setState((s) => ({ ...s, selectedNote: key.note }));
                    setLastAction(`piano:${key.note}`);
                  }}
                  style={{ left: `${key.leftPct}%` }}
                  className={`absolute top-0 z-10 h-[62%] w-[5.6%] -translate-x-1/2 rounded-b-md border border-slate-700 pb-1 font-mono text-xs leading-none flex items-end justify-center ${
                    selected ? "bg-primary-700 text-white" : "bg-slate-900 text-slate-300 hover:bg-slate-700"
                  }`}
                >
                  <span className="hidden sm:inline" aria-hidden="true">
                    {key.note}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Circle of Fifths */}
        <div className="border border-slate-200 rounded-xl bg-white p-4 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-800">Circle of Fifths</span>
            <span className="font-mono text-slate-600">{state.selectedKey} major · {scaleNotes.join(" ")}</span>
          </div>
          <div className="relative mx-auto w-full max-w-[250px] aspect-square">
            <div className="absolute inset-[20%] rounded-full border border-dashed border-slate-300 flex items-center justify-center text-center">
              <div>
                <div className="text-2xl font-display font-bold text-slate-900">{state.selectedKey}</div>
                <div className="text-xs text-slate-500">major · {scaleNotes.length} notes</div>
              </div>
            </div>
            {CIRCLE_OF_FIFTHS.map((key, idx) => {
              const angle = (idx / CIRCLE_OF_FIFTHS.length) * Math.PI * 2 - Math.PI / 2;
              const active = canonicalPitchClass(key) === canonicalPitchClass(state.selectedKey);
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    unlockAudio();
                    const canonical = canonicalPitchClass(key);
                    setState((s) => ({ ...s, selectedKey: canonical }));
                    setLastAction(`circle:${canonical}`);
                  }}
                  style={{
                    left: `${50 + 41 * Math.cos(angle)}%`,
                    top: `${50 + 41 * Math.sin(angle)}%`,
                  }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 w-11 h-11 rounded-full text-xs font-mono font-semibold border transition-colors ${
                    active
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {key}
                </button>
              );
            })}
          </div>
        </div>

        {/* Harmonic waveform */}
        <div className="border border-slate-200 rounded-xl bg-white p-4 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-800">Harmonic Waveform</span>
            <span className="font-mono text-slate-600">{waveformNotes.join(" + ")}</span>
          </div>
          <svg viewBox="0 0 560 120" className="w-full h-auto rounded-lg border border-slate-100 bg-[#FAFBFD]" role="img" aria-label="Harmonic waveform of current notes">
            <line x1={0} y1={60} x2={560} y2={60} stroke="#CBD5E1" strokeDasharray="4 4" />
            <polyline points={waveformPoints} fill="none" stroke="#7C3AED" strokeWidth={2.2} strokeLinejoin="round" />
          </svg>
          <div className="grid grid-cols-4 gap-1.5">
            {CHORD_QUALITIES.map((quality) => (
              <button
                key={quality}
                type="button"
                onClick={() => {
                  unlockAudio();
                  const notes = getTriadNotes(state.selectedKey, quality);
                  setNowPlayingLabel(`${state.selectedKey} ${quality}`);
                  playNotes(notes, `${state.selectedKey} ${quality}`);
                  setState((s) => ({
                    ...s,
                    lastTriadRoot: canonicalPitchClass(s.selectedKey),
                    lastTriadQuality: quality,
                    audioSequence: notes,
                    playbackNonce: s.playbackNonce + 1,
                  }));
                  setLastAction(`triad:${quality}`);
                }}
                className={`px-2 py-1.5 text-xs font-medium rounded-lg border capitalize whitespace-nowrap ${
                  state.lastTriadQuality === quality && canonicalPitchClass(state.lastTriadRoot ?? "") === canonicalPitchClass(state.selectedKey)
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {quality}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Intervals & Progressions */}
      <div className="border border-slate-200 rounded-xl bg-white p-4 space-y-3">
        <div className="text-xs font-semibold text-slate-800">Intervals &amp; Chord Progressions</div>
        <div className="flex flex-wrap gap-1.5">
          {INTERVAL_LIBRARY.map((iv) => (
            <button
              key={iv.semitones}
              type="button"
              onClick={() => {
                unlockAudio();
                const notes = getIntervalNotes(state.selectedNote, iv.semitones);
                setNowPlayingLabel(`${state.selectedNote} → +${iv.semitones} (${iv.name})`);
                playNotes(notes, iv.name);
                setState((s) => ({
                  ...s,
                  lastIntervalRoot: s.selectedNote,
                  lastIntervalSemitones: iv.semitones,
                  audioSequence: notes,
                  playbackNonce: s.playbackNonce + 1,
                }));
                setLastAction(`interval:${iv.semitones}`);
              }}
              className={`px-2.5 py-1 text-xs font-medium rounded-md border whitespace-nowrap ${
                state.lastIntervalSemitones === iv.semitones
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {iv.name} (+{iv.semitones})
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {([
            { label: "I – IV – V – I", degrees: [1, 4, 5, 1] },
            { label: "I – V – vi – IV", degrees: [1, 5, 6, 4] },
            { label: "ii – V – I", degrees: [2, 5, 1] },
          ] as const).map((prog) => (
            <button
              key={prog.label}
              type="button"
              onClick={() => {
                unlockAudio();
                const notes = getProgressionNotes(state.selectedKey, prog.degrees);
                setNowPlayingLabel(`${state.selectedKey}: ${prog.label}`);
                playNotes(notes, `${state.selectedKey}: ${prog.label}`);
                setState((s) => ({
                  ...s,
                  lastProgressionKey: canonicalPitchClass(s.selectedKey),
                  lastProgressionDegrees: [...prog.degrees],
                  audioSequence: notes,
                  playbackNonce: s.playbackNonce + 1,
                }));
                setLastAction(`progression:${prog.label}`);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 whitespace-nowrap"
            >
              <Play className="w-3 h-3 text-sky-600" />
              {prog.label}
            </button>
          ))}
        </div>
      </div>

      {topic.quickChecks?.length ? (
        <div className="border border-slate-200 rounded-xl bg-white p-3.5 space-y-2">
          <div className="text-xs font-semibold text-slate-700">Self-Check Milestones</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {topic.quickChecks.map((qc) => {
              const passed = evaluateMusicCondition(state, qc.expectedCondition);
              return (
                <div key={qc.id} className={`flex items-start gap-2 text-xs rounded-lg p-2 border ${passed ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-slate-200 bg-slate-50 text-slate-700"}`}>
                  <CheckCircle2 className={`w-4 h-4 shrink-0 mt-0.5 ${passed ? "text-success-700" : "text-slate-500"}`} />
                  <div><span className="font-medium">{qc.prompt}</span>{passed ? <span className="ml-1.5 font-semibold text-emerald-700">Passed</span> : null}</div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
