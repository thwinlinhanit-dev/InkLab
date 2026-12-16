import { assign, setup } from "xstate";
import type { Beat, BeatTimeline } from "./beat-schema.ts";

export interface BeatPlayerContext {
  timeline: BeatTimeline | null;
  currentIndex: number;
  error: string | null;
  isMuted: boolean;
  playbackNonce: number;
}

export type BeatPlayerEvent =
  | { type: "LOAD_START" }
  | { type: "LOAD_SUCCESS"; timeline: BeatTimeline }
  | { type: "UPDATE_TIMELINE"; timeline: BeatTimeline }
  | { type: "LOAD_ERROR"; error: string }
  | { type: "BEAT_ENDED" }
  | { type: "LEARNER_CHECK_PASSED" }
  | { type: "SKIP" }
  | { type: "PAUSE" }
  | { type: "RESUME" }
  | { type: "REPLAY_BEAT" }
  | { type: "JUMP_TO_BEAT"; index: number }
  | { type: "TOGGLE_MUTE" }
  | { type: "RESET" };

export const beatPlayerMachine = setup({
  types: {
    context: {} as BeatPlayerContext,
    events: {} as BeatPlayerEvent,
  },
  guards: {
    currentBeatRequiresPause: ({ context }) => {
      const beat = context.timeline?.beats[context.currentIndex];
      return Boolean(beat?.pauseForLearner);
    },
    hasNextBeat: ({ context }) => {
      if (!context.timeline) return false;
      return context.currentIndex + 1 < context.timeline.beats.length;
    },
    isValidBeatIndex: ({ context, event }) => {
      if (event.type !== "JUMP_TO_BEAT" || !context.timeline) return false;
      return event.index >= 0 && event.index < context.timeline.beats.length;
    },
  },
  actions: {
    setTimeline: assign(({ event }) => {
      if (event.type !== "LOAD_SUCCESS") return {};
      return {
        timeline: event.timeline,
        currentIndex: 0,
        error: null,
        playbackNonce: Date.now(),
      };
    }),
    updateTimeline: assign(({ context, event }) => {
      if (event.type !== "UPDATE_TIMELINE") return {};
      // Streaming update: swap in the fuller timeline without resetting the
      // current beat index, playback nonce, or in-flight audio/ink!
      return {
        timeline: event.timeline,
        currentIndex: Math.min(context.currentIndex, Math.max(0, event.timeline.beats.length - 1)),
      };
    }),
    advanceBeat: assign({
      currentIndex: ({ context }) => context.currentIndex + 1,
      playbackNonce: ({ context }) => context.playbackNonce + 1,
    }),
    jumpToBeatIndex: assign(({ context, event }) => {
      if (event.type !== "JUMP_TO_BEAT") return {};
      return {
        currentIndex: event.index,
        playbackNonce: context.playbackNonce + 1,
      };
    }),
    bumpNonce: assign({
      playbackNonce: ({ context }) => context.playbackNonce + 1,
    }),
    setError: assign(({ event }) => {
      if (event.type !== "LOAD_ERROR") return {};
      return { error: event.error };
    }),
    toggleMute: assign({
      isMuted: ({ context }) => !context.isMuted,
    }),
    resetPlayer: assign({
      timeline: null,
      currentIndex: 0,
      error: null,
      playbackNonce: 0,
    }),
  },
}).createMachine({
  id: "beatPlayer",
  initial: "idle",
  context: {
    timeline: null,
    currentIndex: 0,
    error: null,
    isMuted: false,
    playbackNonce: 0,
  },
  on: {
    UPDATE_TIMELINE: {
      actions: "updateTimeline",
    },
    TOGGLE_MUTE: {
      actions: "toggleMute",
    },
    RESET: {
      target: ".idle",
      actions: "resetPlayer",
    },
    LOAD_START: {
      target: ".loading_explanation",
      actions: assign({ error: null }),
    },
    LOAD_SUCCESS: {
      target: ".playing_beat",
      actions: "setTimeline",
    },
    JUMP_TO_BEAT: {
      guard: "isValidBeatIndex",
      target: ".playing_beat",
      actions: "jumpToBeatIndex",
    },
  },
  states: {
    idle: {},
    loading_explanation: {
      on: {
        LOAD_ERROR: {
          target: "error",
          actions: "setError",
        },
      },
    },
    playing_beat: {
      on: {
        PAUSE: {
          target: "paused",
        },
        REPLAY_BEAT: {
          target: "playing_beat",
          reenter: true,
          actions: "bumpNonce",
        },
        BEAT_ENDED: [
          {
            guard: "currentBeatRequiresPause",
            target: "waiting_for_learner",
          },
          {
            guard: "hasNextBeat",
            target: "playing_beat",
            reenter: true,
            actions: "advanceBeat",
          },
          {
            target: "completed",
          },
        ],
        SKIP: [
          {
            guard: "hasNextBeat",
            target: "playing_beat",
            reenter: true,
            actions: "advanceBeat",
          },
          {
            target: "completed",
          },
        ],
      },
    },
    paused: {
      on: {
        RESUME: {
          target: "playing_beat",
        },
        REPLAY_BEAT: {
          target: "playing_beat",
          actions: "bumpNonce",
        },
        SKIP: [
          {
            guard: "hasNextBeat",
            target: "playing_beat",
            actions: "advanceBeat",
          },
          {
            target: "completed",
          },
        ],
      },
    },
    waiting_for_learner: {
      on: {
        LEARNER_CHECK_PASSED: [
          {
            guard: "hasNextBeat",
            target: "playing_beat",
            actions: "advanceBeat",
          },
          {
            target: "completed",
          },
        ],
        SKIP: [
          {
            guard: "hasNextBeat",
            target: "playing_beat",
            actions: "advanceBeat",
          },
          {
            target: "completed",
          },
        ],
        REPLAY_BEAT: {
          target: "playing_beat",
          actions: "bumpNonce",
        },
      },
    },
    completed: {
      on: {
        REPLAY_BEAT: {
          target: "playing_beat",
          actions: assign({
            currentIndex: 0,
            playbackNonce: ({ context }) => context.playbackNonce + 1,
          }),
        },
      },
    },
    error: {},
  },
});

export function getActiveBeat(context: BeatPlayerContext): Beat | null {
  if (!context.timeline) return null;
  return context.timeline.beats[context.currentIndex] ?? null;
}
