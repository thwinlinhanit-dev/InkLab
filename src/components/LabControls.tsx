import { useId } from "react";

interface NumericSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  /** Optional finer step for the numeric input / stepper when the slider uses a coarser step. */
  numberStep?: number;
  onChange: (value: number) => void;
  unit?: string;
  decimals?: number;
  disabled?: boolean;
  accentClass?: string;
  hint?: string;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Accessible numeric control: a native range slider (keyboard arrows/Home/End)
 * paired with a numeric input for exact entry, both with visible labels and
 * minimum 36px touch targets. Used across the new simulation labs.
 */
export function NumericSlider({
  label,
  value,
  min,
  max,
  step,
  numberStep,
  onChange,
  unit,
  decimals = 2,
  disabled = false,
  accentClass = "accent-indigo-600",
  hint,
}: NumericSliderProps) {
  const id = useId();
  const display = Number.isFinite(value) ? value.toFixed(decimals) : "0";
  const inputValue = Number.isFinite(value) ? Number(value.toFixed(6)) : 0;
  const apply = (raw: string) => {
    if (raw === "") return;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    onChange(clamp(parsed, min, max));
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs font-medium text-slate-700">
          {label}
        </label>
        <div className="flex items-center gap-1.5">
          <input
            type="number"
            aria-label={`${label} exact value`}
            value={inputValue}
            min={min}
            max={max}
            step={numberStep ?? step}
            disabled={disabled}
            onChange={(event) => apply(event.target.value)}
            className="w-28 min-h-9 px-2 py-1 text-xs font-mono text-right rounded-md border border-slate-200 bg-white text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60"
          />
          {unit ? <span className="text-xs text-slate-500 min-w-8">{unit}</span> : null}
        </div>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={Number.isFinite(value) ? clamp(value, min, max) : min}
        disabled={disabled}
        aria-valuetext={`${display}${unit ? ` ${unit}` : ""}`}
        onChange={(event) => apply(event.target.value)}
        className={`w-full min-h-9 cursor-pointer ${accentClass} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-60`}
      />
      {hint ? <p className="text-[11px] text-slate-500">{hint}</p> : null}
    </div>
  );
}

interface ToggleGroupOption<T extends string> {
  value: T;
  label: string;
}

interface ToggleGroupProps<T extends string> {
  label: string;
  value: T;
  options: ReadonlyArray<ToggleGroupOption<T>>;
  onChange: (value: T) => void;
  disabled?: boolean;
}

/** Accessible segmented control using aria-pressed buttons with 36px targets. */
export function ToggleGroup<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled = false,
}: ToggleGroupProps<T>) {
  return (
    <div className="space-y-1.5">
      <div className="text-xs font-medium text-slate-700">{label}</div>
      <div
        role="group"
        aria-label={label}
        className="inline-flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg"
      >
        {options.map((option) => {
          const active = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              disabled={disabled}
              onClick={() => onChange(option.value)}
              className={`min-h-9 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60 ${
                active
                  ? "bg-white text-slate-900 shadow-xs ring-1 ring-slate-200"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
