import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useMachine } from "@xstate/react";
import type { User } from "firebase/auth";
import {
  ArrowLeft,
  ArrowRight,
  BookmarkPlus,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  HelpCircle,
  ImagePlus,
  Lightbulb,
  Loader2,
  Mic,
  MicOff,
  Pause,
  PhoneOff,
  Play,
  Radio,
  RotateCcw,
  Save,
  Send,
  Share2,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { InsufficientCreditsError } from "../billing/credit-math.ts";
import { Button } from "../components/ui/Button.tsx";
import { TabStrip } from "../components/ui/TabStrip.tsx";
import { PredictionGate } from "../components/PredictionGate.tsx";
import {
  evaluateConceptualAnswerLocally,
  evaluateTwoStageMastery,
  getConceptualCheck,
} from "../curriculum/mastery.ts";
import {
  findNextUnlockedTopic,
  findWeakPrerequisites,
  type Topic,
  type TopicMasteryRecord,
} from "../curriculum/schema.ts";
import {
  refreshMasteryRecord,
  scheduleMasteryReview,
} from "../curriculum/spaced-repetition.ts";
import { BeatAudioPlayer } from "../engine/audio/BeatAudioPlayer.ts";
import { estimateWordTimings, resolveInkActionDelayMs } from "../engine/audio/word-timing.ts";
import { beatPlayerMachine, getActiveBeat } from "../engine/beat-machine.ts";
import type { Beat, BeatTimeline, HintResponse, InkAction } from "../engine/beat-schema.ts";
import { getPreviewTimelineForTopic } from "../engine/demo-timelines.ts";
import { applyInkActionsToElements, InkCanvas } from "../engine/ink/InkCanvas.tsx";
import type { CanvasElement } from "../engine/ink/primitives.ts";
import { LiveVoiceSession } from "../engine/live-voice.ts";
import {
  getEditorShortcutAction,
  type ShortcutLikeEvent,
} from "../engine/shortcuts.ts";
import type { LabController, LabStateSnapshot } from "../labs/registry.ts";
import {
  loadSavedLessonsForTopic,
  recordTopicAssessmentResult,
  saveLessonReplay,
  type SavedLessonRecord,
} from "../lib/firestore-progress.ts";
import {
  readLearnerImageFile,
  type LearnerImageAttachment,
} from "../lib/image-annotation.ts";
import { consumeSseStream } from "../lib/sse.ts";
import { useLabStore } from "../store/useLabStore.ts";

// Each lab is code-split so adding labs never grows the initial entry chunk.
const PythonTraceLab = lazy(() =>
  import("../labs/python-trace/PythonTraceLab.tsx").then((m) => ({ default: m.PythonTraceLab })),
);
const VisualMathLab = lazy(() =>
  import("../labs/visual-math/VisualMathLab.tsx").then((m) => ({ default: m.VisualMathLab })),
);
const PhysicsMotionLab = lazy(() =>
  import("../labs/physics-motion/PhysicsMotionLab.tsx").then((m) => ({ default: m.PhysicsMotionLab })),
);
const ElectronicsCircuitLab = lazy(() =>
  import("../labs/electronics-circuit/ElectronicsCircuitLab.tsx").then((m) => ({
    default: m.ElectronicsCircuitLab,
  })),
);
const StatsDataLab = lazy(() =>
  import("../labs/stats-data/StatsDataLab.tsx").then((m) => ({ default: m.StatsDataLab })),
);
const MusicTheoryLab = lazy(() =>
  import("../labs/music-theory/MusicTheoryLab.tsx").then((m) => ({ default: m.MusicTheoryLab })),
);
const EconomicsSimLab = lazy(() =>
  import("../labs/economics-sim/EconomicsSimLab.tsx").then((m) => ({ default: m.EconomicsSimLab })),
);
const GeneralInkLab = lazy(() =>
  import("../labs/general-ink/GeneralInkLab.tsx").then((m) => ({ default: m.GeneralInkLab })),
);
const ChemistryBenchLab = lazy(() =>
  import("../labs/chemistry-bench/ChemistryBenchLab.tsx").then((m) => ({
    default: m.ChemistryBenchLab,
  })),
);
const RayOpticsLab = lazy(() =>
  import("../labs/ray-optics/RayOpticsLab.tsx").then((m) => ({ default: m.RayOpticsLab })),
);
const ProbabilityBayesLab = lazy(() =>
  import("../labs/probability-bayes/ProbabilityBayesLab.tsx").then((m) => ({
    default: m.ProbabilityBayesLab,
  })),
);
const LinearAlgebraLab = lazy(() =>
  import("../labs/linear-algebra/LinearAlgebraLab.tsx").then((m) => ({
    default: m.LinearAlgebraLab,
  })),
);
const GeneticsLab = lazy(() =>
  import("../labs/genetics/GeneticsLab.tsx").then((m) => ({
    default: m.GeneticsLab,
  })),
);
const DigitalLogicLab = lazy(() =>
  import("../labs/digital-logic/DigitalLogicLab.tsx").then((m) => ({
    default: m.DigitalLogicLab,
  })),
);
const AlgorithmsLab = lazy(() =>
  import("../labs/algorithms/AlgorithmsLab.tsx").then((m) => ({
    default: m.AlgorithmsLab,
  })),
);
const SqlQueryLab = lazy(() =>
  import("../labs/sql-query/SqlQueryLab.tsx").then((m) => ({
    default: m.SqlQueryLab,
  })),
);

function buildElementsBeforeBeat(beats: Beat[], targetIndex: number): CanvasElement[] {
  let acc: CanvasElement[] = [];
  for (let i = 0; i < targetIndex && i < beats.length; i += 1) {
    acc = applyInkActionsToElements(acc, beats[i].inkActions, 0);
  }
  return acc;
}

/**
 * Draws a learner-owned uploaded image as the canvas backdrop on Beat 1.
 * Ink coordinates stay in the normalized 1000x600 canvas space regardless of
 * the source image dimensions.
 */
export function applyLearnerImageToTimeline(
  timeline: BeatTimeline,
  image: LearnerImageAttachment | null,
): BeatTimeline {
  if (!image || timeline.beats.length === 0) return timeline;
  const [first, ...rest] = timeline.beats;
  if (first.inkActions.some((action) => action.tool === "background_image")) return timeline;
  const background: InkAction = {
    tool: "background_image",
    id: "learner_image",
    imageDataUrl: image.dataUrl,
    x: 0,
    y: 0,
    w: 1000,
    h: 600,
    opacity: 1,
    delayMs: 0,
    ...(image.name ? { label: image.name.slice(0, 60) } : {}),
  };
  return {
    ...timeline,
    beats: [
      { ...first, inkActions: [background, ...first.inkActions].slice(0, 10) },
      ...rest,
    ],
  };
}

interface DonePayload {
  timeline?: BeatTimeline;
  cached?: boolean;
  usage?: { inputChars: number; outputChars: number; ttsChars: number };
  credits?: { balanceMillicredits: number; chargedMillicredits: number; ledgerId: string };
}

interface LearnWorkspacePageProps {
  topic: Topic;
  user: User | null;
  masteryMap: Record<string, TopicMasteryRecord>;
  onMasteryUpdated: (record: TopicMasteryRecord) => void;
  onRefreshCredits: () => void;
  onBackToTree: () => void;
  onOpenTopic: (slug: string) => void;
  onSignIn: () => void;
}

type LiveVoiceStatus = "off" | "connecting" | "live" | "error";

export function LearnWorkspacePage({
  topic,
  user,
  masteryMap,
  onMasteryUpdated,
  onRefreshCredits,
  onBackToTree,
  onOpenTopic,
  onSignIn,
}: LearnWorkspacePageProps) {
  const labRef = useRef<LabController | null>(null);
  const [labSnapshot, setLabSnapshot] = useState<LabStateSnapshot | null>(null);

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

  const [mobileTab, setMobileTab] = useState<"lab" | "sketch" | "tutor">("lab");
  const [rightCardTab, setRightCardTab] = useState<"ask" | "check" | "notes">("ask");
  const [question, setQuestion] = useState(topic.sampleQuestion ?? "");
  const [hintResult, setHintResult] = useState<HintResponse | null>(null);
  const [hintLoading, setHintLoading] = useState(false);
  const [tutorError, setTutorError] = useState<string | null>(null);
  const [explainCached, setExplainCached] = useState(false);
  const [assessmentBanner, setAssessmentBanner] = useState<{
    passed: boolean;
    message: string;
  } | null>(null);
  const [savedLessons, setSavedLessons] = useState<SavedLessonRecord[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const explainAbortRef = useRef<AbortController | null>(null);
  const lastQuestionRef = useRef<string>("");

  // Two-stage mastery: Stage 2 conceptual micro-check state
  const conceptualCheck = useMemo(() => getConceptualCheck(topic), [topic]);
  const [conceptualMcIndex, setConceptualMcIndex] = useState<number | null>(null);
  const [conceptualAnswer, setConceptualAnswer] = useState("");
  const [conceptualFeedback, setConceptualFeedback] = useState<{
    passed: boolean;
    message: string;
  } | null>(null);
  const [gradingConceptual, setGradingConceptual] = useState(false);

  // Prediction-before-observation gate: per-topic UI state, never persisted.
  const [predictionAnswers, setPredictionAnswers] = useState<Record<string, number>>({});
  const predictionCheck = topic.predictionCheck;
  const predictionAnswer = predictionCheck ? (predictionAnswers[topic.id] ?? null) : null;
  const predictionUnlocked = !predictionCheck || predictionAnswer !== null;
  const handlePredictionAnswer = useCallback(
    (index: number) => {
      setPredictionAnswers((prev) => ({ ...prev, [topic.id]: index }));
    },
    [topic.id],
  );

  // Sharing + saving state
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [shareInfo, setShareInfo] = useState<{ shareId: string; url: string } | null>(null);
  const [savingReplay, setSavingReplay] = useState(false);

  // Image annotation state
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const attachedImageRef = useRef<LearnerImageAttachment | null>(null);
  const [attachedImage, setAttachedImage] = useState<LearnerImageAttachment | null>(null);

  // Live voice state
  const liveVoiceRef = useRef<LiveVoiceSession | null>(null);
  const [liveVoiceStatus, setLiveVoiceStatus] = useState<LiveVoiceStatus>("off");
  const [liveTranscript, setLiveTranscript] = useState("");

  const topics = useLabStore((state) => state.topics);
  const dependencies = useLabStore((state) => state.dependencies);
  const setGlobalSnapshot = useLabStore((state) => state.setActiveSnapshot);
  const notesByTopic = useLabStore((state) => state.notesByTopic);
  const setTopicNote = useLabStore((state) => state.setTopicNote);
  const currentNote = notesByTopic[topic.id] ?? "";

  const mastery = masteryMap[topic.id];
  const isMastered = mastery?.status === "mastered";
  const failedAttempts = mastery?.failedAssessmentAttempts ?? 0;
  const weakPrerequisites =
    failedAttempts >= 2
      ? findWeakPrerequisites(topic.id, topics, dependencies, masteryMap)
      : [];
  const nextTopic = useMemo(
    () => findNextUnlockedTopic(topic.id, topics, dependencies, masteryMap),
    [topic.id, topics, dependencies, masteryMap],
  );

  const clearScheduledActions = () => {
    for (const id of timersRef.current) clearTimeout(id);
    timersRef.current = [];
  };

  const stopLiveVoice = useCallback(() => {
    liveVoiceRef.current?.stop();
    liveVoiceRef.current = null;
    setLiveVoiceStatus("off");
  }, []);

  // Reset workspace cleanly when switching topics
  useEffect(() => {
    explainAbortRef.current?.abort();
    explainAbortRef.current = null;
    liveVoiceRef.current?.stop();
    liveVoiceRef.current = null;
    setLiveVoiceStatus("off");
    clearScheduledActions();
    audioPlayerRef.current?.stop();
    send({ type: "RESET" });
    setElements([]);
    setQuestion(topic.sampleQuestion ?? "");
    setHintResult(null);
    setTutorError(null);
    setExplainCached(false);
    setAssessmentBanner(null);
    setConceptualMcIndex(null);
    setConceptualAnswer("");
    setConceptualFeedback(null);
    setShareInfo(null);
    setShareError(null);
    setRightCardTab("ask");
    setAttachedImage(null);
    attachedImageRef.current = null;
    setLiveTranscript("");
    lastQuestionRef.current = "";
  }, [topic.id, topic.sampleQuestion, send]);

  // Load saved lessons for signed-in users
  useEffect(() => {
    if (!user) {
      setSavedLessons([]);
      return;
    }
    loadSavedLessonsForTopic(user.uid, topic.id)
      .then(setSavedLessons)
      .catch(() => setSavedLessons([]));
  }, [user, topic.id]);

  const activeBeat = getActiveBeat(snapshot.context);
  const machineState = String(snapshot.value);

  // Drive synchronized audio + Rough.js ink actions + optional labCommand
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

      if (activeBeat.labCommand && labRef.current && predictionUnlocked) {
        labRef.current.executeCommand(
          activeBeat.labCommand.action,
          activeBeat.labCommand.payload ?? {},
        );
      }

      // Sub-beat alignment: prefer TTS word timings; when absent, use a
      // deterministic estimate so `wordCue` actions still follow speech. Any
      // action without a matching cue falls back to its authored delayMs.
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
    predictionUnlocked,
  ]);

  // Automatically resume waiting_for_learner when the learner satisfies the lab condition
  useEffect(() => {
    if (machineState !== "waiting_for_learner" || !activeBeat?.pauseForLearner) return;
    if (labRef.current?.checkCondition(activeBeat.pauseForLearner.expectedCondition)) {
      send({ type: "LEARNER_CHECK_PASSED" });
    }
  }, [machineState, activeBeat, labSnapshot, send]);

  // Keyboard shortcuts: Cmd/Ctrl+Enter run trace, ArrowLeft/Right step, Space play/pause
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const action = getEditorShortcutAction(event as unknown as ShortcutLikeEvent);
      if (!action) return;

      if (action === "run") {
        if (topic.labId === "python-trace") {
          event.preventDefault();
          labRef.current?.executeCommand("run_trace", {});
        }
        return;
      }

      if (action === "step_back" || action === "step_forward") {
        if (topic.labId === "python-trace") {
          event.preventDefault();
          labRef.current?.executeCommand(action === "step_back" ? "step_back" : "step_forward", {});
        }
        return;
      }

      if (action === "toggle_play") {
        // Don't hijack Space when a button/link is focused; native activation wins.
        const targetEl = event.target as HTMLElement | null;
        if (
          targetEl &&
          typeof targetEl.closest === "function" &&
          targetEl.closest("button, a, [role='button']")
        ) {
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
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [topic.labId, machineState, snapshot.context.timeline, send]);

  useEffect(() => {
    return () => {
      explainAbortRef.current?.abort();
      liveVoiceRef.current?.stop();
      clearScheduledActions();
      audioPlayerRef.current?.stop();
    };
  }, []);

  const ensureTimelineStarted = (timeline: BeatTimeline, startedRef: { current: boolean }) => {
    if (!startedRef.current) {
      startedRef.current = true;
      send({ type: "LOAD_SUCCESS", timeline });
    } else {
      send({ type: "UPDATE_TIMELINE", timeline });
    }
  };

  const playPreviewSketch = () => {
    explainAbortRef.current?.abort();
    const preview = getPreviewTimelineForTopic(topic);
    setTutorError(null);
    setExplainCached(false);
    setElements([]);
    send({ type: "LOAD_SUCCESS", timeline: applyLearnerImageToTimeline(preview, attachedImageRef.current) });
    setMobileTab("sketch");
  };

  const handleJumpToBeat = (index: number) => {
    const timeline = snapshot.context.timeline;
    if (!timeline) return;
    clearScheduledActions();
    audioPlayerRef.current?.stop();
    setElements(buildElementsBeforeBeat(timeline.beats, index));
    send({ type: "JUMP_TO_BEAT", index });
    setMobileTab("sketch");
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

  const getAuthHeaders = async (): Promise<Record<string, string>> => {
    if (!user) return {};
    const idToken = await user.getIdToken();
    return { Authorization: `Bearer ${idToken}` };
  };

  /**
   * Streams beat explanations over SSE. Beat 1 is loaded as soon as its TTS
   * clip is ready; later beats arrive as UPDATE_TIMELINE events so playback
   * never resets. Falls back to a JSON error only for non-streaming failures.
   */
  const handleAskExplain = async (e?: FormEvent, overrideQuestion?: string) => {
    e?.preventDefault();
    const trimmed = (overrideQuestion ?? question).trim().slice(0, 500);
    if (!trimmed) return;

    // Unlock browser audio synchronously on the user gesture before awaiting /api/tutor/explain.
    audioPlayerRef.current?.unlock();
    explainAbortRef.current?.abort();
    const controller = new AbortController();
    explainAbortRef.current = controller;

    setTutorError(null);
    setExplainCached(false);
    setElements([]);
    lastQuestionRef.current = trimmed;
    clearScheduledActions();
    audioPlayerRef.current?.stop();
    send({ type: "LOAD_START" });
    setMobileTab("sketch");

    const image = attachedImageRef.current;
    const withVoice = !snapshot.context.isMuted;
    const startedRef = { current: false };

    const currentSnapshot: LabStateSnapshot = labRef.current?.getSnapshot() ?? {
      labId: topic.labId,
      summaryText: "Initial state",
      structuredState: {},
    };

    try {
      const res = await fetch("/api/tutor/explain", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await getAuthHeaders()),
        },
        body: JSON.stringify({
          topic,
          question: trimmed,
          labSnapshot: currentSnapshot,
          withVoice,
          ...(image ? { imageAttached: true } : {}),
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const payload = (await res.json().catch(() => ({}))) as { error?: string };
        if (res.status === 402) {
          throw new InsufficientCreditsError(
            payload.error || "Your synced credit balance is 0.",
          );
        }
        throw new Error(payload.error || "AI explanation failed.");
      }
      if (!res.body) {
        throw new Error("Streaming is not supported in this browser.");
      }

      let lessonTitle = "";
      let totalBeats = 0;
      const collected: Array<Beat | undefined> = [];
      let streamError: { message: string; statusCode?: number } | null = null;
      let donePayload: DonePayload | null = null;

      const buildPartial = (): BeatTimeline => {
        const beats = collected.filter((beat): beat is Beat => Boolean(beat));
        const partial: BeatTimeline = { lessonTitle: lessonTitle || "InkLab lesson", beats };
        return applyLearnerImageToTimeline(partial, image);
      };

      await consumeSseStream(res.body, (message) => {
        let payload: Record<string, unknown> = {};
        try {
          const parsed = JSON.parse(message.data);
          if (parsed && typeof parsed === "object") payload = parsed as Record<string, unknown>;
        } catch {
          return;
        }

        if (message.event === "lesson") {
          if (typeof payload.lessonTitle === "string") lessonTitle = payload.lessonTitle;
          if (typeof payload.totalBeats === "number") totalBeats = payload.totalBeats;
          if (payload.cached === true) setExplainCached(true);
          return;
        }

        if (message.event === "beat") {
          const beat = payload.beat as Beat | undefined;
          const index =
            typeof payload.index === "number" && Number.isInteger(payload.index)
              ? payload.index
              : collected.length;
          if (!beat || index < 0 || index >= 8) return;
          if (typeof payload.lessonTitle === "string") lessonTitle = payload.lessonTitle;
          if (typeof payload.totalBeats === "number") totalBeats = payload.totalBeats;
          if (payload.cached === true) setExplainCached(true);
          collected[index] = beat;
          const partial = buildPartial();
          if (partial.beats.length === 0) return;
          // Nothing received yet -> start playback. More beats arriving later
          // update the timeline in place (currentIndex/playbackNonce preserved).
          ensureTimelineStarted(partial, startedRef);
          return;
        }

        if (message.event === "done") {
          donePayload = payload as DonePayload;
          if (payload.cached === true) setExplainCached(true);
          return;
        }

        if (message.event === "error") {
          streamError = {
            message:
              typeof payload.error === "string" && payload.error
                ? payload.error
                : "Failed to generate explanation.",
            ...(typeof payload.statusCode === "number"
              ? { statusCode: payload.statusCode }
              : {}),
          };
        }
      });

      if (controller.signal.aborted) return;

      const done = donePayload as DonePayload | null;
      if (done?.timeline) {
        const finalTimeline = applyLearnerImageToTimeline(done.timeline, image);
        // Reconcile with the complete timeline (no-op for already-played beats).
        for (let i = 0; i < finalTimeline.beats.length; i += 1) {
          collected[i] = finalTimeline.beats[i];
        }
        ensureTimelineStarted(finalTimeline, startedRef);
      }

      if (done) {
        onRefreshCredits();
        if (user && done.timeline) {
          const finalTimeline = applyLearnerImageToTimeline(done.timeline, image);
          // Persist the clean timeline (without a learner-owned image data URL
          // unless it was authored into the timeline by the server).
          saveLessonReplay(user.uid, topic.id, trimmed, finalTimeline, currentSnapshot)
            .then(() => loadSavedLessonsForTopic(user.uid, topic.id))
            .then(setSavedLessons)
            .catch(() => {});
        }
      }

      if (streamError) {
        const message = (streamError as { message: string }).message;
        if (!startedRef.current) {
          throw new Error(message);
        }
        // Late-beat failure: surface it without touching Beat 1's playback.
        setTutorError(message);
        return;
      }

      if (!startedRef.current) {
        throw new Error("The explanation stream ended before any beats arrived.");
      }
      if (!done) {
        setTutorError("The explanation stream ended early; replaying the partial sketch.");
      }
      if (!withVoice && !done) {
        onRefreshCredits();
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof DOMException && err.name === "AbortError") return;
      const message =
        err instanceof InsufficientCreditsError
          ? "Your synced credit balance is 0. Sign out for personal direct mode or review local labs."
          : err instanceof Error
            ? err.message
            : "Unable to generate AI sketch.";
      setTutorError(message);
      if (!startedRef.current) {
        send({ type: "LOAD_ERROR", error: message });
      }
    } finally {
      if (explainAbortRef.current === controller) explainAbortRef.current = null;
    }
  };

  const handleAskWhyLine = (whyQuestion: string) => {
    setQuestion(whyQuestion.slice(0, 500));
    void handleAskExplain(undefined, whyQuestion);
  };

  const handleAskHint = async () => {
    setHintLoading(true);
    setTutorError(null);

    try {
      const currentSnapshot = labRef.current?.getSnapshot() ?? {
        labId: topic.labId,
        summaryText: "Initial state",
        structuredState: {},
      };

      const res = await fetch("/api/tutor/hint", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await getAuthHeaders()),
        },
        body: JSON.stringify({
          topic,
          labSnapshot: currentSnapshot,
          learnerNote: question.trim().slice(0, 300) || undefined,
        }),
      });

      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload.error || "Failed to generate Socratic hint.");
      }

      if (user) {
        onRefreshCredits();
      }

      const hintPayload = payload.hint as HintResponse;
      setHintResult(hintPayload);
      if (hintPayload.inkCue) {
        setElements((prev) => applyInkActionsToElements(prev, [hintPayload.inkCue!], Date.now()));
      }
    } catch (err) {
      setTutorError(err instanceof Error ? err.message : "Hint request failed.");
    } finally {
      setHintLoading(false);
    }
  };

  const toggleVoiceInput = async () => {
    if (isRecording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
        const reader = new FileReader();
        reader.onloadend = async () => {
          const base64 = String(reader.result || "").split(",")[1];
          if (!base64) return;
          try {
            const res = await fetch("/api/stt", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                ...(await getAuthHeaders()),
              },
              body: JSON.stringify({
                audioBase64: base64,
                mimeType: recorder.mimeType || "audio/webm",
              }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Transcription failed.");
            if (user) {
              onRefreshCredits();
            }
            if (data.text) setQuestion(data.text);
          } catch (err) {
            setTutorError(err instanceof Error ? err.message : "Voice input failed.");
          }
        };
        reader.readAsDataURL(blob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setTutorError("Microphone permission was not granted.");
      setIsRecording(false);
    }
  };

  const handleImageFileChange = async (file: File | null | undefined) => {
    if (!file) return;
    setTutorError(null);
    try {
      const attachment = await readLearnerImageFile(file);
      attachedImageRef.current = attachment;
      setAttachedImage(attachment);
    } catch (err) {
      setTutorError(err instanceof Error ? err.message : "Could not attach that image.");
    }
  };

  const clearAttachedImage = () => {
    attachedImageRef.current = null;
    setAttachedImage(null);
    if (imageInputRef.current) imageInputRef.current.value = "";
  };

  /**
   * Two-stage mastery: Stage 1 checks the live lab state, Stage 2 requires a
   * deterministic multiple-choice answer or AI-graded short explanation.
   * Mastery is only recorded when BOTH stages pass.
   */
  const handleCheckMastery = async () => {
    if (gradingConceptual) return;

    const labPassed = labRef.current?.checkCondition(topic.assessmentCondition) ?? false;
    const passedQuickIds = (topic.quickChecks ?? [])
      .filter((qc) => labRef.current?.checkCondition(qc.expectedCondition))
      .map((qc) => qc.id);

    let conceptualPassed = false;
    let conceptualMessage = "";

    if (conceptualCheck.type === "multiple-choice") {
      if (conceptualMcIndex === null) {
        conceptualMessage = "Pick an answer to the conceptual micro-check first.";
      } else {
        const verdict = evaluateConceptualAnswerLocally(conceptualCheck, conceptualMcIndex);
        conceptualPassed = verdict.passed === true;
        conceptualMessage = verdict.feedback ?? "";
      }
    } else {
      const localVerdict = evaluateConceptualAnswerLocally(conceptualCheck, conceptualAnswer);
      if (localVerdict.kind === "deterministic") {
        conceptualPassed = localVerdict.passed === true;
        conceptualMessage = localVerdict.feedback ?? "";
      } else {
        setGradingConceptual(true);
        setTutorError(null);
        try {
          const res = await fetch("/api/tutor/grade", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(await getAuthHeaders()),
            },
            body: JSON.stringify({
              topic,
              question: conceptualCheck.question,
              answer: conceptualAnswer.trim(),
              ...(conceptualCheck.rubric ? { rubric: conceptualCheck.rubric } : {}),
              ...(conceptualCheck.sampleAnswer
                ? { sampleAnswer: conceptualCheck.sampleAnswer }
                : {}),
            }),
          });
          const payload = (await res.json().catch(() => ({}))) as {
            error?: string;
            grade?: { passed?: boolean; feedback?: string; score?: number };
          };
          if (!res.ok) {
            throw new Error(payload.error || "Conceptual grading failed.");
          }
          if (user) onRefreshCredits();
          conceptualPassed = payload.grade?.passed === true;
          conceptualMessage =
            payload.grade?.feedback ||
            (conceptualPassed ? "Conceptual check passed." : "Not quite yet — revise your explanation.");
        } catch (err) {
          const message = err instanceof Error ? err.message : "Conceptual grading failed.";
          setTutorError(message);
          setConceptualFeedback({
            passed: false,
            message:
              "Grading is unavailable right now. Your mastery progress was not changed — please try again.",
          });
          setGradingConceptual(false);
          return;
        } finally {
          setGradingConceptual(false);
        }
      }
    }

    const outcome = evaluateTwoStageMastery({ labPassed, conceptualPassed });
    const mastered = outcome.mastered;
    setConceptualFeedback({ passed: conceptualPassed, message: conceptualMessage });

    if (mastered) {
      setAssessmentBanner({
        passed: true,
        message:
          "Mastery verified! Both the live lab state and the conceptual micro-check passed — downstream concepts are unlocked.",
      });
    } else if (!labPassed) {
      setAssessmentBanner({
        passed: false,
        message: `Not quite yet — ${topic.assessmentPrompt}${
          conceptualPassed ? " (Conceptual check passed — now satisfy the lab stage.)" : ""
        }`,
      });
    } else {
      setAssessmentBanner({
        passed: false,
        message: `Lab state verified, but the conceptual check needs another look${
          conceptualMessage ? `: ${conceptualMessage}` : "."
        }`,
      });
    }

    const evidenceIds = [
      ...passedQuickIds,
      ...(labPassed ? ["lab-state-check"] : []),
      ...(conceptualPassed ? [`conceptual:${conceptualCheck.type}`] : []),
    ];

    if (user) {
      try {
        const updated = await recordTopicAssessmentResult(user.uid, topic, mastered, evidenceIds);
        onMasteryUpdated(updated);
      } catch (err) {
        setTutorError(
          err instanceof Error ? err.message : "Unable to sync mastery progress to your account.",
        );
      }
      return;
    }

    const nowMs = Date.now();
    const prev = mastery;
    const mergedEvidence = Array.from(
      new Set([...(prev?.evidencePassed ?? []), ...evidenceIds]),
    ).slice(0, 20);

    let nextRecord: TopicMasteryRecord;
    if (mastered) {
      const timing =
        prev?.status === "mastered"
          ? refreshMasteryRecord(
              {
                ...prev,
                evidencePassed: mergedEvidence,
                failedAssessmentAttempts: 0,
              },
              nowMs,
            )
          : scheduleMasteryReview({ masteredAtMs: nowMs, reviewCount: 0, isReview: false });
      nextRecord = {
        topicId: topic.id,
        status: "mastered",
        evidencePassed: mergedEvidence,
        failedAssessmentAttempts: 0,
        lastMasteredAt: timing.lastMasteredAt,
        nextReviewAt: timing.nextReviewAt,
        reviewCount: timing.reviewCount ?? prev?.reviewCount ?? 0,
      };
    } else {
      nextRecord = {
        ...(prev ?? {}),
        topicId: topic.id,
        status: prev?.status === "mastered" ? "mastered" : "in_progress",
        evidencePassed: mergedEvidence,
        failedAssessmentAttempts: (prev?.failedAssessmentAttempts ?? 0) + 1,
      };
    }
    onMasteryUpdated(nextRecord);
  };

  const handleSaveReplay = async () => {
    if (!user || !snapshot.context.timeline) return;
    setSavingReplay(true);
    setTutorError(null);
    try {
      const snap = labRef.current?.getSnapshot() ?? labSnapshot;
      const title =
        lastQuestionRef.current || question.trim().slice(0, 500) || topic.sampleQuestion || topic.title;
      await saveLessonReplay(user.uid, topic.id, title, snapshot.context.timeline, snap);
      setSavedLessons(await loadSavedLessonsForTopic(user.uid, topic.id));
    } catch (err) {
      setTutorError(err instanceof Error ? err.message : "Could not save this replay.");
    } finally {
      setSavingReplay(false);
    }
  };

  const handleShareSketch = async () => {
    if (!snapshot.context.timeline) return;
    if (!user) {
      setShareError("Sign in to publish a read-only share link.");
      return;
    }
    setSharing(true);
    setShareError(null);
    try {
      const snap = labRef.current?.getSnapshot() ?? labSnapshot;
      const res = await fetch("/api/shares", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await getAuthHeaders()),
        },
        body: JSON.stringify({
          topicTitle: topic.title,
          timeline: snapshot.context.timeline,
          ...(snap
            ? {
                initialLabSnapshot: {
                  labId: snap.labId,
                  summaryText: snap.summaryText,
                  structuredState: snap.structuredState,
                  ...(snap.lastUserAction ? { lastUserAction: snap.lastUserAction } : {}),
                  error: null,
                },
              }
            : {}),
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        shareId?: string;
        url?: string;
        error?: string;
      };
      if (!res.ok || !payload.shareId || !payload.url) {
        throw new Error(payload.error || "Unable to publish share link.");
      }
      const absoluteUrl = `${window.location.origin}${payload.url}`;
      setShareInfo({ shareId: payload.shareId, url: absoluteUrl });
      try {
        await navigator.clipboard.writeText(absoluteUrl);
      } catch {
        // Clipboard permission is optional; the link is shown for manual copy.
      }
    } catch (err) {
      setShareError(err instanceof Error ? err.message : "Unable to publish share link.");
    } finally {
      setSharing(false);
    }
  };

  const handleRevokeShare = async () => {
    if (!shareInfo) return;
    setSharing(true);
    setShareError(null);
    try {
      const res = await fetch(`/api/shares/${encodeURIComponent(shareInfo.shareId)}`, {
        method: "DELETE",
        headers: await getAuthHeaders(),
      });
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(payload.error || "Unable to revoke share link.");
      setShareInfo(null);
    } catch (err) {
      setShareError(err instanceof Error ? err.message : "Unable to revoke share link.");
    } finally {
      setSharing(false);
    }
  };

  const toggleLiveVoice = async () => {
    if (liveVoiceRef.current) {
      stopLiveVoice();
      return;
    }
    if (!user) {
      setTutorError("Sign in to start a live mic conversation.");
      return;
    }
    setLiveVoiceStatus("connecting");
    setTutorError(null);
    try {
      const res = await fetch("/api/tutor/live-token", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await getAuthHeaders()),
        },
        body: JSON.stringify({ topic }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        token?: string;
        model?: string;
        error?: string;
      };
      if (!res.ok || !payload.token || !payload.model) {
        throw new Error(payload.error || "Unable to start live voice.");
      }
      onRefreshCredits();

      const session = new LiveVoiceSession();
      liveVoiceRef.current = session;
      setLiveTranscript("");
      await session.start({
        token: payload.token,
        model: payload.model,
        callbacks: {
          onStatus: (status, detail) => {
            if (status === "open") {
              setLiveVoiceStatus("live");
            } else if (status === "closed") {
              if (liveVoiceRef.current === session) {
                liveVoiceRef.current = null;
                setLiveVoiceStatus("off");
              }
            } else {
              setLiveVoiceStatus("error");
              setTutorError(detail || "Live voice connection error.");
            }
          },
          onInterrupt: () => {
            // Barge-in: stop the current beat audio and any pending ink work.
            clearScheduledActions();
            audioPlayerRef.current?.stop();
            send({ type: "PAUSE" });
          },
          onInkActions: (actions) => {
            setElements((prev) => applyInkActionsToElements(prev, actions, Date.now()));
            setMobileTab("sketch");
          },
          onLabCommand: (action, payload) => {
            if (!predictionUnlocked) return;
            labRef.current?.executeCommand(action, payload);
          },
          onTranscript: (text) => {
            setLiveTranscript((prev) => (prev ? `${prev} ${text}` : text).slice(-600));
          },
        },
      });
    } catch (err) {
      liveVoiceRef.current?.stop();
      liveVoiceRef.current = null;
      setLiveVoiceStatus("error");
      setTutorError(err instanceof Error ? err.message : "Unable to start live voice.");
    }
  };

  const handleLabSnapshot = useCallback(
    (snap: LabStateSnapshot) => {
      setLabSnapshot(snap);
      setGlobalSnapshot(snap);
    },
    [setGlobalSnapshot],
  );

  const renderLab = () => {
    const common = { ref: labRef, topic, onStateChange: handleLabSnapshot };
    switch (topic.labId) {
      case "python-trace":
        return (
          <PythonTraceLab
            {...common}
            predictionUnlocked={predictionUnlocked}
            onAskWhyLine={handleAskWhyLine}
          />
        );
      case "visual-math":
        return <VisualMathLab {...common} />;
      case "physics-motion":
        return <PhysicsMotionLab {...common} />;
      case "electronics-circuit":
        return <ElectronicsCircuitLab {...common} />;
      case "stats-data":
        return <StatsDataLab {...common} />;
      case "music-theory":
        return <MusicTheoryLab {...common} />;
      case "economics-sim":
        return <EconomicsSimLab {...common} />;
      case "chemistry-bench":
        return <ChemistryBenchLab {...common} predictionUnlocked={predictionUnlocked} />;
      case "ray-optics":
        return <RayOpticsLab {...common} predictionUnlocked={predictionUnlocked} />;
      case "probability-bayes":
        return <ProbabilityBayesLab {...common} predictionUnlocked={predictionUnlocked} />;
      case "linear-algebra":
        return <LinearAlgebraLab {...common} predictionUnlocked={predictionUnlocked} />;
      case "genetics":
        return <GeneticsLab {...common} predictionUnlocked={predictionUnlocked} />;
      case "digital-logic":
        return <DigitalLogicLab {...common} predictionUnlocked={predictionUnlocked} />;
      case "algorithms":
        return <AlgorithmsLab {...common} predictionUnlocked={predictionUnlocked} />;
      case "sql-query":
        return <SqlQueryLab {...common} predictionUnlocked={predictionUnlocked} />;
      case "general-ink":
      default:
        return <GeneralInkLab {...common} />;
    }
  };

  const replaySavedLesson = (lesson: SavedLessonRecord) => {
    explainAbortRef.current?.abort();
    clearScheduledActions();
    audioPlayerRef.current?.stop();
    setTutorError(null);
    setExplainCached(false);
    lastQuestionRef.current = lesson.question;
    if (lesson.initialLabSnapshot && labRef.current) {
      labRef.current.executeCommand("restore_snapshot", { snapshot: lesson.initialLabSnapshot });
    }
    setElements([]);
    send({
      type: "LOAD_SUCCESS",
      timeline: { lessonTitle: lesson.lessonTitle, beats: lesson.beats },
    });
    setMobileTab("sketch");
  };

  const checkIsMultipleChoice = conceptualCheck.type === "multiple-choice";
  const hasTimeline = Boolean(snapshot.context.timeline);
  const timeline = snapshot.context.timeline;
  const isStageOne = Boolean(predictionCheck && !predictionUnlocked);
  const shareDisabledReason = !user
    ? "Sign in to share a sketch link."
    : !hasTimeline
      ? "Preview a guided sketch first to enable sharing."
      : null;
  const playbackHint = !hasTimeline
    ? "Preview a guided sketch to load beats and enable playback."
    : machineState === "completed"
      ? "All beats complete. Choose Replay to watch the sketch again."
      : null;
  const playbackDisabledReason = !hasTimeline || machineState === "completed" ? "playback-disabled-reason" : undefined;
  const nextBeatNumber = timeline
    ? Math.min(snapshot.context.currentIndex + 1, timeline.beats.length)
    : 0;
  const lessonStatusLabel = isStageOne
    ? "Prediction pending"
    : isMastered
      ? "Mastered"
      : "Active Lesson";

  const predictionGate = predictionCheck ? (
    <PredictionGate
      check={predictionCheck}
      answer={predictionAnswer}
      onAnswer={handlePredictionAnswer}
      eyebrow={
        topic.labId === "python-trace" ? "Predict Before Running" : "Predict Before Exploring"
      }
      lockedHint={
        topic.labId === "python-trace"
          ? "Pick an answer to unlock Run & Trace and stepping"
          : "Pick an answer to unlock the interactive lab"
      }
    />
  ) : null;

  return (
    <main className="mx-auto max-w-[1360px] space-y-5 px-4 py-6 sm:px-6">
      {/* Lesson header: stage-aware actions */}
      <header className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-4 md:flex-row md:items-start">
        <div className="min-w-0 space-y-2">
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600"
          >
            <button
              type="button"
              onClick={onBackToTree}
              className="inline-flex min-h-8 items-center gap-1 rounded-sm font-medium text-slate-700 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Knowledge Tree
            </button>
            <span aria-hidden="true">·</span>
            <span className="capitalize">{topic.subject}</span>
            <span aria-hidden="true">·</span>
            <span
              className={
                isMastered
                  ? "font-semibold text-success-700"
                  : "font-medium text-primary-700"
              }
            >
              {lessonStatusLabel}
            </span>
          </nav>
          <h1 className="break-words font-display text-2xl font-bold text-slate-900 sm:text-3xl">
            {topic.title}
          </h1>
          <p className="max-w-3xl break-words text-sm leading-relaxed text-slate-600">
            {topic.description}
          </p>
        </div>

        {!isStageOne ? (
          <div className="flex shrink-0 flex-col items-start gap-1.5 md:items-end">
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" onClick={playPreviewSketch}>
                <Play className="h-3.5 w-3.5 text-primary-700" aria-hidden="true" />
                Preview Guided Sketch
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void handleShareSketch()}
                disabled={!user || !hasTimeline || sharing}
                aria-describedby={shareDisabledReason ? "share-disabled-reason" : undefined}
              >
                {sharing ? (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none"
                    aria-hidden="true"
                  />
                ) : (
                  <Share2 className="h-3.5 w-3.5 text-primary-700" aria-hidden="true" />
                )}
                {sharing ? "Sharing..." : "Share Sketch"}
              </Button>
              <Button
                variant={assessmentBanner?.passed ? "secondary" : "primary"}
                size="sm"
                onClick={() => void handleCheckMastery()}
                disabled={gradingConceptual}
              >
                {gradingConceptual ? (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none"
                    aria-hidden="true"
                  />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {gradingConceptual ? "Grading..." : "Check Mastery"}
              </Button>
            </div>
            {shareDisabledReason ? (
              <p id="share-disabled-reason" className="text-xs text-slate-600">
                {shareDisabledReason}
              </p>
            ) : null}
          </div>
        ) : null}
      </header>

      {/* Share status / revoke */}
      {shareInfo || shareError ? (
        <section
          aria-label="Share link"
          className="space-y-2 rounded-xl border border-primary-200 bg-primary-50 px-4 py-3 text-xs text-primary-950"
        >
          {shareInfo ? (
            <div className="space-y-2">
              <p className="font-semibold leading-relaxed">
                Read-only share link (anyone with the link can view; your notes, email, credits,
                and uploaded images are never included):
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={shareInfo.url}
                  onFocus={(e) => e.currentTarget.select()}
                  className="min-h-9 min-w-0 flex-1 basis-52 rounded-lg border border-primary-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  aria-label="Public share URL"
                />
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    void navigator.clipboard?.writeText(shareInfo.url).catch(() => {})
                  }
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy
                </Button>
                <a
                  href={shareInfo.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-9 items-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  Open
                </a>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => void handleRevokeShare()}
                  disabled={sharing}
                >
                  {sharing ? "Revoking..." : "Revoke link"}
                </Button>
              </div>
            </div>
          ) : null}
          {shareError ? (
            <p role="alert" className="font-medium text-danger-800">
              {shareError}
            </p>
          ) : null}
        </section>
      ) : null}

      {/* Assessment outcome banner + next-step CTA */}
      {assessmentBanner ? (
        <section
          role="status"
          aria-live="polite"
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            assessmentBanner.passed
              ? "border-success-200 bg-success-50 text-success-950"
              : "border-warning-200 bg-warning-50 text-warning-950"
          }`}
        >
          <p className="max-w-2xl leading-relaxed">{assessmentBanner.message}</p>
          <div className="flex flex-wrap items-center gap-2">
            {!assessmentBanner.passed && weakPrerequisites.length > 0 ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onOpenTopic(weakPrerequisites[0].slug)}
              >
                Review Foundation: {weakPrerequisites[0].title}
              </Button>
            ) : null}
            {assessmentBanner.passed ? (
              nextTopic ? (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => onOpenTopic(nextTopic.slug)}
                >
                  Continue to Next Unlocked Topic: {nextTopic.title}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              ) : (
                <span className="text-xs font-medium text-success-800">
                  All unlocked topics in this track are mastered!
                </span>
              )
            ) : null}
          </div>
        </section>
      ) : null}

      {isStageOne ? (
        /* Stage 1: prediction is the single focal task before the lab unlocks */
        <section
          aria-labelledby="predict-stage-heading"
          className="mx-auto max-w-2xl space-y-4 py-2"
        >
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-primary-700">
              Stage 1 · Predict
            </p>
            <h2
              id="predict-stage-heading"
              className="font-display text-2xl font-semibold text-slate-900"
            >
              Make a prediction before you explore
            </h2>
            <p className="text-sm leading-relaxed text-slate-600">
              Choose an answer to unlock the interactive lab, Sketch Stage, and tutor tools. There
              is no penalty for guessing — your prediction is only used to frame the lesson.
            </p>
          </div>
          {predictionGate}
        </section>
      ) : (
        <>
          {/* Mobile/Tablet panel switcher */}
          <div className="lg:hidden">
            <TabStrip
              idBase="workspace-mobile"
              label="Lesson panels"
              value={mobileTab}
              onChange={setMobileTab}
              fullWidth
              items={[
                { id: "lab", label: "Interactive Lab" },
                { id: "sketch", label: "Ink Sketch" },
                { id: "tutor", label: "Tutor & Check" },
              ]}
              getPanelId={(id) => `workspace-panel-${id}`}
            />
          </div>

          {/* Main 2-zone workspace */}
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            {/* Left zone: active deterministic lab */}
            <section
              id="workspace-panel-lab"
              role="tabpanel"
              aria-labelledby="workspace-mobile-tab-lab"
              className={`min-w-0 space-y-4 lg:col-span-7 ${
                mobileTab !== "lab" ? "hidden lg:block" : ""
              }`}
            >
              {predictionGate}
              <Suspense
                fallback={
                  <div
                    role="status"
                    aria-live="polite"
                    className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white p-10 text-sm text-slate-600"
                  >
                    <Loader2
                      className="h-4 w-4 animate-spin motion-reduce:animate-none"
                      aria-hidden="true"
                    />
                    Loading lab...
                  </div>
                }
              >
                {renderLab()}
              </Suspense>
            </section>

            {/* Right zone: Sketch Stage + playback, then tutor/check/notes */}
            <div className="min-w-0 space-y-4 lg:col-span-5">
              <div
                id="workspace-panel-sketch"
                role="tabpanel"
                aria-labelledby="workspace-mobile-tab-sketch"
                className={mobileTab !== "sketch" ? "hidden lg:block" : ""}
              >
                <InkCanvas
                  elements={elements}
                  activeSpeech={activeBeat?.speech}
                  lessonTitle={snapshot.context.timeline?.lessonTitle}
                  isPlaying={machineState === "playing_beat"}
                  emptyHeadline="Ink Stage Ready"
                  emptySubtitle='Use "Preview Guided Sketch" or ask the tutor below to draw a walkthrough on this stage.'
                  attachedFooter
                />

                {/* Playback deck attached to the Sketch Stage */}
                <div className="space-y-2.5 rounded-b-xl border border-t border-slate-200 bg-white px-3.5 py-2.5 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div
                      role="group"
                      aria-label="Sketch playback controls"
                      className="flex flex-wrap items-center gap-1.5"
                    >
                      {machineState === "playing_beat" ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => send({ type: "PAUSE" })}
                        >
                          <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                          Pause
                        </Button>
                      ) : machineState === "paused" ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => send({ type: "RESUME" })}
                        >
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          Resume
                        </Button>
                      ) : null}
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={handleReplayBeat}
                        disabled={!hasTimeline}
                        aria-describedby={!hasTimeline ? playbackDisabledReason : undefined}
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        Replay
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => send({ type: "SKIP" })}
                        disabled={machineState === "idle" || machineState === "completed"}
                        aria-describedby={playbackDisabledReason}
                      >
                        <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                        Next beat
                      </Button>
                      <button
                        type="button"
                        onClick={() => send({ type: "TOGGLE_MUTE" })}
                        aria-label={
                          snapshot.context.isMuted
                            ? "Unmute voice narration"
                            : "Mute voice narration"
                        }
                        className="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus motion-reduce:transition-none"
                      >
                        {snapshot.context.isMuted ? (
                          <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {snapshot.context.isMuted ? "Unmute voice" : "Mute voice"}
                      </button>
                    </div>
                    <span
                      role="status"
                      aria-live="polite"
                      className="text-xs font-medium tabular-nums text-slate-600"
                    >
                      {machineState === "completed"
                        ? "Completed"
                        : timeline && timeline.beats.length > 0
                          ? `Beat ${nextBeatNumber} of ${timeline.beats.length}`
                          : "No sketch loaded"}
                    </span>
                  </div>

                  {playbackHint ? (
                    <p id="playback-disabled-reason" className="text-xs text-slate-600">
                      {playbackHint}
                    </p>
                  ) : null}

                  {timeline && timeline.beats.length > 0 ? (
                    <div
                      role="group"
                      aria-label="Jump to beat"
                      className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5"
                    >
                      <span className="mr-1 text-xs font-medium text-slate-600">Beats</span>
                      {timeline.beats.map((beat, idx) => {
                        const isCurrent =
                          idx === snapshot.context.currentIndex &&
                          machineState !== "idle" &&
                          machineState !== "completed";
                        const isCompletedBeat =
                          machineState === "completed" ||
                          idx < snapshot.context.currentIndex;
                        return (
                          <button
                            key={beat.beatId}
                            type="button"
                            onClick={() => handleJumpToBeat(idx)}
                            aria-current={isCurrent ? "step" : undefined}
                            aria-label={`Beat ${idx + 1}${
                              isCurrent ? " (current)" : isCompletedBeat ? " (completed)" : ""
                            }`}
                            className={`min-h-8 min-w-8 rounded-lg border px-2.5 py-1 font-mono text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus motion-reduce:transition-none ${
                              isCurrent
                                ? "border-slate-900 bg-slate-900 font-semibold text-white"
                                : isCompletedBeat
                                  ? "border-success-200 bg-success-50 text-success-800 hover:bg-success-100"
                                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                            }`}
                          >
                            {idx + 1}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}

                  <details className="group border-t border-slate-100 pt-2.5">
                    <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-sm text-xs font-semibold text-slate-700 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus [&::-webkit-details-marker]:hidden">
                      <ChevronDown
                        className="h-3.5 w-3.5 transition-transform group-open:rotate-180 motion-reduce:transition-none"
                        aria-hidden="true"
                      />
                      More sketch options
                    </summary>
                    <div className="mt-2.5 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void toggleLiveVoice()}
                          disabled={!user && liveVoiceStatus !== "live"}
                          aria-describedby="more-sketch-help"
                        >
                          {liveVoiceStatus === "connecting" ? (
                            <Loader2
                              className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none"
                              aria-hidden="true"
                            />
                          ) : liveVoiceStatus === "live" ? (
                            <PhoneOff className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          {liveVoiceStatus === "connecting"
                            ? "Connecting..."
                            : liveVoiceStatus === "live"
                              ? "End Live Mic"
                              : "Live Mic"}
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void handleSaveReplay()}
                          disabled={!user || !hasTimeline || savingReplay}
                          aria-describedby="more-sketch-help"
                        >
                          {savingReplay ? (
                            <Loader2
                              className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none"
                              aria-hidden="true"
                            />
                          ) : (
                            <Save className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          {savingReplay ? "Saving..." : "Save Replay"}
                        </Button>
                      </div>
                      <p id="more-sketch-help" className="text-xs leading-relaxed text-slate-600">
                        {!user
                          ? "Live Mic and saving replays require sign-in."
                          : !hasTimeline
                            ? "Preview a guided sketch first to enable saving replays."
                            : "Live Mic opens a hands-free voice conversation. Save Replay stores this sketch to your account."}
                      </p>
                    </div>
                  </details>
                </div>

                {liveVoiceStatus === "live" ? (
                  <div
                    role="status"
                    aria-live="polite"
                    className="mt-2 space-y-1 rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-xs text-violet-950"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold leading-relaxed">
                        Live voice active — interrupt anytime, e.g. &ldquo;Wait, why does b change
                        too?&rdquo;
                      </span>
                      <Button variant="danger" size="sm" onClick={stopLiveVoice}>
                        Stop
                      </Button>
                    </div>
                    {liveTranscript ? (
                      <p className="break-words text-violet-900">Tutor: {liveTranscript}</p>
                    ) : (
                      <p className="text-violet-800">
                        Listening… speak naturally to question the current lesson.
                      </p>
                    )}
                  </div>
                ) : liveVoiceStatus === "connecting" ? (
                  <p
                    role="status"
                    className="mt-2 rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-xs text-violet-950"
                  >
                    Requesting a short-lived live voice token from the server…
                  </p>
                ) : null}

                {explainCached ? (
                  <p
                    role="status"
                    className="mt-2 flex items-center gap-1.5 text-xs font-medium text-success-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Instant replay from the server explanation cache (0 credits).
                  </p>
                ) : null}

                {machineState === "loading_explanation" ? (
                  <p
                    role="status"
                    aria-live="polite"
                    className="mt-2 flex items-center gap-1.5 text-xs font-medium text-primary-800"
                  >
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none"
                      aria-hidden="true"
                    />
                    Sketching a step-by-step explanation on the stage…
                  </p>
                ) : null}

                {machineState === "waiting_for_learner" && activeBeat?.pauseForLearner ? (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning-300 bg-warning-50 p-3.5">
                    <span className="text-xs font-medium leading-relaxed text-warning-950">
                      {activeBeat.pauseForLearner.prompt}
                    </span>
                    <Button variant="primary" size="sm" onClick={() => send({ type: "SKIP" })}>
                      Continue
                    </Button>
                  </div>
                ) : null}
              </div>

              {/* Tutor, mastery check and notes card */}
              <section
                id="workspace-panel-tutor"
                role="tabpanel"
                aria-labelledby="workspace-mobile-tab-tutor"
                className={`min-w-0 rounded-xl border border-slate-200 bg-white p-4 ${
                  mobileTab !== "tutor" ? "hidden lg:block" : ""
                }`}
              >
                <div className="max-w-full min-w-0 overflow-x-auto p-0.5 -m-0.5">
                  <TabStrip
                    idBase="workspace-rail"
                    label="Tutor and study tools"
                    value={rightCardTab}
                    onChange={setRightCardTab}
                    getPanelId={() => "workspace-rail-panel"}
                    items={[
                      { id: "ask", label: "Ask Tutor" },
                      { id: "check", label: "Mastery Check" },
                      { id: "notes", label: "Study Notes" },
                    ]}
                  />
                </div>

                <div
                  id="workspace-rail-panel"
                  role="tabpanel"
                  aria-labelledby={`workspace-rail-tab-${rightCardTab}`}
                  className="mt-3.5"
                >
                  {rightCardTab === "ask" ? (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h2 className="font-display text-base font-semibold text-slate-900">
                            Ask the sketch tutor
                          </h2>
                          <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                            Ask why something happened in the lab, or annotate a diagram. Sketched
                            explanations appear on the Sketch Stage.
                          </p>
                        </div>
                        <Button
                          variant="warning"
                          size="sm"
                          onClick={handleAskHint}
                          disabled={hintLoading}
                        >
                          {hintLoading ? (
                            <Loader2
                              className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none"
                              aria-hidden="true"
                            />
                          ) : (
                            <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          {hintLoading ? "Thinking..." : "Ask for a Hint"}
                        </Button>
                      </div>

                      <form onSubmit={handleAskExplain} className="space-y-2.5">
                        <div className="space-y-1.5">
                          <label
                            htmlFor="tutor-question"
                            className="block text-xs font-medium text-slate-700"
                          >
                            Your question
                          </label>
                          <input
                            id="tutor-question"
                            type="text"
                            value={question}
                            onChange={(e) => setQuestion(e.target.value)}
                            placeholder={
                              attachedImage
                                ? "Ask about your uploaded image (diagram, map, cell)..."
                                : "Ask why something happened in the lab..."
                            }
                            className="min-h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500"
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={toggleVoiceInput}
                            title={isRecording ? "Stop recording" : "Speak question"}
                            aria-label={isRecording ? "Stop recording" : "Speak question"}
                            aria-pressed={isRecording}
                            className={`inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border px-2.5 py-2 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus motion-reduce:transition-none ${
                              isRecording
                                ? "border-danger-300 bg-danger-50 text-danger-700"
                                : "border-slate-200 bg-white text-slate-600 hover:text-slate-900"
                            }`}
                          >
                            {isRecording ? (
                              <MicOff className="h-4 w-4" aria-hidden="true" />
                            ) : (
                              <Mic className="h-4 w-4" aria-hidden="true" />
                            )}
                          </button>
                          <Button
                            type="submit"
                            variant="tonal"
                            size="md"
                            disabled={
                              machineState === "loading_explanation" || !question.trim()
                            }
                            aria-describedby={
                              !question.trim() && machineState !== "loading_explanation"
                                ? "question-required-hint"
                                : undefined
                            }
                          >
                            {machineState === "loading_explanation" ? (
                              <Loader2
                                className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none"
                                aria-hidden="true"
                              />
                            ) : (
                              <Send className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            {machineState === "loading_explanation"
                              ? "Sketching..."
                              : attachedImage
                                ? "Annotate"
                                : "Explain"}
                          </Button>
                          <span className="text-xs text-slate-600">
                            Speech &amp; image annotation optional
                          </span>
                        </div>
                        {!question.trim() && machineState !== "loading_explanation" ? (
                          <p id="question-required-hint" className="text-xs text-slate-600">
                            Enter a question to enable the explanation.
                          </p>
                        ) : null}

                        {/* Image annotation mode */}
                        <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5">
                          <input
                            ref={imageInputRef}
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            className="hidden"
                            onChange={(e) => {
                              void handleImageFileChange(e.target.files?.[0]);
                              e.currentTarget.value = "";
                            }}
                          />
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => imageInputRef.current?.click()}
                          >
                            <ImagePlus
                              className="h-3.5 w-3.5 text-primary-700"
                              aria-hidden="true"
                            />
                            {attachedImage ? "Replace Image" : "Annotate Image"}
                          </Button>
                          {attachedImage ? (
                            <span className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-lg border border-primary-200 bg-primary-50 px-2.5 py-1.5 text-xs text-primary-900">
                              <span className="truncate">{attachedImage.name}</span>
                              <button
                                type="button"
                                onClick={clearAttachedImage}
                                aria-label="Remove attached image"
                                className="inline-flex min-h-6 min-w-6 shrink-0 items-center justify-center rounded hover:bg-primary-100 focus-visible:outline-2 focus-visible:outline-focus"
                              >
                                <X className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </span>
                          ) : null}
                        </div>
                        {attachedImage ? (
                          <p className="text-xs leading-relaxed text-slate-600">
                            Image stays in your browser (never uploaded to a server or included in
                            public share links). The AI draws arrows and highlights in normalized
                            1000×600 canvas coordinates directly over it.
                          </p>
                        ) : null}

                        {topic.sampleQuestion || topic.misconceptions.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {topic.sampleQuestion ? (
                              <button
                                type="button"
                                onClick={() => setQuestion(topic.sampleQuestion!)}
                                className="inline-flex min-h-9 max-w-full items-center whitespace-normal break-words rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                              >
                                Sample: {topic.sampleQuestion}
                              </button>
                            ) : null}
                            {topic.misconceptions[0] ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setQuestion(
                                    `Why is "${topic.misconceptions[0]}" a misconception here?`,
                                  )
                                }
                                className="inline-flex min-h-9 max-w-full items-center whitespace-normal break-words rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                              >
                                Test misconception
                              </button>
                            ) : null}
                          </div>
                        ) : null}
                      </form>

                      {tutorError ? (
                        <div
                          role="alert"
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-danger-200 bg-danger-50 px-3 py-2.5 text-xs text-danger-800"
                        >
                          <span className="min-w-0 break-words">{tutorError}</span>
                          {!user ? (
                            <Button variant="primary" size="sm" onClick={onSignIn}>
                              Sign in
                            </Button>
                          ) : null}
                        </div>
                      ) : null}

                      {hintResult ? (
                        <section
                          aria-label="Socratic Hint"
                          className="space-y-1.5 rounded-lg border border-warning-200 bg-warning-50/80 p-3 text-xs text-slate-800"
                        >
                          <h3 className="flex items-center gap-1.5 font-semibold text-warning-900">
                            <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            Socratic Hint
                          </h3>
                          <p className="leading-relaxed">{hintResult.hint}</p>
                          {hintResult.suggestedAction ? (
                            <p className="font-medium text-warning-900">
                              Try next: {hintResult.suggestedAction}
                            </p>
                          ) : null}
                        </section>
                      ) : null}
                    </div>
                  ) : rightCardTab === "check" ? (
                    <div className="space-y-3">
                      <div>
                        <h2 className="font-display text-base font-semibold text-slate-900">
                          Mastery check
                        </h2>
                        <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                          Complete the conceptual check, make sure the lab meets its goal, then
                          select <span className="font-semibold text-slate-800">Check Mastery</span>{" "}
                          in the header. Both stages must pass.
                        </p>
                      </div>

                      <div className="space-y-2.5 rounded-lg border border-success-200 bg-success-50/50 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-xs font-semibold text-success-900">
                            Stage 2 · Conceptual check
                          </h3>
                          <span className="text-xs text-success-800">
                            Both lab state + concept must pass
                          </span>
                        </div>
                        <p
                          id="conceptual-question"
                          className="text-xs leading-relaxed text-slate-800"
                        >
                          {conceptualCheck.question}
                        </p>

                        {checkIsMultipleChoice && conceptualCheck.type === "multiple-choice" ? (
                          <fieldset
                            className="space-y-1.5"
                            disabled={gradingConceptual}
                            aria-describedby={
                              conceptualFeedback ? "conceptual-feedback" : undefined
                            }
                          >
                            <legend className="sr-only">{conceptualCheck.question}</legend>
                            {conceptualCheck.options.map((option, idx) => {
                              const selected = conceptualMcIndex === idx;
                              const showResult = conceptualFeedback !== null;
                              const isCorrect = idx === conceptualCheck.correctIndex;
                              return (
                                <label
                                  key={`${idx}-${option}`}
                                  className={`flex cursor-pointer items-start gap-2 rounded-lg border px-2.5 py-2 text-xs leading-relaxed transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus motion-reduce:transition-none ${
                                    showResult && isCorrect
                                      ? "border-success-400 bg-success-100 text-success-950"
                                      : showResult && selected
                                        ? "border-danger-300 bg-danger-50 text-danger-900"
                                        : selected
                                          ? "border-primary-400 bg-white text-slate-900"
                                          : "border-success-200 bg-white text-slate-700 hover:border-success-300"
                                  }`}
                                >
                                  <input
                                    type="radio"
                                    name="conceptual-check"
                                    value={idx}
                                    checked={selected}
                                    onChange={() => setConceptualMcIndex(idx)}
                                    className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-success-700"
                                  />
                                  <span className="min-w-0 break-words">
                                    {option}
                                    {showResult && isCorrect ? (
                                      <span className="sr-only"> (correct answer)</span>
                                    ) : null}
                                    {showResult && selected && !isCorrect ? (
                                      <span className="sr-only"> (your answer)</span>
                                    ) : null}
                                  </span>
                                </label>
                              );
                            })}
                          </fieldset>
                        ) : (
                          <div className="space-y-1.5">
                            <label
                              htmlFor="conceptual-response"
                              className="block text-xs font-medium text-slate-700"
                            >
                              Your explanation
                            </label>
                            <textarea
                              id="conceptual-response"
                              value={conceptualAnswer}
                              onChange={(e) => setConceptualAnswer(e.target.value)}
                              rows={3}
                              maxLength={800}
                              placeholder="Explain why in your own words (one or two sentences)..."
                              className="w-full resize-y rounded-lg border border-success-200 bg-white px-3 py-2 text-xs leading-relaxed text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-success-600"
                            />
                          </div>
                        )}

                        {conceptualFeedback ? (
                          <p
                            id="conceptual-feedback"
                            role="status"
                            aria-live="polite"
                            className={`text-xs leading-relaxed ${
                              conceptualFeedback.passed
                                ? "text-success-800"
                                : "text-warning-900"
                            }`}
                          >
                            {conceptualFeedback.passed ? "Passed: " : "Needs another look: "}
                            {conceptualFeedback.message}
                          </p>
                        ) : null}
                      </div>

                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
                        <span className="font-semibold text-slate-800">Lab mastery target: </span>
                        {topic.assessmentPrompt}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h2 className="font-display text-base font-semibold text-slate-900">
                            Study notes
                          </h2>
                          <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                            {user
                              ? "Synced to your account."
                              : "Saved locally in this browser. Sign in to sync across devices."}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              const snap = labRef.current?.getSnapshot() ?? labSnapshot;
                              if (!snap) return;
                              const stamp = new Date().toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              });
                              const entry = `[${stamp}] ${snap.summaryText}`;
                              setTopicNote(
                                topic.id,
                                currentNote.trim()
                                  ? `${currentNote.trim()}\n${entry}`
                                  : entry,
                              );
                            }}
                          >
                            <BookmarkPlus
                              className="h-3.5 w-3.5 text-primary-700"
                              aria-hidden="true"
                            />
                            Capture Lab State
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={!currentNote.trim()}
                            aria-describedby={!currentNote.trim() ? "notes-export-hint" : undefined}
                            onClick={() => {
                              const md = `# ${topic.title}\n\n${currentNote}\n`;
                              const blob = new Blob([md], {
                                type: "text/markdown;charset=utf-8",
                              });
                              const url = URL.createObjectURL(blob);
                              const a = document.createElement("a");
                              a.href = url;
                              a.download = `${topic.slug}-notes.md`;
                              a.click();
                              URL.revokeObjectURL(url);
                            }}
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            Export .md
                          </Button>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="study-notes"
                          className="block text-xs font-medium text-slate-700"
                        >
                          Notes for {topic.title}
                        </label>
                        <textarea
                          id="study-notes"
                          value={currentNote}
                          onChange={(e) => setTopicNote(topic.id, e.target.value)}
                          rows={6}
                          placeholder={
                            user
                              ? "Jot down your mental model, equations, or capture live lab snapshots here (synced to your account)..."
                              : "Jot down your mental model, equations, or capture live lab snapshots here (saved locally; sign in to sync across devices)..."
                          }
                          className="min-h-28 w-full resize-y rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-900 placeholder:text-slate-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500"
                        />
                      </div>
                      {!currentNote.trim() ? (
                        <p id="notes-export-hint" className="text-xs text-slate-600">
                          Write or capture a note to enable Markdown export.
                        </p>
                      ) : null}

                      {savedLessons.length > 0 ? (
                        <section
                          aria-labelledby="saved-replays-heading"
                          className="space-y-1.5 border-t border-slate-100 pt-3"
                        >
                          <h3
                            id="saved-replays-heading"
                            className="text-xs font-semibold text-slate-700"
                          >
                            Saved Replays
                          </h3>
                          <div className="space-y-1">
                            {savedLessons.slice(0, 3).map((lesson) => (
                              <button
                                key={lesson.id}
                                type="button"
                                onClick={() => replaySavedLesson(lesson)}
                                title={
                                  lesson.initialLabSnapshot
                                    ? "Restores the saved lab state, then replays from Beat 1"
                                    : "Replay saved lesson"
                                }
                                className="block w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-left text-xs leading-relaxed text-slate-700 hover:border-slate-300 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                              >
                                <span className="font-medium text-slate-800">
                                  {lesson.lessonTitle}
                                </span>{" "}
                                — {lesson.question}
                              </button>
                            ))}
                          </div>
                        </section>
                      ) : null}
                    </div>
                  )}
                </div>
              </section>
            </div>
          </div>
        </>
      )}
    </main>
  );
}
