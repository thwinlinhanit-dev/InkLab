import { useEffect, useRef, useState } from "react";
import { useMachine } from "@xstate/react";
import { Play, Pause, RotateCcw, SkipForward, Volume2, VolumeX, CheckCircle2 } from "lucide-react";
import { BeatAudioPlayer } from "../engine/audio/BeatAudioPlayer.ts";
import { estimateWordTimings, resolveInkActionDelayMs } from "../engine/audio/word-timing.ts";
import { beatPlayerMachine, getActiveBeat } from "../engine/beat-machine.ts";
import { PLAYGROUND_DEMO_TIMELINE } from "../engine/demo-timelines.ts";
import { applyInkActionsToElements, InkCanvas } from "../engine/ink/InkCanvas.tsx";
import { getEditorShortcutAction, type ShortcutLikeEvent } from "../engine/shortcuts.ts";
import type { Beat } from "../engine/beat-schema.ts";
import type { CanvasElement } from "../engine/ink/primitives.ts";

function buildElementsBeforeBeat(beats: Beat[], targetIndex: number): CanvasElement[] {
  let acc: CanvasElement[] = [];
  for (let i = 0; i < targetIndex && i < beats.length; i += 1) {
    acc = applyInkActionsToElements(acc, beats[i].inkActions, 0);
  }
  return acc;
}

export function BeatPlaygroundPage() {
  const [snapshot, send] = useMachine(beatPlayerMachine);
  const [elements, setElements] = useState<CanvasElement[]>([]);
  const audioPlayerRef = useRef<BeatAudioPlayer | null>(null);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const prevMachineStateRef = useRef<string>("idle");
  const prevBeatIndexRef = useRef<number>(0);
  const prevPlaybackNonceRef = useRef<number>(0);

  if (!audioPlayerRef.current) {
    audioPlayerRef.current = new BeatAudioPlayer();
  }

  const clearScheduledActions = () => {
    for (const id of timersRef.current) clearTimeout(id);
    timersRef.current = [];
  };

  const activeBeat = getActiveBeat(snapshot.context);
  const machineState = String(snapshot.value);

  useEffect(() => {
    const player = audioPlayerRef.current!;
    const previousState = prevMachineStateRef.current;
    const previousBeatIndex = prevBeatIndexRef.current;
    const previousNonce = prevPlaybackNonceRef.current;
    prevMachineStateRef.current = machineState;
    prevBeatIndexRef.current = snapshot.context.currentIndex;
    prevPlaybackNonceRef.current = snapshot.context.playbackNonce;

    if (machineState === "paused") {
      player.pause();
      clearScheduledActions();
      return;
    }

    if (machineState === "idle" || machineState === "completed" || machineState === "error") {
      player.stop();
      clearScheduledActions();
      return;
    }

    if (machineState === "playing_beat" && activeBeat) {
      const isSameBeatResume =
        previousState === "paused" &&
        previousBeatIndex === snapshot.context.currentIndex &&
        previousNonce === snapshot.context.playbackNonce;

      if (isSameBeatResume) {
        audioPlayerRef.current?.resume();
        return;
      }

      clearScheduledActions();

      const wordTimings =
        activeBeat.wordTimings && activeBeat.wordTimings.length > 0
          ? activeBeat.wordTimings
          : estimateWordTimings(
              activeBeat.speech,
              BeatAudioPlayer.estimateDurationMs(activeBeat.speech, {
                durationMs: activeBeat.durationMs,
                inkActions: activeBeat.inkActions,
              }),
            );

      for (const action of activeBeat.inkActions) {
        const delay = resolveInkActionDelayMs(action, wordTimings);
        const tid = setTimeout(() => {
          setElements((prev) => applyInkActionsToElements(prev, [action], Date.now()));
        }, delay);
        timersRef.current.push(tid);
      }

      player.play({
        audioBase64: activeBeat.audioBase64,
        audioMimeType: activeBeat.audioMimeType,
        speech: activeBeat.speech,
        durationMs: activeBeat.durationMs,
        inkActions: activeBeat.inkActions,
        muted: snapshot.context.isMuted,
        onEnded: () => {
          send({ type: "BEAT_ENDED" });
        },
      });
    }
  }, [
    machineState,
    snapshot.context.currentIndex,
    snapshot.context.playbackNonce,
    snapshot.context.isMuted,
  ]);

  useEffect(() => {
    return () => {
      clearScheduledActions();
      audioPlayerRef.current?.stop();
    };
  }, []);

  // Keyboard shortcut: Space toggles play/pause reflecting the real XState player state.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const action = getEditorShortcutAction(event as unknown as ShortcutLikeEvent);
      if (action !== "toggle_play") return;
      const targetEl = event.target as HTMLElement | null;
      if (
        targetEl &&
        typeof targetEl.closest === "function" &&
        targetEl.closest("button, a, [role='button']")
      ) {
        return;
      }
      if (machineState === "idle") {
        if (!snapshot.context.timeline) return;
        event.preventDefault();
        send({ type: "LOAD_SUCCESS", timeline: PLAYGROUND_DEMO_TIMELINE });
        return;
      }
      if (!snapshot.context.timeline) return;
      event.preventDefault();
      if (machineState === "playing_beat") {
        send({ type: "PAUSE" });
      } else if (machineState === "paused") {
        send({ type: "RESUME" });
      } else if (machineState === "completed" || machineState === "waiting_for_learner") {
        send({ type: "REPLAY_BEAT" });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [machineState, snapshot.context.timeline, send]);

  const startDemo = () => {
    setElements([]);
    send({ type: "LOAD_SUCCESS", timeline: PLAYGROUND_DEMO_TIMELINE });
  };

  const handleReplayBeat = () => {
    const timeline = snapshot.context.timeline;
    if (!timeline) return;
    const replayIndex = machineState === "completed" ? 0 : snapshot.context.currentIndex;
    clearScheduledActions();
    audioPlayerRef.current?.stop();
    setElements(buildElementsBeforeBeat(timeline.beats, replayIndex));
    send({ type: "REPLAY_BEAT" });
  };

  return (
    <main className="max-w-[1120px] mx-auto px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-medium text-primary-700">
            Beat Synchronization Studio · Zero-API Verification
          </p>
          <h1 className="font-display text-2xl font-bold text-slate-900 mt-1">
            Rough.js Ink Canvas &amp; XState Beat Player
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Plays a deterministic 3-beat Python List Aliasing timeline with timed strokes, pause-for-learner gating, and replay controls.
          </p>
        </div>

        <div className="text-xs font-mono text-slate-600 bg-white border border-slate-200 rounded-lg px-3 py-2 tabular-nums">
          State: <span className="font-semibold text-slate-900">{machineState}</span>
          {snapshot.context.timeline
            ? ` · Beat ${snapshot.context.currentIndex + 1}/${snapshot.context.timeline.beats.length}`
            : ""}
        </div>
      </div>

      <InkCanvas
        elements={elements}
        activeSpeech={activeBeat?.speech}
        lessonTitle={snapshot.context.timeline?.lessonTitle}
        isPlaying={machineState === "playing_beat"}
      />

      {machineState === "waiting_for_learner" && activeBeat?.pauseForLearner ? (
        <div className="border border-warning-300 bg-warning-50 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="text-sm text-warning-950">
            <span className="font-semibold">Learner Checkpoint: </span>
            {activeBeat.pauseForLearner.prompt}
          </div>
          <button
            type="button"
            onClick={() => send({ type: "LEARNER_CHECK_PASSED" })}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-primary-700 text-white hover:bg-primary-800 whitespace-nowrap"
          >
            <CheckCircle2 className="w-4 h-4" />
            Verify &amp; Continue
          </button>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={startDemo}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            Play 3-Beat Demo
          </button>

          {machineState === "playing_beat" ? (
            <button
              type="button"
              onClick={() => send({ type: "PAUSE" })}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Pause className="w-3.5 h-3.5" />
              Pause
            </button>
          ) : machineState === "paused" ? (
            <button
              type="button"
              onClick={() => send({ type: "RESUME" })}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              Resume
            </button>
          ) : null}

          <button
            type="button"
            onClick={handleReplayBeat}
            disabled={!snapshot.context.timeline}
            aria-describedby={!snapshot.context.timeline ? "beat-playback-hint" : undefined}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Replay Beat
          </button>

          <button
            type="button"
            onClick={() => send({ type: "SKIP" })}
            disabled={machineState === "idle" || machineState === "completed"}
            aria-describedby={
              machineState === "idle" || machineState === "completed"
                ? "beat-playback-hint"
                : undefined
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
          >
            <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
            Skip Beat
          </button>
        </div>

        <button
          type="button"
          onClick={() => send({ type: "TOGGLE_MUTE" })}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap"
        >
          {snapshot.context.isMuted ? (
            <>
              <VolumeX className="w-3.5 h-3.5" />
              Muted (Timer Mode)
            </>
          ) : (
            <>
              <Volume2 className="w-3.5 h-3.5" />
              Voice Active
            </>
          )}
        </button>
      </div>
      {!snapshot.context.timeline ||
      machineState === "idle" ||
      machineState === "completed" ? (
        <p id="beat-playback-hint" className="text-xs text-slate-600">
          {!snapshot.context.timeline
            ? "Play the 3-beat demo or load a lesson timeline to enable beat controls."
            : machineState === "completed"
              ? "Playback finished. Choose Play 3-Beat Demo to restart the timeline."
              : "Start playback to enable Replay Beat and Skip Beat."}
        </p>
      ) : null}
    </main>
  );
}
