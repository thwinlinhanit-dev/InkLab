import type { KeyboardEvent, ReactNode } from "react";

export interface TabItem<T extends string> {
  id: T;
  label: ReactNode;
}

interface TabStripProps<T extends string> {
  idBase: string;
  label: string;
  value: T;
  items: ReadonlyArray<TabItem<T>>;
  onChange: (id: T) => void;
  /** Returns the DOM id of the panel controlled by this tab. */
  getPanelId: (id: T) => string;
  className?: string;
  fullWidth?: boolean;
}

/**
 * Accessible segmented tab strip: exposes tablist/tab semantics, roving
 * tabindex, arrow/Home/End navigation and visible focus styles.
 */
export function TabStrip<T extends string>({
  idBase,
  label,
  value,
  items,
  onChange,
  getPanelId,
  className = "",
  fullWidth = false,
}: TabStripProps<T>) {
  const focusTab = (id: T) => {
    requestAnimationFrame(() => {
      document.getElementById(`${idBase}-tab-${id}`)?.focus();
    });
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % items.length;
    else if (event.key === "ArrowLeft") nextIndex = (index - 1 + items.length) % items.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = items.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    const next = items[nextIndex];
    onChange(next.id);
    focusTab(next.id);
  };

  return (
    <div
      role="tablist"
      aria-label={label}
      className={`inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 ${
        fullWidth ? "flex w-full" : ""
      } ${className}`}
    >
      {items.map((item, index) => {
        const active = value === item.id;
        return (
          <button
            key={item.id}
            id={`${idBase}-tab-${item.id}`}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls={getPanelId(item.id)}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(item.id)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={`min-h-9 rounded-md py-1.5 text-xs font-medium transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
              fullWidth
                ? "flex min-w-0 flex-1 items-center justify-center px-1.5 text-center leading-snug sm:px-3"
                : "whitespace-nowrap px-3"
            } ${
              active
                ? "bg-white text-slate-900 shadow-xs ring-1 ring-slate-200"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
