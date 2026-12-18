import { useMemo, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  Lock,
  Plus,
  RotateCcw,
  SearchX,
  Sparkles,
  Undo2,
  Upload,
  Unlock,
} from "lucide-react";
import { KnowledgeDagGraph } from "../components/KnowledgeDagGraph.tsx";
import { Button } from "../components/ui/Button.tsx";
import { ConfirmDialog } from "../components/ui/ConfirmDialog.tsx";
import { TabStrip } from "../components/ui/TabStrip.tsx";
import { importCurriculumBundle, mergeTopicsAndEdges } from "../curriculum/importer.ts";
import {
  computeTopicStatuses,
  type DependencyEdge,
  type LabId,
  type Topic,
  type TopicMasteryRecord,
  type TopicNodeState,
} from "../curriculum/schema.ts";
import { getDueReviewTopics } from "../curriculum/spaced-repetition.ts";
import { ALL_LAB_IDS, LAB_METADATA, labShortLabel } from "../labs/registry.ts";
import { auth } from "../lib/firebase.ts";
import { useLabStore } from "../store/useLabStore.ts";

const SUBJECT_TABS: ReadonlyArray<{ id: "all" | Topic["subject"]; label: string }> = [
  { id: "all", label: "All" },
  { id: "python", label: "Python" },
  { id: "math", label: "Math & Data" },
  { id: "science", label: "Science" },
  { id: "cs", label: "CS & Logic" },
  { id: "general", label: "General & Arts" },
];

const VIEW_TABS: ReadonlyArray<{ id: "cards" | "dag"; label: string }> = [
  { id: "cards", label: "Cards" },
  { id: "dag", label: "DAG Graph" },
];

const BUILDER_TABS: ReadonlyArray<{ id: "ai" | "json"; label: string }> = [
  { id: "ai", label: "Generate with AI" },
  { id: "json", label: "Import Taxonomy JSON" },
];

interface KnowledgeTreePageProps {
  masteryMap: Record<string, TopicMasteryRecord>;
  onOpenTopic: (slug: string) => void;
  isSignedIn: boolean;
  onSignIn: () => void;
}

export function KnowledgeTreePage({
  masteryMap,
  onOpenTopic,
  isSignedIn,
  onSignIn,
}: KnowledgeTreePageProps) {
  const topics = useLabStore((s) => s.topics);
  const dependencies = useLabStore((s) => s.dependencies);
  const notesByTopic = useLabStore((s) => s.notesByTopic);
  const setCurriculum = useLabStore((s) => s.setCurriculum);
  const resetCurriculum = useLabStore((s) => s.resetCurriculum);

  const [subjectFilter, setSubjectFilter] = useState<"all" | Topic["subject"]>("all");
  const [labFilter, setLabFilter] = useState<"all" | LabId>("all");
  const [viewMode, setViewMode] = useState<"cards" | "dag">("cards");
  const [showBuilder, setShowBuilder] = useState(false);
  const [builderTab, setBuilderTab] = useState<"ai" | "json">("ai");
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiLabPref, setAiLabPref] = useState<"" | LabId>("");
  const [aiGenerating, setAiGenerating] = useState(false);
  const [importText, setImportText] = useState("");
  const [importStatus, setImportStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [resetUndo, setResetUndo] = useState<{
    topics: Topic[];
    dependencies: DependencyEdge[];
  } | null>(null);

  const nodeStates = useMemo(
    () => computeTopicStatuses(topics, dependencies, masteryMap),
    [topics, dependencies, masteryMap],
  );

  const filtered = useMemo(() => {
    return nodeStates.filter((n) => {
      if (subjectFilter !== "all" && n.topic.subject !== subjectFilter) return false;
      if (labFilter !== "all" && n.topic.labId !== labFilter) return false;
      return true;
    });
  }, [nodeStates, subjectFilter, labFilter]);

  const hasActiveFilters = subjectFilter !== "all" || labFilter !== "all";

  const dueReviews = useMemo(
    () => getDueReviewTopics(topics, masteryMap, Date.now()),
    [topics, masteryMap],
  );

  const filteredIds = useMemo(() => new Set(filtered.map((n) => n.topic.id)), [filtered]);
  const filteredEdges = useMemo(
    () =>
      dependencies.filter(
        (e) => filteredIds.has(e.topicId) && filteredIds.has(e.prerequisiteId),
      ),
    [dependencies, filteredIds],
  );

  const foundationNodes = filtered.filter((n) => n.hardPrereqs.length === 0);
  const dependentNodes = filtered.filter((n) => n.hardPrereqs.length > 0);

  const masteredCount = nodeStates.filter((n) => n.status === "mastered").length;

  const handleGenerateTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = aiPrompt.trim();
    if (!trimmed) return;
    setAiGenerating(true);
    setImportStatus(null);
    try {
      const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : null;
      const res = await fetch("/api/topics/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({
          prompt: trimmed,
          preferredLabId: aiLabPref || undefined,
          existingTopicIds: topics.map((t) => t.id),
          existingTopicSlugs: topics.map((t) => t.slug),
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload.error || "Failed to generate topic.");
      }

      const generatedTopic = payload.topic as Topic;
      const generatedEdge = payload.prerequisiteEdge as DependencyEdge | null | undefined;
      const merged = mergeTopicsAndEdges(topics, dependencies, {
        topics: [generatedTopic],
        dependencies: generatedEdge ? [generatedEdge] : [],
      });
      setCurriculum(merged.topics, merged.edges);
      setResetUndo(null);
      setImportStatus({
        ok: true,
        message: `Added "${generatedTopic.title}" to your personal Knowledge Tree.`,
      });
      setAiPrompt("");
    } catch (err) {
      setImportStatus({
        ok: false,
        message: err instanceof Error ? err.message : "Could not generate topic.",
      });
    } finally {
      setAiGenerating(false);
    }
  };

  const handleExportAllNotes = () => {
    const entries = topics
      .map((t) => ({ topic: t, note: (notesByTopic[t.id] ?? "").trim() }))
      .filter((entry) => entry.note.length > 0);
    if (entries.length === 0) return;

    const md = entries
      .map(
        ({ topic, note }) =>
          `# ${topic.title}\n\n*Subject:* ${topic.subject} | *Lab:* ${topic.labId}\n\n${note}\n`,
      )
      .join("\n---\n\n");

    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "inklab-study-notes.md";
    a.click();
    URL.revokeObjectURL(url);
  };

  const savedNotesCount = Object.values(notesByTopic).filter((n) => n.trim().length > 0).length;

  const handleImportTaxonomy = () => {
    setImportStatus(null);
    try {
      const parsed = JSON.parse(importText);
      const res = importCurriculumBundle(parsed, { topics, dependencies });
      if (!res.ok) {
        setImportStatus({ ok: false, message: res.error });
        return;
      }
      const merged = mergeTopicsAndEdges(topics, dependencies, res.bundle);
      setCurriculum(merged.topics, merged.edges);
      setResetUndo(null);
      setImportStatus({
        ok: true,
        message: `Imported ${res.bundle.topics.length} topic(s) and ${res.bundle.dependencies.length} prerequisite edge(s) with 0 cycles.`,
      });
      setImportText("");
    } catch (err) {
      setImportStatus({
        ok: false,
        message: err instanceof Error ? err.message : "Invalid JSON input.",
      });
    }
  };

  const handleConfirmReset = () => {
    setResetUndo({ topics, dependencies });
    resetCurriculum();
    setImportStatus({
      ok: true,
      message: "Curriculum reset to the default starter topics. Your study notes are unchanged.",
    });
    setResetConfirmOpen(false);
  };

  const handleUndoReset = () => {
    if (!resetUndo) return;
    setCurriculum(resetUndo.topics, resetUndo.dependencies);
    setResetUndo(null);
    setImportStatus({
      ok: true,
      message: "Restored your previous curriculum.",
    });
  };

  const clearFilters = () => {
    setSubjectFilter("all");
    setLabFilter("all");
  };

  const renderNodeCard = (node: TopicNodeState) => {
    const isLocked = node.status === "locked";
    const isMastered = node.status === "mastered";

    return (
      <article
        key={node.topic.id}
        className={`flex min-w-0 flex-col justify-between rounded-xl border p-4 sm:p-5 transition-colors ${
          isMastered
            ? "border-success-200 bg-white"
            : isLocked
              ? "border-slate-200 bg-slate-50/80"
              : "border-slate-200 bg-white hover:border-primary-300"
        }`}
      >
        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs">
            <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-slate-600">
              <span className="font-medium capitalize text-slate-700">
                {node.topic.subject}
              </span>
              <span aria-hidden="true">·</span>
              <span className="capitalize">{node.topic.type}</span>
              <span aria-hidden="true">·</span>
              <span className="capitalize">
                {labShortLabel(node.topic.labId)}
              </span>
            </div>

            {isMastered ? (
              <span className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-success-700">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Mastered
              </span>
            ) : isLocked ? (
              <span className="inline-flex items-center gap-1 whitespace-nowrap font-medium text-slate-600">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                Locked
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-primary-700">
                <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                Unlocked
              </span>
            )}
          </div>

          <div className="min-w-0">
            <h3 className="break-words font-display text-lg font-semibold text-slate-900">
              {node.topic.title}
            </h3>
            <p className="mt-1.5 break-words text-sm leading-relaxed text-slate-600">
              {node.topic.description}
            </p>
          </div>

          {node.hardPrereqs.length > 0 || node.softPrereqs.length > 0 ? (
            <div className="space-y-1.5 border-t border-slate-100 pt-2 text-xs text-slate-600">
              {node.hardPrereqs.map((edge) => {
                const prereq = topics.find((t) => t.id === edge.prerequisiteId);
                const prereqDone = masteryMap[edge.prerequisiteId]?.status === "mastered";
                return (
                  <div
                    key={edge.prerequisiteId}
                    className="flex flex-wrap items-start justify-between gap-x-3 gap-y-0.5"
                  >
                    <span className="min-w-0 break-words">
                      Requires:{" "}
                      <span className="font-medium text-slate-800">{prereq?.title}</span>
                    </span>
                    <span
                      className={
                        prereqDone
                          ? "shrink-0 font-medium text-success-700"
                          : "shrink-0 font-medium text-warning-700"
                      }
                    >
                      {prereqDone ? "Done" : "Pending"}
                    </span>
                  </div>
                );
              })}
              {node.softPrereqs.map((edge) => {
                const prereq = topics.find((t) => t.id === edge.prerequisiteId);
                return (
                  <div key={edge.prerequisiteId} className="break-words text-slate-600">
                    Helpful background: {prereq?.title}
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <span className="text-xs tabular-nums text-slate-600">
            {node.topic.evidence.length} mastery checks
          </span>

          {isLocked ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                const firstMissing = node.hardPrereqs.find(
                  (e) => masteryMap[e.prerequisiteId]?.status !== "mastered",
                );
                const target = topics.find((t) => t.id === firstMissing?.prerequisiteId);
                if (target) onOpenTopic(target.slug);
              }}
            >
              Start prerequisite
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          ) : (
            <Button variant="primary" size="sm" onClick={() => onOpenTopic(node.topic.slug)}>
              {isMastered ? "Review Lab" : "Open Lab"}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          )}
        </div>
      </article>
    );
  };

  const resultsPanel = (
    <div id="tree-results" role="tabpanel" aria-labelledby={`tree-subject-tab-${subjectFilter}`}>
      <div
        id="tree-view-panel"
        role="tabpanel"
        aria-labelledby={`tree-view-tab-${viewMode}`}
        className="space-y-8"
      >
        {filtered.length === 0 ? (
          <section className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
            <SearchX className="mx-auto h-8 w-8 text-slate-500" aria-hidden="true" />
            <h2 className="mt-3 font-display text-xl font-semibold text-slate-900">
              No topics match these filters
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600">
              {labFilter !== "all"
                ? `No ${LAB_METADATA[labFilter].name} topics are available for the selected subject.`
                : "Try a different subject or lab filter to see available topics."}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <Button variant="primary" size="sm" onClick={clearFilters}>
                Clear filters
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  clearFilters();
                  setShowBuilder(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add a topic
              </Button>
            </div>
          </section>
        ) : viewMode === "dag" ? (
          <KnowledgeDagGraph
            nodes={filtered}
            edges={filteredEdges}
            onOpenTopic={onOpenTopic}
          />
        ) : (
          <>
            {foundationNodes.length > 0 ? (
              <section className="space-y-4" aria-labelledby="foundations-heading">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <h2
                    id="foundations-heading"
                    className="font-display text-lg font-semibold text-slate-900"
                  >
                    01. Core Foundations
                  </h2>
                  <span className="text-xs text-slate-600">Unlocked immediately</span>
                </div>
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                  {foundationNodes.map(renderNodeCard)}
                </div>
              </section>
            ) : null}

            {dependentNodes.length > 0 ? (
              <section className="space-y-4" aria-labelledby="dependent-heading">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <h2
                    id="dependent-heading"
                    className="font-display text-lg font-semibold text-slate-900"
                  >
                    02. Dependent Concepts
                  </h2>
                  <span className="text-xs text-slate-600">
                    Unlock by mastering hard prerequisites
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                  {dependentNodes.map(renderNodeCard)}
                </div>
              </section>
            ) : null}
          </>
        )}
      </div>
    </div>
  );

  return (
    <main className="mx-auto max-w-[1200px] space-y-8 px-4 py-8 sm:space-y-10 sm:px-6 sm:py-10">
      {/* Focused Hero */}
      <section className="flex flex-col justify-between gap-6 border-b border-slate-200 pb-8 lg:flex-row lg:items-end">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-semibold text-primary-700">
            Knowledge Tree · Local-First Labs &amp; Synchronized Ink
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Learn by stepping through memory, geometry, and live ink sketches
          </h1>
          <p className="text-base leading-relaxed text-slate-600">
            Every interactive lab runs deterministically in your browser at zero AI cost. Master
            foundations to unlock downstream concepts, or summon voice-synced ink explanations
            whenever you get stuck.
          </p>
        </div>

        <div className="flex shrink-0 flex-col items-start gap-2.5 lg:items-end">
          <div className="text-sm font-medium tabular-nums text-slate-700">
            {masteredCount} of {topics.length} topics mastered
            <span className="mx-2 text-slate-400" aria-hidden="true">·</span>
            {savedNotesCount} {savedNotesCount === 1 ? "note" : "notes"} saved
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {savedNotesCount > 0 ? (
              <Button variant="secondary" size="sm" onClick={handleExportAllNotes}>
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export Notes (.md)
              </Button>
            ) : null}
            {!isSignedIn ? (
              <Button variant="secondary" size="sm" onClick={onSignIn}>
                Sync Progress with Google
              </Button>
            ) : null}
          </div>
        </div>
      </section>

      {/* Spaced-Repetition Review Queue */}
      {dueReviews.length > 0 ? (
        <section
          aria-labelledby="due-review-heading"
          className="space-y-2.5 rounded-xl border border-warning-200 bg-warning-50/80 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id="due-review-heading"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-warning-950"
            >
              <Clock className="h-4 w-4" aria-hidden="true" />
              Due for 2-Min Refresh
            </h2>
            <span className="text-xs text-warning-800">
              {dueReviews.length} mastered {dueReviews.length === 1 ? "topic is" : "topics are"}{" "}
              ready for a quick active-recall check
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {dueReviews.map((due) => (
              <button
                key={due.id}
                type="button"
                onClick={() => onOpenTopic(due.slug)}
                className="inline-flex min-h-9 max-w-full items-center gap-1.5 whitespace-normal rounded-lg border border-warning-300 bg-white px-3 py-1.5 text-left text-xs font-semibold text-warning-950 hover:bg-warning-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Refresh: {due.title}
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {/* Filter & View Switcher Controls */}
      <section className="space-y-4" aria-label="Topic controls">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-3">
            <div className="max-w-full min-w-0 overflow-x-auto p-0.5 -m-0.5">
              <TabStrip
                idBase="tree-subject"
                label="Filter topics by subject"
                value={subjectFilter}
                onChange={setSubjectFilter}
                getPanelId={() => "tree-results"}
                items={SUBJECT_TABS.map((tab) => ({
                  id: tab.id,
                  label: tab.id === "all" ? `${tab.label} (${topics.length})` : tab.label,
                }))}
              />
            </div>

            <select
              value={labFilter}
              onChange={(e) => setLabFilter(e.target.value as "all" | LabId)}
              aria-label="Filter by interactive lab"
              className="min-h-10 min-w-0 max-w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <option value="all">All Labs ({ALL_LAB_IDS.length})</option>
              {ALL_LAB_IDS.map((labId) => (
                <option key={labId} value={labId}>
                  {LAB_METADATA[labId].name}
                </option>
              ))}
            </select>

            <div className="max-w-full min-w-0 overflow-x-auto p-0.5 -m-0.5">
              <TabStrip
                idBase="tree-view"
                label="Topic view"
                value={viewMode}
                onChange={setViewMode}
                getPanelId={() => "tree-view-panel"}
                items={VIEW_TABS}
              />
            </div>
          </div>

          <Button
            variant="primary"
            size="sm"
            aria-expanded={showBuilder}
            aria-controls={showBuilder ? "topic-builder-panel" : undefined}
            onClick={() => setShowBuilder((s) => !s)}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {showBuilder ? "Close Topic Studio" : "Add or Generate Topic"}
          </Button>
        </div>

        <p role="status" aria-live="polite" className="text-xs text-slate-600">
          Showing {filtered.length} of {topics.length} {topics.length === 1 ? "topic" : "topics"}
          {hasActiveFilters ? " with the current filters." : "."}
        </p>
      </section>

      {/* Collapsible Personal Topic Studio (AI Generator + Taxonomy JSON Importer) */}
      {showBuilder ? (
        <section
          id="topic-builder-panel"
          aria-label="Topic Studio"
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="max-w-full min-w-0 overflow-x-auto p-0.5 -m-0.5">
              <TabStrip
                idBase="builder"
                label="Add topics"
                value={builderTab}
                onChange={setBuilderTab}
                getPanelId={() => "builder-tab-panel"}
                items={BUILDER_TABS.map((tab) => ({
                  id: tab.id,
                  label: (
                    <>
                      {tab.id === "ai" ? (
                        <Sparkles className="h-3.5 w-3.5 text-primary-700" aria-hidden="true" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {tab.label}
                    </>
                  ),
                }))}
              />
            </div>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => setResetConfirmOpen(true)}
              className="text-danger-700 hover:bg-danger-50 hover:text-danger-800"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset to Default
            </Button>
          </div>

          <div
            id="builder-tab-panel"
            role="tabpanel"
            aria-labelledby={`builder-tab-${builderTab}`}
          >
            {builderTab === "ai" ? (
              <form onSubmit={handleGenerateTopic} className="space-y-3">
                <p className="text-xs leading-relaxed text-slate-600">
                  Describe any Python, math, science, optics, chemistry, probability, or music
                  concept you want to practice. InkLab picks from all {ALL_LAB_IDS.length}{" "}
                  interactive labs and saves a tailored topic to your local Knowledge Tree.
                </p>
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <label
                      htmlFor="ai-topic-prompt"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Topic prompt
                    </label>
                    <input
                      id="ai-topic-prompt"
                      type="text"
                      value={aiPrompt}
                      onChange={(e) => setAiPrompt(e.target.value)}
                      placeholder="e.g., Python list mutation vs tuple safety, or low-gravity Moon projectiles"
                      className="min-h-10 w-full min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500"
                    />
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    <label
                      htmlFor="ai-lab-preference"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Preferred lab simulator
                    </label>
                    <select
                      id="ai-lab-preference"
                      value={aiLabPref}
                      onChange={(e) => setAiLabPref(e.target.value as "" | LabId)}
                      className="min-h-10 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:w-auto"
                    >
                      <option value="">Auto-choose Lab</option>
                      {ALL_LAB_IDS.map((labId) => (
                        <option key={labId} value={labId}>
                          {LAB_METADATA[labId].name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={aiGenerating || aiPrompt.trim().length < 3}
                    className="min-h-10 sm:self-end"
                  >
                    {aiGenerating ? "Generating..." : "Create Topic"}
                  </Button>
                </div>
                {aiGenerating ? (
                  <p role="status" className="text-xs text-slate-600">
                    Generating your topic. This can take a few seconds.
                  </p>
                ) : aiPrompt.trim().length < 3 ? (
                  <p className="text-xs text-slate-600">
                    Enter at least 3 characters to enable topic creation.
                  </p>
                ) : null}
              </form>
            ) : (
              <div className="space-y-3">
                <p className="text-xs leading-relaxed text-slate-600">
                  Paste JSON matching{" "}
                  <code>&#123; &quot;topics&quot;: [...], &quot;dependencies&quot;: [...] &#125;</code>
                  . Cycles are rejected automatically.
                </p>
                <div className="space-y-1.5">
                  <label
                    htmlFor="taxonomy-json"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Taxonomy JSON
                  </label>
                  <textarea
                    id="taxonomy-json"
                    value={importText}
                    onChange={(e) => setImportText(e.target.value)}
                    rows={4}
                    placeholder='{ "topics": [...], "dependencies": [...] }'
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-end gap-3">
                  {!importText.trim() ? (
                    <span className="text-xs text-slate-600">
                      Paste a JSON bundle to enable import.
                    </span>
                  ) : null}
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleImportTaxonomy}
                    disabled={!importText.trim()}
                  >
                    Validate &amp; Merge Topics
                  </Button>
                </div>
              </div>
            )}
          </div>
        </section>
      ) : null}

      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className={
          importStatus
            ? `flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
                importStatus.ok
                  ? "border-success-200 bg-success-50 text-success-800"
                  : "border-danger-200 bg-danger-50 text-danger-800"
              }`
            : "sr-only"
        }
      >
        {importStatus ? (
          <>
            <span>{importStatus.message}</span>
            {resetUndo ? (
              <Button variant="secondary" size="sm" onClick={handleUndoReset}>
                <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                Undo reset
              </Button>
            ) : null}
          </>
        ) : null}
      </div>

      {resultsPanel}

      <ConfirmDialog
        open={resetConfirmOpen}
        title="Reset curriculum to defaults?"
        description="This removes your custom and AI-generated topics and prerequisite edges, restoring the starter Knowledge Tree. Your study notes and mastery progress are kept. You can undo this right after resetting."
        confirmLabel="Reset curriculum"
        cancelLabel="Keep my curriculum"
        onConfirm={handleConfirmReset}
        onCancel={() => setResetConfirmOpen(false)}
      />
    </main>
  );
}
