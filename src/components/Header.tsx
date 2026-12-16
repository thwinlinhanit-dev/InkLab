import { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { Menu, X } from "lucide-react";
import { formatCredits } from "../billing/credits.ts";

interface HeaderProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  user: User | null;
  authReady: boolean;
  creditBalanceMillicredits: number;
  onSignIn: () => void;
  onOpenLedger: () => void;
}

export function Header({
  currentPath,
  onNavigate,
  user,
  authReady,
  creditBalanceMillicredits,
  onSignIn,
  onOpenLedger,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems = [
    { label: "Knowledge Tree", path: "/tree" },
    { label: "Python Lab", path: "/learn/python-list-aliasing" },
    { label: "Math Lab", path: "/learn/circle-area-unrolling" },
    { label: "Physics Lab", path: "/learn/projectile-motion-range" },
    { label: "Beat Studio", path: "/dev/beat-playground" },
  ];

  const isActive = (path: string) => {
    if (path === "/tree") return currentPath === "/" || currentPath === "/tree";
    return currentPath === path;
  };

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [currentPath]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 md:gap-8">
        {/* Zone 1: Single text wordmark */}
        <a
          href="/tree"
          onClick={(e) => {
            e.preventDefault();
            setMobileMenuOpen(false);
            onNavigate("/tree");
          }}
          className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          InkLab
        </a>

        {/* Zone 2: Clean single-line text nav links (desktop) */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
          {navItems.map((item) => (
            <a
              key={item.path}
              href={item.path}
              onClick={(e) => {
                e.preventDefault();
                onNavigate(item.path);
              }}
              className={`whitespace-nowrap shrink-0 py-1 transition-colors hover:text-slate-900 ${
                isActive(item.path)
                  ? "text-slate-900 underline underline-offset-8 decoration-2 decoration-sky-600"
                  : ""
              }`}
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: Single primary action + mobile menu trigger */}
        <div className="flex items-center gap-2 shrink-0">
          {!authReady ? (
            <span className="text-xs text-slate-400 whitespace-nowrap">Loading...</span>
          ) : user ? (
            <button
              type="button"
              onClick={onOpenLedger}
              className="px-3 sm:px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 tabular-nums"
            >
              {formatCredits(creditBalanceMillicredits)} Credits
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="px-3 sm:px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              Sign in with Google
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((open) => !open)}
            className="md:hidden inline-flex items-center justify-center p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-navigation-drawer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Responsive mobile navigation drawer */}
      {mobileMenuOpen ? (
        <div className="md:hidden fixed inset-0 top-16 z-40" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <button
            type="button"
            className="absolute inset-0 bg-slate-950/35 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
          />
          <aside
            id="mobile-navigation-drawer"
            className="absolute right-0 top-0 h-full w-72 max-w-[85vw] bg-white border-l border-slate-200 shadow-xl flex flex-col"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <span className="font-display text-base font-bold text-slate-900">Navigate</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                aria-label="Close navigation menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex flex-col p-3 gap-1 text-sm font-medium text-slate-700" aria-label="Mobile navigation">
              {navItems.map((item) => (
                <a
                  key={item.path}
                  href={item.path}
                  onClick={(e) => {
                    e.preventDefault();
                    setMobileMenuOpen(false);
                    onNavigate(item.path);
                  }}
                  className={`px-3 py-2.5 rounded-lg transition-colors ${
                    isActive(item.path)
                      ? "bg-sky-50 text-sky-900 font-semibold"
                      : "hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  {item.label}
                </a>
              ))}
            </nav>
          </aside>
        </div>
      ) : null}
    </header>
  );
}
