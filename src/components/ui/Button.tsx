import type { ComponentProps } from "react";

type ButtonVariant = "primary" | "secondary" | "tonal" | "ghost" | "warning" | "danger";
type ButtonSize = "sm" | "md";

export interface ButtonProps extends ComponentProps<"button"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const BASE_CLASSES =
  "inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap";

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "min-h-9 px-3 py-1.5 text-xs",
  md: "min-h-10 px-4 py-2 text-sm",
};

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: "bg-primary-700 text-white hover:bg-primary-800",
  secondary:
    "border border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50",
  tonal:
    "border border-primary-200 bg-primary-50 text-primary-800 hover:bg-primary-100",
  ghost: "text-slate-700 hover:bg-slate-100 hover:text-slate-900",
  warning:
    "border border-warning-300 bg-warning-50 text-warning-950 hover:bg-warning-100",
  danger: "bg-danger-700 text-white hover:bg-danger-800",
};

/** Shared button primitive for consistent hierarchy, focus rings and contrast. */
export function Button({
  variant = "primary",
  size = "md",
  className = "",
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`${BASE_CLASSES} ${SIZE_CLASSES[size]} ${VARIANT_CLASSES[variant]} ${className}`}
      {...props}
    />
  );
}
