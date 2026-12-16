import { useCallback, useEffect, useImperativeHandle, useState, type Ref } from "react";
import { RotateCcw } from "lucide-react";
import type { Topic } from "../../curriculum/schema.ts";
import { NumericSlider, ToggleGroup } from "../../components/LabControls.tsx";
import type { LabController, LabStateSnapshot } from "../registry.ts";
import {
  OPTICS_RANGES,
  computeLens,
  createInitialOpticsState,
  describeOpticsState,
  evaluateOpticsCondition,
  type LensType,
  type OpticsLabState,
} from "./optics-logic.ts";

interface Props {
  topic: Topic;
  ref?: Ref<LabController>;
  onStateChange?: (snapshot: LabStateSnapshot) => void;
  predictionUnlocked?: boolean;
}

const LENS_OPTIONS: ReadonlyArray<{ value: LensType; label: string }> = [
  { value: "convex", label: "Convex (converging)" },
  { value: "concave", label: "Concave (diverging)" },
];

const R = OPTICS_RANGES;
const VIEW_W = 600;
const VIEW_H = 280;
const LENS_X = 300;
const AXIS_Y = 140;
const PX_PER_CM_X = 2.8;
const PX_PER_CM_Y = 7;
const RIGHT_EDGE = VIEW_W - 16;
const LEFT_EDGE = 16;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function pickNumber(primary: unknown, fallback: unknown): number | null {
  return finiteNumber(primary) ?? finiteNumber(fallback);
}

function toX(cm: number): number {
  return LENS_X + cm * PX_PER_CM_X;
}

function yOnLine(x1: number, y1: number, x2: number, y2: number, x: number): number {
  if (Math.abs(x2 - x1) < 1e-9) return y1;
  return y1 + ((y2 - y1) * (x - x1)) / (x2 - x1);
}

function Arrow({
  x,
  yBase,
  yTip,
  stroke,
  dashed,
}: {
  x: number;
  yBase: number;
  yTip: number;
  stroke: string;
  dashed?: boolean;
}) {
  const dir = Math.sign(yTip - yBase) || -1;
  return (
    <g>
      <line
        x1={x}
        y1={yBase}
        x2={x}
        y2={yTip}
        stroke={stroke}
        strokeWidth={3}
        strokeDasharray={dashed ? "6 4" : undefined}
      />
      <polygon
        points={`${x},${yTip} ${x - 5},${yTip - dir * 9} ${x + 5},${yTip - dir * 9}`}
        fill={stroke}
      />
    </g>
  );
}

export function RayOpticsLab({
  topic,
  ref,
  onStateChange,
  predictionUnlocked = true,
}: Props) {
  const cfg = topic.initialLabConfig ?? {};
  const [state, setState] = useState<OpticsLabState>(() => createInitialOpticsState(cfg));
  const [lastAction, setLastAction] = useState("loaded_topic");

  useEffect(() => {
    setState(createInitialOpticsState(topic.initialLabConfig ?? {}));
    setLastAction("loaded_topic");
  }, [topic.id, topic.initialLabConfig]);

  const buildSnapshot = useCallback((): LabStateSnapshot => {
    const lens = computeLens(state);
    return {
      labId: "ray-optics",
      summaryText: describeOpticsState(state),
      structuredState: { ...state, image: lens },
      lastUserAction: lastAction,
      error: null,
    };
  }, [lastAction, state]);

  useEffect(() => {
    onStateChange?.(buildSnapshot());
  }, [buildSnapshot, onStateChange]);

  useImperativeHandle(
    ref,
    () => ({
      executeCommand(action: string, payload: Record<string, unknown>) {
        if (!predictionUnlocked) return;
        setLastAction(`labCommand:${action}`);
        setState((prev) => {
          if (action === "restore_snapshot") {
            const snap =
              payload.snapshot && typeof payload.snapshot === "object"
                ? (payload.snapshot as { structuredState?: Record<string, unknown> })
                : null;
            const restored = (snap?.structuredState ?? payload) as Record<string, unknown>;
            return createInitialOpticsState({ ...prev, ...restored });
          }
          if (action === "set_lens_type") {
            const type = payload.lensType ?? payload.value;
            if (type === "convex" || type === "concave") {
              const magnitude = Math.abs(prev.focalLengthCm);
              return {
                ...prev,
                lensType: type,
                focalLengthCm: type === "concave" ? -magnitude : magnitude,
              };
            }
            return prev;
          }
          if (action === "set_focal_length") {
            const raw = pickNumber(payload.focalLengthCm, payload.focalLength);
            if (raw === null) return prev;
            const magnitude = clamp(Math.abs(raw), R.focalLengthCm.min, R.focalLengthCm.max);
            const lensType: LensType = raw < 0 ? "concave" : "convex";
            return {
              ...prev,
              lensType,
              focalLengthCm: lensType === "concave" ? -magnitude : magnitude,
            };
          }
          if (action === "set_object_distance") {
            const value = pickNumber(payload.objectDistanceCm, payload.objectDistance ?? payload.distance);
            if (value === null) return prev;
            return {
              ...prev,
              objectDistanceCm: clamp(value, R.objectDistanceCm.min, R.objectDistanceCm.max),
            };
          }
          if (action === "set_object_height") {
            const value = pickNumber(payload.objectHeightCm, payload.objectHeight ?? payload.height);
            if (value === null) return prev;
            return {
              ...prev,
              objectHeightCm: clamp(value, R.objectHeightCm.min, R.objectHeightCm.max),
            };
          }
          if (action === "set_screen_distance") {
            const value = pickNumber(payload.screenDistanceCm, payload.screenDistance ?? payload.distance);
            if (value === null) return prev;
            return {
              ...prev,
              screenDistanceCm: clamp(value, R.screenDistanceCm.min, R.screenDistanceCm.max),
            };
          }
          if (action === "set_rays_visible") {
            const raw = payload.raysVisible ?? payload.visible;
            if (typeof raw === "boolean") return { ...prev, raysVisible: raw };
            if (typeof raw === "string") {
              return { ...prev, raysVisible: !["false", "0", "off", "no"].includes(raw.toLowerCase()) };
            }
            return { ...prev, raysVisible: !prev.raysVisible };
          }
          return prev;
        });
      },
      getSnapshot: buildSnapshot,
      checkCondition(expectedCondition: string) {
        return evaluateOpticsCondition(state, expectedCondition);
      },
    }),
    [buildSnapshot, predictionUnlocked, state],
  );

  const lens = computeLens(state);
  const focalMagnitude = Math.abs(state.focalLengthCm);
  const objectXTick = clamp(toX(-state.objectDistanceCm), 12, VIEW_W - 12);
  const screenX = clamp(toX(state.screenDistanceCm), 20, VIEW_W - 20);
  const objTipY = AXIS_Y - state.objectHeightCm * PX_PER_CM_Y;
  const imageDistance = lens.imageDistanceCm;
  const imageOffScale = imageDistance !== null && Math.abs(imageDistance) > 80;
  const rawImageX = imageDistance !== null ? toX(imageDistance) : LENS_X;
  const imageX = clamp(rawImageX, 24, VIEW_W - 24);
  const rawImageTipY =
    lens.imageHeightCm !== null ? AXIS_Y - lens.imageHeightCm * PX_PER_CM_Y : AXIS_Y;
  const imageTipY = clamp(rawImageTipY, 18, VIEW_H - 18);
  const imageVirtual = imageDistance !== null && imageDistance < 0;
  const nearFocalX = LENS_X - focalMagnitude * PX_PER_CM_X;
  const farFocalX = LENS_X + focalMagnitude * PX_PER_CM_X;

  const parallelRightY =
    state.lensType === "convex"
      ? yOnLine(LENS_X, objTipY, farFocalX, AXIS_Y, RIGHT_EDGE)
      : yOnLine(nearFocalX, AXIS_Y, LENS_X, objTipY, RIGHT_EDGE);
  const centerRightY = yOnLine(objectXTick, objTipY, LENS_X, AXIS_Y, RIGHT_EDGE);
  const parallelLeftY = yOnLine(LENS_X, objTipY, RIGHT_EDGE, parallelRightY, LEFT_EDGE);
  const centerLeftY = yOnLine(objectXTick, objTipY, LENS_X, AXIS_Y, LEFT_EDGE);

  const updateState = (patch: Partial<OpticsLabState>, action: string) => {
    if (!predictionUnlocked) return;
    setState((prev) => ({ ...prev, ...patch }));
    setLastAction(action);
  };

  const focusButtonDisabled =
    !predictionUnlocked ||
    lens.imageDistanceCm === null ||
    !lens.imageReal ||
    lens.imageDistanceCm < R.screenDistanceCm.min ||
    lens.imageDistanceCm > R.screenDistanceCm.max;

  return (
    <div className="flex flex-col gap-4 w-full">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ToggleGroup
          label="Lens type"
          value={state.lensType}
          options={LENS_OPTIONS}
          disabled={!predictionUnlocked}
          onChange={(value) =>
            updateState(
              {
                lensType: value,
                focalLengthCm:
                  value === "concave" ? -Math.abs(state.focalLengthCm) : Math.abs(state.focalLengthCm),
              },
              `set_lens_type:${value}`,
            )
          }
        />
        <button
          type="button"
          disabled={!predictionUnlocked}
          onClick={() => {
            setState(createInitialOpticsState(cfg));
            setLastAction("reset");
          }}
          className="inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          Reset bench
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-3">
          <figure className="border border-slate-200 rounded-xl bg-white p-3 space-y-2">
            <figcaption className="text-xs font-semibold text-slate-800">
              Thin-lens ray diagram (not to scale vertically)
            </figcaption>
            <svg
              viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
              role="img"
              aria-labelledby="optics-svg-title optics-svg-desc"
              className="w-full h-auto"
            >
              <title id="optics-svg-title">Thin lens ray diagram</title>
              <desc id="optics-svg-desc">
                {state.lensType === "convex" ? "Convex lens" : "Concave lens"} with focal length{" "}
                {state.focalLengthCm.toFixed(1)} centimeters, object at {state.objectDistanceCm.toFixed(1)} cm
                on the left, screen at {state.screenDistanceCm.toFixed(1)} cm on the right.{" "}
                {lens.imageAtInfinity
                  ? "The image forms at infinity."
                  : `Image at ${imageDistance?.toFixed(2)} cm, ${lens.imageReal ? "real and inverted" : "virtual and upright"}, magnification ${lens.magnification?.toFixed(2)}.`}{" "}
                The screen is {lens.screenFocused ? "in focus" : "out of focus"}.
              </desc>

              {/* Principal axis */}
              <line x1={16} y1={AXIS_Y} x2={VIEW_W - 8} y2={AXIS_Y} stroke="#94a3b8" strokeWidth={1.5} />
              <text x={VIEW_W - 12} y={AXIS_Y - 8} textAnchor="end" className="fill-slate-500 text-[10px]">
                principal axis
              </text>

              {/* Focal points */}
              {[nearFocalX, farFocalX].map((x, index) => (
                <g key={`${x}-${index}`}>
                  <line x1={x} y1={AXIS_Y - 6} x2={x} y2={AXIS_Y + 6} stroke="#334155" strokeWidth={2} />
                  <text x={x} y={AXIS_Y + 20} textAnchor="middle" className="fill-slate-700 text-[10px] font-bold">
                    F
                  </text>
                </g>
              ))}

              {/* Lens */}
              {state.lensType === "convex" ? (
                <path
                  d={`M ${LENS_X} 38 Q ${LENS_X - 20} ${AXIS_Y} ${LENS_X} 242 Q ${LENS_X + 20} ${AXIS_Y} ${LENS_X} 38 Z`}
                  fill="#e0f2fe"
                  stroke="#0369a1"
                  strokeWidth={2}
                />
              ) : (
                <path
                  d={`M ${LENS_X - 14} 38 Q ${LENS_X + 3} ${AXIS_Y} ${LENS_X - 14} 242 L ${LENS_X + 14} 242 Q ${LENS_X - 3} ${AXIS_Y} ${LENS_X + 14} 38 Z`}
                  fill="#e0f2fe"
                  stroke="#0369a1"
                  strokeWidth={2}
                />
              )}
              <text x={LENS_X} y={28} textAnchor="middle" className="fill-slate-800 text-[11px] font-semibold">
                {state.lensType === "convex" ? "Convex lens" : "Concave lens"} (f = {state.focalLengthCm.toFixed(1)} cm)
              </text>

              {/* Screen */}
              <line
                x1={screenX}
                y1={52}
                x2={screenX}
                y2={AXIS_Y + 68}
                stroke={lens.screenFocused ? "#059669" : "#64748b"}
                strokeWidth={3}
                strokeDasharray={lens.screenFocused ? undefined : "7 4"}
              />
              <text
                x={clamp(screenX, 64, VIEW_W - 68)}
                y={44}
                textAnchor="middle"
                className={`text-[10px] font-semibold ${lens.screenFocused ? "fill-emerald-700" : "fill-slate-600"}`}
              >
                Screen {state.screenDistanceCm.toFixed(1)} cm · {lens.screenFocused ? "In focus" : "Out of focus"}
              </text>

              {/* Principal rays */}
              {state.raysVisible ? (
                <g>
                  <line
                    x1={objectXTick}
                    y1={objTipY}
                    x2={LENS_X}
                    y2={objTipY}
                    stroke="#7c3aed"
                    strokeWidth={1.8}
                  />
                  <line
                    x1={LENS_X}
                    y1={objTipY}
                    x2={RIGHT_EDGE}
                    y2={parallelRightY}
                    stroke="#7c3aed"
                    strokeWidth={1.8}
                  />
                  <line
                    x1={objectXTick}
                    y1={objTipY}
                    x2={RIGHT_EDGE}
                    y2={centerRightY}
                    stroke="#0f766e"
                    strokeWidth={1.8}
                  />
                  {imageVirtual ? (
                    <>
                      <line
                        x1={LENS_X}
                        y1={objTipY}
                        x2={LEFT_EDGE}
                        y2={parallelLeftY}
                        stroke="#7c3aed"
                        strokeWidth={1.5}
                        strokeDasharray="6 4"
                      />
                      <line
                        x1={LENS_X}
                        y1={AXIS_Y}
                        x2={LEFT_EDGE}
                        y2={centerLeftY}
                        stroke="#0f766e"
                        strokeWidth={1.5}
                        strokeDasharray="6 4"
                      />
                    </>
                  ) : null}
                  <text x={20} y={22} className="fill-violet-700 text-[10px]">
                    Parallel ray
                  </text>
                  <text x={98} y={22} className="fill-teal-700 text-[10px]">
                    Center ray
                  </text>
                </g>
              ) : (
                <text x={LENS_X} y={222} textAnchor="middle" className="fill-slate-500 text-[10px]">
                  Rays hidden (toggle Show principal rays)
                </text>
              )}

              {/* Object */}
              <Arrow x={objectXTick} yBase={AXIS_Y} yTip={objTipY} stroke="#1d4ed8" />
              <text x={clamp(objectXTick, 34, VIEW_W - 34)} y={AXIS_Y + 34} textAnchor="middle" className="fill-blue-800 text-[10px] font-semibold">
                Object {state.objectHeightCm.toFixed(1)} cm
              </text>

              {/* Image */}
              {!lens.imageAtInfinity && imageDistance !== null ? (
                <>
                  <Arrow
                    x={imageX}
                    yBase={AXIS_Y}
                    yTip={imageTipY}
                    stroke={lens.imageReal ? "#b45309" : "#be185d"}
                    dashed={!lens.imageReal}
                  />
                  <text
                    x={clamp(imageX, 46, VIEW_W - 46)}
                    y={AXIS_Y + 48}
                    textAnchor="middle"
                    className={`text-[10px] font-semibold ${lens.imageReal ? "fill-amber-800" : "fill-pink-800"}`}
                  >
                    {lens.imageReal ? "Real image (solid)" : "Virtual image (dashed)"} · di{" "}
                    {imageDistance.toFixed(2)} cm{imageOffScale ? " (off-scale)" : ""}
                  </text>
                </>
              ) : (
                <text x={LENS_X} y={184} textAnchor="middle" className="fill-slate-700 text-[11px] font-semibold">
                  Image at infinity · outgoing rays are parallel
                </text>
              )}
            </svg>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-slate-500">
              <span>Blue solid arrow: object</span>
              <span>Solid arrow: real image</span>
              <span>Dashed arrow: virtual image</span>
              <span>Dashed ray lines: backward extension</span>
            </div>
          </figure>

          <div
            role="status"
            aria-live="polite"
            className="border border-emerald-200 rounded-xl bg-emerald-50/60 p-3 text-xs text-emerald-950 leading-relaxed"
          >
            <div className="font-semibold text-emerald-900 mb-0.5">Current result</div>
            {describeOpticsState(state)}
          </div>

          <div className="border border-slate-200 rounded-xl bg-white p-3 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <caption className="text-left text-[11px] font-semibold text-slate-700 mb-1.5">
                Image data (text alternative to the ray diagram)
              </caption>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <th scope="row" className="py-1 pr-2 font-medium text-slate-600">Lens / signed focal length</th>
                  <td className="py-1 text-slate-900">
                    {state.lensType === "convex" ? "Convex (converging)" : "Concave (diverging)"} ·{" "}
                    <span className="font-mono">{state.focalLengthCm.toFixed(2)} cm</span>
                  </td>
                </tr>
                <tr>
                  <th scope="row" className="py-1 pr-2 font-medium text-slate-600">Object distance / height</th>
                  <td className="py-1 font-mono text-slate-900">
                    {state.objectDistanceCm.toFixed(2)} cm / {state.objectHeightCm.toFixed(2)} cm
                  </td>
                </tr>
                <tr>
                  <th scope="row" className="py-1 pr-2 font-medium text-slate-600">Image distance</th>
                  <td className="py-1 font-mono text-slate-900">
                    {lens.imageAtInfinity || imageDistance === null
                      ? "At infinity (no finite image)"
                      : `${imageDistance.toFixed(3)} cm`}
                  </td>
                </tr>
                <tr>
                  <th scope="row" className="py-1 pr-2 font-medium text-slate-600">Magnification</th>
                  <td className="py-1 font-mono text-slate-900">
                    {lens.imageAtInfinity || lens.magnification === null
                      ? "—"
                      : `${lens.magnification.toFixed(4)}× (${lens.imageMagnified ? "magnified" : "reduced/equal"})`}
                  </td>
                </tr>
                <tr>
                  <th scope="row" className="py-1 pr-2 font-medium text-slate-600">Image character</th>
                  <td className="py-1 text-slate-900">
                    {lens.imageAtInfinity
                      ? "No finite image"
                      : `${lens.imageReal ? "Real" : "Virtual"}, ${lens.imageInverted ? "inverted" : "upright"}, height ${(lens.imageHeightCm ?? 0).toFixed(2)} cm`}
                  </td>
                </tr>
                <tr>
                  <th scope="row" className="py-1 pr-2 font-medium text-slate-600">Screen</th>
                  <td className="py-1 text-slate-900">
                    {state.screenDistanceCm.toFixed(2)} cm · {lens.screenFocused ? "In focus" : "Out of focus"}
                  </td>
                </tr>
                <tr>
                  <th scope="row" className="py-1 pr-2 font-medium text-slate-600">Principal rays</th>
                  <td className="py-1 text-slate-900">{state.raysVisible ? "Visible" : "Hidden"}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-4">
          <div className="border border-slate-200 rounded-xl bg-white p-4 space-y-4">
            <p className="text-xs text-slate-600">
              Paraxial thin lens: <span className="font-mono">1/f = 1/dₒ + 1/dᵢ</span> and{" "}
              <span className="font-mono">m = −dᵢ/dₒ</span>. Positive dᵢ is a real image on the far
              side; negative dᵢ is a virtual image on the object side.
            </p>
            <NumericSlider
              label="Focal length magnitude |f|"
              value={focalMagnitude}
              min={R.focalLengthCm.min}
              max={R.focalLengthCm.max}
              step={R.focalLengthCm.step}
              unit="cm"
              decimals={1}
              accentClass="accent-indigo-600"
              disabled={!predictionUnlocked}
              hint={`Signed focal length is ${state.focalLengthCm.toFixed(1)} cm (${state.lensType === "convex" ? "positive for convex" : "negative for concave"}).`}
              onChange={(value) =>
                updateState(
                  {
                    focalLengthCm:
                      state.lensType === "concave" ? -Math.abs(value) : Math.abs(value),
                  },
                  "set_focal_length",
                )
              }
            />
            <NumericSlider
              label="Object distance dₒ"
              value={state.objectDistanceCm}
              min={R.objectDistanceCm.min}
              max={R.objectDistanceCm.max}
              step={R.objectDistanceCm.step}
              unit="cm"
              decimals={1}
              accentClass="accent-indigo-600"
              disabled={!predictionUnlocked}
              onChange={(value) => updateState({ objectDistanceCm: value }, "set_object_distance")}
            />
            <NumericSlider
              label="Object height hₒ"
              value={state.objectHeightCm}
              min={R.objectHeightCm.min}
              max={R.objectHeightCm.max}
              step={R.objectHeightCm.step}
              unit="cm"
              decimals={2}
              accentClass="accent-indigo-600"
              disabled={!predictionUnlocked}
              onChange={(value) => updateState({ objectHeightCm: value }, "set_object_height")}
            />
            <NumericSlider
              label="Screen distance"
              value={state.screenDistanceCm}
              min={R.screenDistanceCm.min}
              max={R.screenDistanceCm.max}
              step={R.screenDistanceCm.step}
              unit="cm"
              decimals={1}
              accentClass="accent-indigo-600"
              disabled={!predictionUnlocked}
              hint="A sharp real image forms on the screen when the screen sits within 0.5 cm of dᵢ."
              onChange={(value) => updateState({ screenDistanceCm: value }, "set_screen_distance")}
            />
            <button
              type="button"
              disabled={focusButtonDisabled}
              onClick={() => {
                if (imageDistance === null) return;
                updateState(
                  {
                    screenDistanceCm: clamp(
                      Math.round(imageDistance * 10) / 10,
                      R.screenDistanceCm.min,
                      R.screenDistanceCm.max,
                    ),
                  },
                  "align_screen_to_image",
                );
              }}
              className="min-h-9 px-3 py-1.5 text-xs font-medium rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-900 hover:bg-indigo-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60"
            >
              Align screen to real image
            </button>
            <label className="flex items-center gap-2 min-h-9 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={state.raysVisible}
                disabled={!predictionUnlocked}
                onChange={(event) =>
                  updateState({ raysVisible: event.target.checked }, "set_rays_visible")
                }
                className="w-5 h-5 accent-indigo-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
              />
              Show principal rays
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!predictionUnlocked || state.lensType !== "convex"}
                onClick={() =>
                  updateState(
                    {
                      objectDistanceCm: clamp(
                        2 * focalMagnitude,
                        R.objectDistanceCm.min,
                        R.objectDistanceCm.max,
                      ),
                    },
                    "preset:object_at_2f",
                  )
                }
                className="min-h-9 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60"
              >
                Object at 2F (dₒ = 2|f|)
              </button>
              <button
                type="button"
                disabled={!predictionUnlocked || state.lensType !== "convex"}
                onClick={() =>
                  updateState(
                    {
                      objectDistanceCm: clamp(
                        0.5 * focalMagnitude,
                        R.objectDistanceCm.min,
                        R.objectDistanceCm.max,
                      ),
                    },
                    "preset:inside_focal",
                  )
                }
                className="min-h-9 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60"
              >
                Object inside F (dₒ = 0.5|f|)
              </button>
            </div>
          </div>

          <p className="text-[11px] text-slate-500 leading-relaxed">
            Scope note: paraxial thin-lens model only (ignores lens thickness, spherical aberration,
            and dispersion). Screen focus tolerance is ±0.5 cm; real images are inverted, virtual
            images are upright.
          </p>
        </div>
      </div>
    </div>
  );
}
