import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import {
  ensureUserProfile,
  listCreditLedger,
  type CreditLedgerRecord,
} from "./billing/credits.ts";
import { CreditLedgerModal } from "./components/CreditLedgerModal.tsx";
import { ErrorBoundary } from "./components/ErrorBoundary.tsx";
import { Header } from "./components/Header.tsx";
import type { TopicMasteryRecord } from "./curriculum/schema.ts";
import { SEED_DEPENDENCIES, SEED_TOPICS } from "./curriculum/seed/topics.ts";
import { auth, logOut, signInWithGoogle } from "./lib/firebase.ts";
import { loadUserMastery } from "./lib/firestore-progress.ts";
import {
  extractCustomTopics,
  mergeWorkspaceWithRemote,
} from "./lib/workspace-merge.ts";
import { setWorkspaceSyncUser } from "./lib/workspace-sync-bridge.ts";
import {
  loadRemoteWorkspace,
  pushCustomTopicRemote,
  pushNoteRemote,
} from "./lib/workspace-sync.ts";
import { BeatPlaygroundPage } from "./pages/BeatPlaygroundPage.tsx";
import { KnowledgeTreePage } from "./pages/KnowledgeTreePage.tsx";
import { LearnWorkspacePage } from "./pages/LearnWorkspacePage.tsx";
import { PublicSharePage } from "./pages/PublicSharePage.tsx";
import { useLabStore } from "./store/useLabStore.ts";

const MASTERY_STORAGE_KEY = "inklab.personal.mastery.v1";
const SEED_TOPIC_IDS = new Set(SEED_TOPICS.map((t) => t.id));

function loadLocalMastery(): Record<string, TopicMasteryRecord> {
  if (typeof window === "undefined" || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(MASTERY_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, TopicMasteryRecord>) : {};
  } catch {
    return {};
  }
}

function saveLocalMastery(map: Record<string, TopicMasteryRecord>) {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    window.localStorage.setItem(MASTERY_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore quota error
  }
}

function normalizePath(pathname: string): string {
  if (!pathname || pathname === "/") return "/tree";
  return pathname;
}

async function syncWorkspaceForUser(userId: string): Promise<void> {
  const state = useLabStore.getState();
  const localCustomTopics = extractCustomTopics(state.topics, state.dependencies, SEED_TOPIC_IDS);
  const remote = await loadRemoteWorkspace(userId);
  const merged = mergeWorkspaceWithRemote(
    { notesByTopic: state.notesByTopic, customTopics: localCustomTopics },
    remote,
  );
  state.applySyncedWorkspace({
    notesByTopic: merged.notesByTopic,
    customTopics: merged.customTopics,
  });

  const uploads: Array<Promise<void>> = [];
  for (const [topicId, note] of Object.entries(merged.notesToUpload)) {
    uploads.push(pushNoteRemote(userId, topicId, note));
  }
  for (const topic of merged.topicsToUpload.topics) {
    uploads.push(pushCustomTopicRemote(userId, topic, merged.topicsToUpload.dependencies));
  }
  if (uploads.length > 0) {
    await Promise.allSettled(uploads);
  }
  try {
    const migrationKey = `inklab.sync.migrated.v1.${userId}`;
    if (!window.localStorage.getItem(migrationKey)) {
      window.localStorage.setItem(migrationKey, new Date().toISOString());
    }
  } catch {
    // Ignore storage issues
  }
}

export default function App() {
  const topics = useLabStore((s) => s.topics);
  const [currentPath, setCurrentPath] = useState<string>(() =>
    normalizePath(window.location.pathname),
  );
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [creditBalance, setCreditBalance] = useState(0);
  const [creditLedger, setCreditLedger] = useState<CreditLedgerRecord[]>([]);
  const [masteryMap, setMasteryMap] = useState<Record<string, TopicMasteryRecord>>(() =>
    loadLocalMastery(),
  );
  const [ledgerOpen, setLedgerOpen] = useState(false);

  const navigate = useCallback((path: string) => {
    const normalized = normalizePath(path);
    if (normalized !== window.location.pathname) {
      window.history.pushState({}, "", normalized);
    }
    setCurrentPath(normalized);
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  }, []);

  useEffect(() => {
    const onPop = () => setCurrentPath(normalizePath(window.location.pathname));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const refreshCreditBalance = useCallback(async (activeUser: User) => {
    try {
      const balance = await ensureUserProfile(activeUser);
      setCreditBalance(balance);
    } catch (err) {
      console.warn("Failed to refresh credits:", err);
    }
  }, []);

  const refreshAccountData = useCallback(async (activeUser: User) => {
    try {
      const balance = await ensureUserProfile(activeUser);
      setCreditBalance(balance);
      const [remoteMastery, ledger] = await Promise.all([
        loadUserMastery(activeUser.uid),
        listCreditLedger(activeUser.uid),
      ]);
      setMasteryMap((prev) => {
        const merged = { ...prev, ...remoteMastery };
        saveLocalMastery(merged);
        return merged;
      });
      setCreditLedger(ledger);
    } catch (err) {
      console.error("Failed to sync user data:", err);
    }
    try {
      await syncWorkspaceForUser(activeUser.uid);
    } catch (err) {
      console.warn("Workspace sync skipped:", err);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setWorkspaceSyncUser(nextUser?.uid ?? null);
      if (nextUser) {
        void refreshAccountData(nextUser);
      } else {
        setCreditBalance(0);
        setCreditLedger([]);
      }
    });
    return unsub;
  }, [refreshAccountData]);

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error("Google sign-in failed:", err);
    }
  };

  const handleMasteryUpdated = useCallback((record: TopicMasteryRecord) => {
    setMasteryMap((prev) => {
      const next = { ...prev, [record.topicId]: record };
      saveLocalMastery(next);
      return next;
    });
  }, []);

  const renderPage = () => {
    if (currentPath === "/dev/beat-playground") {
      return <BeatPlaygroundPage />;
    }

    if (currentPath.startsWith("/share/")) {
      const shareId = decodeURIComponent(currentPath.slice("/share/".length)).trim();
      return <PublicSharePage shareId={shareId} onNavigate={navigate} />;
    }

    if (currentPath.startsWith("/learn/")) {
      const slug = decodeURIComponent(currentPath.slice("/learn/".length));
      const topic = topics.find((t) => t.slug === slug) ?? topics[0];
      return (
        <LearnWorkspacePage
          topic={topic}
          user={user}
          masteryMap={masteryMap}
          onMasteryUpdated={handleMasteryUpdated}
          onRefreshCredits={() => {
            if (user) void refreshCreditBalance(user);
          }}
          onBackToTree={() => navigate("/tree")}
          onOpenTopic={(nextSlug) => navigate(`/learn/${nextSlug}`)}
          onSignIn={handleSignIn}
        />
      );
    }

    return (
      <KnowledgeTreePage
        masteryMap={masteryMap}
        onOpenTopic={(slug) => navigate(`/learn/${slug}`)}
        isSignedIn={Boolean(user)}
        onSignIn={handleSignIn}
      />
    );
  };

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
        <Header
          currentPath={currentPath}
          topics={topics}
          onNavigate={navigate}
          user={user}
          authReady={authReady}
          creditBalanceMillicredits={creditBalance}
          onSignIn={handleSignIn}
          onOpenLedger={() => {
            if (user) void refreshAccountData(user);
            setLedgerOpen(true);
          }}
        />

        <div id="app-content" className="flex flex-1 flex-col">
          <div className="flex-1">{renderPage()}</div>

          <footer className="mt-12 border-t border-slate-200 bg-white">
            <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-4 px-4 py-4 text-xs text-slate-600 sm:px-6">
              <span>InkLab · Tactile STEM Simulations &amp; Synchronized Sketching</span>
              <button
                type="button"
                onClick={() => navigate("/tree")}
                className="inline-flex min-h-8 items-center rounded-sm hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                Knowledge Tree
              </button>
            </div>
          </footer>
        </div>

        <CreditLedgerModal
          open={ledgerOpen}
          onClose={() => setLedgerOpen(false)}
          user={user}
          balanceMillicredits={creditBalance}
          ledger={creditLedger}
          onSignOut={() => {
            void logOut();
          }}
        />
      </div>
    </ErrorBoundary>
  );
}
