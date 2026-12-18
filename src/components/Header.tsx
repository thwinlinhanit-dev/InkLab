import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { User } from "firebase/auth";
import { ChevronDown, Menu, X } from "lucide-react";
import { formatCredits } from "../billing/credits.ts";
import type { Topic } from "../curriculum/schema.ts";
import { ALL_LAB_IDS, LAB_METADATA, labShortLabel } from "../labs/registry.ts";
import { Button } from "./ui/Button.tsx";

interface HeaderProps {
  currentPath: string;
  topics: Topic[];
  onNavigate: (path: string) => void;
  user: User | null;
  authReady: boolean;
  creditBalanceMillicredits: number;
  onSignIn: () => void;
  onOpenLedger: () => void;
}

export function Header({
  currentPath,
  topics,
  onNavigate,
  user,
  authReady,
  creditBalanceMillicredits,
  onSignIn,
  onOpenLedger,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [labsMenuOpen, setLabsMenuOpen] = useState(false);

  const mobileTriggerRef = useRef<HTMLButtonElement | null>(null);
  const mobileCloseRef = useRef<HTMLButtonElement | null>(null);
  const mobileDialogRef = useRef<HTMLDivElement | null>(null);
  const wasMobileOpenRef = useRef(false);

  const labsMenuRef = useRef<HTMLDivElement | null>(null);
  const labsTriggerRef = useRef<HTMLButtonElement | null>(null);

  const labLinks = ALL_LAB_IDS.map((labId) => {
    const representative = topics.find((topic) => topic.labId === labId);
    if (!representative) return null;
    return {
      id: labId,
      label: LAB_METADATA[labId].name,
      shortLabel: labShortLabel(labId),
      path: `/learn/${representative.slug}`,
    };
  }).filter((item): item is NonNullable<typeof item> => item !== null);

  let currentSlug = "";
  if (currentPath.startsWith("/learn/")) {
    try {
      currentSlug = decodeURIComponent(currentPath.slice("/learn/".length));
    } catch {
      currentSlug = "";
    }
  }
  const activeTopic = currentSlug ? topics.find((topic) => topic.slug === currentSlug) : undefined;
  const activeLab = activeTopic ? labLinks.find((lab) => lab.id === activeTopic.labId) : undefined;
  const isTreeActive = currentPath === "/tree" || currentPath === "/";
  // Keep the active lab pointing at the lesson the learner is actually on,
  // instead of the lab's representative topic.
  const pathForLab = (lab: (typeof labLinks)[number]) =>
    activeLab && lab.id === activeLab.id && currentPath.startsWith("/learn/") ? currentPath : lab.path;

  useEffect(() => {
    setMobileMenuOpen(false);
    setLabsMenuOpen(false);
  }, [currentPath]);

  // Close the desktop labs popover on outside click or Escape.
  useEffect(() => {
    if (!labsMenuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !labsMenuRef.current?.contains(event.target)) {
        setLabsMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setLabsMenuOpen(false);
        labsTriggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [labsMenuOpen]);

  // Make the rest of the app inert while the mobile navigation dialog is open.
  useEffect(() => {
    const appContent = document.getElementById("app-content");
    if (!appContent) return;
    if (mobileMenuOpen) {
      appContent.setAttribute("inert", "");
    } else {
      appContent.removeAttribute("inert");
    }
    return () => appContent.removeAttribute("inert");
  }, [mobileMenuOpen]);

  // Move focus into the drawer, trap Tab, close on Escape, and restore focus.
  useEffect(() => {
    if (!mobileMenuOpen) {
      if (wasMobileOpenRef.current) {
        wasMobileOpenRef.current = false;
        mobileTriggerRef.current?.focus();
      }
      return;
    }

    wasMobileOpenRef.current = true;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusFrame = requestAnimationFrame(() => mobileCloseRef.current?.focus());

    const getFocusable = () =>
      Array.from(
        mobileDialogRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]):not([tabindex="-1"]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter((element) => element.getClientRects().length > 0);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMobileMenuOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const focusables = getFocusable();
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (!mobileDialogRef.current?.contains(active)) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    const onFocusIn = (event: FocusEvent) => {
      if (
        event.target instanceof Node &&
        mobileDialogRef.current &&
        !mobileDialogRef.current.contains(event.target)
      ) {
        mobileCloseRef.current?.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("focusin", onFocusIn);
    return () => {
      cancelAnimationFrame(focusFrame);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("focusin", onFocusIn);
      document.body.style.overflow = previousOverflow;
    };
  }, [mobileMenuOpen]);

  const closeMenusAndNavigate = (path: string) => {
    setLabsMenuOpen(false);
    setMobileMenuOpen(false);
    onNavigate(path);
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
      <div
        className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-3 px-4 sm:gap-4 sm:px-6 md:gap-6"
        inert={mobileMenuOpen ? true : undefined}
      >
          {/* Zone 1: Wordmark */}
          <a
            href="/tree"
            onClick={(event) => {
              event.preventDefault();
              closeMenusAndNavigate("/tree");
            }}
            className="shrink-0 whitespace-nowrap font-display text-xl font-bold tracking-tight text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            InkLab
          </a>

          {/* Zone 2: Primary navigation derived from the live topic inventory */}
          <nav
            aria-label="Primary"
            className="hidden items-center gap-5 text-sm font-medium text-slate-600 md:flex"
          >
            <a
              href="/tree"
              onClick={(event) => {
                event.preventDefault();
                closeMenusAndNavigate("/tree");
              }}
              aria-current={isTreeActive ? "page" : undefined}
              className={`inline-flex min-h-8 shrink-0 items-center whitespace-nowrap rounded-sm py-1 transition-colors hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                isTreeActive
                  ? "font-semibold text-slate-900 underline decoration-primary-600 decoration-2 underline-offset-8"
                  : ""
              }`}
            >
              Knowledge Tree
            </a>

            {activeLab ? (
              <a
                href={pathForLab(activeLab)}
                title={activeLab.label}
                onClick={(event) => {
                  event.preventDefault();
                  closeMenusAndNavigate(pathForLab(activeLab));
                }}
                aria-current="page"
                className="inline-flex min-h-8 shrink-0 items-center whitespace-nowrap rounded-sm py-1 font-semibold text-slate-900 underline decoration-primary-600 decoration-2 underline-offset-8 transition-colors hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                {activeLab.shortLabel}
              </a>
            ) : null}

            <div ref={labsMenuRef} className="relative">
              <button
                ref={labsTriggerRef}
                type="button"
                aria-expanded={labsMenuOpen}
                aria-controls={labsMenuOpen ? "labs-nav-menu" : undefined}
                aria-haspopup="true"
                onClick={() => setLabsMenuOpen((open) => !open)}
                className="inline-flex min-h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-sm py-1 font-medium text-slate-600 transition-colors hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                All Labs
                <ChevronDown
                  className={`h-4 w-4 transition-transform motion-reduce:transition-none ${
                    labsMenuOpen ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                />
              </button>

              {labsMenuOpen ? (
                <div
                  id="labs-nav-menu"
                  className="absolute right-0 top-full z-50 mt-2 max-h-[min(32rem,calc(100vh-5.5rem))] w-[min(38rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-lg"
                >
                  <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                    {labLinks.map((lab) => {
                      const active = activeLab?.id === lab.id;
                      return (
                        <a
                          key={lab.id}
                          href={pathForLab(lab)}
                          aria-current={active ? "page" : undefined}
                          onClick={(event) => {
                            event.preventDefault();
                            closeMenusAndNavigate(pathForLab(lab));
                          }}
                          className={`rounded-lg px-3 py-2 text-left text-sm transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                            active
                              ? "bg-primary-50 font-semibold text-primary-900"
                              : "text-slate-700 hover:bg-slate-50 hover:text-slate-900"
                          }`}
                        >
                          {lab.label}
                        </a>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>
          </nav>

          {/* Zone 3: Account action + mobile menu trigger */}
          <div className="flex shrink-0 items-center gap-2">
            {!authReady ? (
              <span className="whitespace-nowrap text-xs text-slate-600">Loading…</span>
            ) : user ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={onOpenLedger}
                className="tabular-nums"
              >
                {formatCredits(creditBalanceMillicredits)} Credits
              </Button>
            ) : (
              <Button
                variant="primary"
                size="sm"
                onClick={onSignIn}
                aria-label="Sign in with Google"
              >
                <span className="sm:hidden">Sign in</span>
                <span className="hidden sm:inline">Sign in with Google</span>
              </Button>
            )}

            <button
              ref={mobileTriggerRef}
              type="button"
              onClick={() => setMobileMenuOpen((open) => !open)}
              className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus md:hidden"
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileMenuOpen}
              aria-controls={mobileMenuOpen ? "mobile-navigation-drawer" : undefined}
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
      </div>

      {/* Responsive mobile navigation dialog. Rendered in a portal because the
          sticky header uses backdrop-filter, which would otherwise become the
          containing block for position: fixed. */}
      {mobileMenuOpen && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={mobileDialogRef}
              className="fixed inset-0 z-50 md:hidden"
              role="dialog"
              aria-modal="true"
              aria-label="Navigation menu"
            >
          <div
            className="absolute inset-0 bg-slate-950/35 backdrop-blur-xs"
            aria-hidden="true"
            onMouseDown={() => setMobileMenuOpen(false)}
          />
          <aside
            id="mobile-navigation-drawer"
            className="absolute right-0 top-0 flex h-full w-80 max-w-[88vw] flex-col border-l border-slate-200 bg-white shadow-xl"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-5 py-3.5">
              <span className="font-display text-base font-bold text-slate-900">Navigate</span>
              <button
                ref={mobileCloseRef}
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                aria-label="Close navigation menu"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <nav
              aria-label="Mobile navigation"
              className="flex-1 space-y-1 overflow-y-auto p-3 text-sm font-medium text-slate-700"
            >
              <a
                href="/tree"
                aria-current={isTreeActive ? "page" : undefined}
                onClick={(event) => {
                  event.preventDefault();
                  closeMenusAndNavigate("/tree");
                }}
                className={`flex min-h-10 items-center rounded-lg px-3 py-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                  isTreeActive
                    ? "bg-primary-50 font-semibold text-primary-900"
                    : "hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                Knowledge Tree
              </a>

              <p className="px-3 pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                Interactive Labs
              </p>
              {labLinks.map((lab) => {
                const active = activeLab?.id === lab.id;
                return (
                  <a
                    key={lab.id}
                    href={pathForLab(lab)}
                    aria-current={active ? "page" : undefined}
                    onClick={(event) => {
                      event.preventDefault();
                      closeMenusAndNavigate(pathForLab(lab));
                    }}
                    className={`flex min-h-10 items-center rounded-lg px-3 py-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                      active
                        ? "bg-primary-50 font-semibold text-primary-900"
                        : "hover:bg-slate-50 hover:text-slate-900"
                    }`}
                  >
                    {lab.label}
                  </a>
                );
              })}
            </nav>
          </aside>
            </div>,
            document.body,
          )
        : null}
    </header>
  );
}
