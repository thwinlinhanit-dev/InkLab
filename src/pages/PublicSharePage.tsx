import { useEffect, useRef, useState } from "react";
import { useMachine } from "@xstate/react";
import { ArrowLeft, Pause, Play, RotateCcw, SkipForward } from "lucide-react";
import { BeatAudioPlayer } from "../engine/audio/BeatAudioPlayer.ts";
import { resolveInkActionDelayMs } from "../engine/audio/word-timing.ts";
import { beatPlayerMachine, getActiveBeat } from "../engine/beat-machine.ts";
import type { Beat, BeatTimeline } from "../engine/beat-schema.ts";
import { applyInkActionsToElements, InkCanvas } from "../engine/ink/InkCanvas.tsx";
import type { CanvasElement } from "../engine/ink/primitives.ts";
import type { LabStateSnapshot } from "../labs/registry.ts";

interface PublicShareProjection {
  shareId: string;
  version: number;
  topicTitle: string;
  lessonTitle: string;
  beats: Beat[];
  initialLabSnapshot?: LabStateSnapshot;
  publishedAt: string;
}

interface PublicSharePageProps {
  shareId: string;
  onNavigate: (path: string) => void;
}

function buildElementsBeforeBeat(beats: Beat[], targetIndex: number): CanvasElement[] {
  let acc: CanvasElement[] = [];
  for (let i = 0; i < targetIndex && i < beats.length; i += 1) {
    acc = applyInkActionsToElements(acc, beats[i].inkActions, 0);
  }
  return acc;
}

export function PublicSharePage({ shareId, onNavigate }: PublicSharePageProps) {
  const [share, setShare] = useState<PublicShareProjection | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [started, setStarted] = useState(false);

  const [snapshot, send] = useMachine(beatPlayerMachine);
  const [elements, setElements] = useState<CanvasElement[]>([]);
  const audioPlayerRef = useRef<BeatAudioPlayer | null>(null);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const prevStateRef = useRef("idle");
  const prevBeatIndexRef = useRef(0);
  const prevNonceRef = useRef(0);
  if (!audioPlayerRef.current) {
    audioPlayerRef.current = new BeatAudioPlayer();
  }

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(null);
    setShare(null);
    setStarted(false);
    send({ type: "RESET" });
    setElements([]);

    fetch(`/api/shares/${encodeURIComponent(shareId)}`, { signal: controller.signal })
      .then(async (res) => {
        const payload = (await res.json().catch(() => ({}))) as Partial<PublicShareProjection> & {
          error?: string;
        };
        if (!res.ok) {
          throw new Error(payload.error || "Share link not found.");
        }
        if (!Array.isArray(payload.beats) || typeof payload.lessonTitle !== "string") {
          throw new Error("Share link is malformed.");
        }
        setShare(payload as PublicShareProjection);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setLoadError(err instanceof Error ? err.message : "Unable to load shared replay.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [shareId, send]);

  const clearScheduled = () => {
    for (const id of timersRef.current) clearTimeout(id);
    timersRef.current = [];
  };

  const machineState = String(snapshot.value);
  const activeBeat = getActiveBeat(snapshot.context);

  useEffect(() => {
    const player = audioPlayerRef.current!;
    const previousState = prevStateRef.current;
    const previousBeatIndex = prevBeatIndexRef.current;
    const previousNonce = prevNonceRef.current;
    prevStateRef.current = machineState;
    prevBeatIndexRef.current = snapshot.context.currentIndex;
    prevNonceRef.current = snapshot.context.playbackNonce;

    if (machineState === "paused") {
      player.pause();
      clearScheduled();
      return;
    }
    if (machineState === "idle" || machineState === "completed" || machineState === "error") {
      player.stop();
      clearScheduled();
      return;
    }
    if (machineState === "playing_beat" && activeBeat) {
      const isSameBeatResume =
        previousState === "paused" &&
        previousBeatIndex === snapshot.context.currentIndex &&
        previousNonce === snapshot.context.playbackNonce;
      if (isSameBeatResume) {
        player.resume();
        return;
      }
      clearScheduled();
      const wordTimings = activeBeat.wordTimings;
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
        onEnded: () => send({ type: "BEAT_ENDED" }),
      });
    }
  }, [
    machineState,
    snapshot.context.currentIndex,
    snapshot.context.playbackNonce,
    snapshot.context.isMuted,
    activeBeat,
    send,
  ]);

  useEffect(() => {
    return () => {
      clearScheduled();
      audioPlayerRef.current?.stop();
    };
  }, []);

  const startReplay = () => {
    if (!share) return;
    audioPlayerRef.current?.unlock();
    setElements([]);
    const timeline: BeatTimeline = { lessonTitle: share.lessonTitle, beats: share.beats };
    send({ type: "LOAD_SUCCESS", timeline });
    setStarted(true);
  };

  const jumpToBeat = (index: number) => {
    if (!share) return;
    clearScheduled();
    audioPlayerRef.current?.stop();
    setElements(buildElementsBeforeBeat(share.beats, index));
    send({ type: "JUMP_TO_BEAT", index });
  };

  return (
    <main className="max-w-[1000px] mx-auto px-4 sm:px-6 py-8 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <button
              type="button"
              onClick={() => onNavigate("/tree")}
              className="inline-flex min-h-8 items-center gap-1 rounded-sm font-medium text-slate-700 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              InkLab
            </button>
            <span aria-hidden="true">·</span>
            <span>Shared read-only replay</span>
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            {share ? share.lessonTitle : loading ? "Loading shared sketch..." : "Shared sketch unavailable"}
          </h1>
          {share ? (
            <p className="text-sm text-slate-600">
              {share.topicTitle} · {share.beats.length} beats · published{" "}
              {new Date(share.publishedAt).toLocaleDateString()}
            </p>
          ) : null}
        </div>
        {share ? (
          <button
            type="button"
            onClick={startReplay}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800"
          >
            <Play className="w-3.5 h-3.5" />
            {started ? "Replay from start" : "Play shared replay"}
          </button>
        ) : null}
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
          Loading shared replay...
        </div>
      ) : loadError || !share ? (
        <div className="rounded-xl border border-warning-200 bg-warning-50 p-6 text-sm text-warning-950 space-y-2">
          <p className="font-semibold">This share link is unavailable.</p>
          <p>{loadError || "The link may have been revoked by its owner."}</p>
        </div>
      ) : (
        <div className="space-y-4">
          <InkCanvas
            elements={elements}
            activeSpeech={activeBeat?.speech}
            lessonTitle={share.lessonTitle}
            isPlaying={machineState === "playing_beat"}
            emptyHeadline="Read-only Shared Sketch"
            emptySubtitle='Press "Play shared replay" to watch the annotated lesson and hear the narrated beats.'
          />

          <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl px-3.5 py-2.5">
            <div className="flex items-center gap-1.5">
              {machineState === "playing_beat" ? (
                <button
                  type="button"
                  onClick={() => send({ type: "PAUSE" })}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
                >
                  <Pause className="w-3.5 h-3.5" />
                  Pause
                </button>
              ) : machineState === "paused" ? (
                <button
                  type="button"
                  onClick={() => send({ type: "RESUME" })}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
                >
                  <Play className="w-3.5 h-3.5" />
                  Resume
                </button>
              ) : null}
              <button
                type="button"
                onClick={startReplay}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Replay
              </button>
              <button
                type="button"
                onClick={() => send({ type: "SKIP" })}
                disabled={!started || machineState === "completed" || machineState === "idle"}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <SkipForward className="w-3.5 h-3.5" />
                Next
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {share.beats.map((beat, idx) => (
                <button
                  key={`${beat.beatId}-${idx}`}
                  type="button"
                  onClick={() => jumpToBeat(idx)}
                  className={`px-2.5 py-1 text-xs font-mono rounded-lg border ${
                    idx === snapshot.context.currentIndex && started
                      ? "border-slate-900 bg-slate-900 text-white font-semibold"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                  }`}
                  aria-label={`Play beat ${idx + 1}`}
                >
                  {idx + 1}
                </button>
              ))}
            </div>
          </div>

          {share.initialLabSnapshot?.summaryText ? (
            <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600">
              <span className="font-semibold text-slate-800">Starting lab state: </span>
              {share.initialLabSnapshot.summaryText}
            </div>
          ) : null}
        </div>
      )}
    </main>
  );
}
