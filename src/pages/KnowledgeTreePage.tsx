import { useMemo, useState } from "react";
import { ArrowRight, CheckCircle2, Clock, Download, Lock, Plus, RotateCcw, Sparkles, Upload, Unlock } from "lucide-react";
import { KnowledgeDagGraph } from "../components/KnowledgeDagGraph.tsx";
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
import { ALL_LAB_IDS, LAB_METADATA } from "../labs/registry.ts";
import { auth } from "../lib/firebase.ts";
import { useLabStore } from "../store/useLabStore.ts";

const SUBJECT_TABS: ReadonlyArray<{ id: "all" | Topic["subject"]; label: string }> = [
  { id: "all", label: "All" },
  { id: "python", label: "Python Memory" },
  { id: "math", label: "Visual Math" },
  { id: "science", label: "Physics & Waves" },
  { id: "cs", label: "CS & Logic" },
  { id: "general", label: "General Ink" },
];

function labShortLabel(labId: LabId): string {
  switch (labId) {
    case "python-trace":
      return "Memory Lab";
    case "visual-math":
      return "Math Canvas";
    case "physics-motion":
      return "Physics Sim";
    case "electronics-circuit":
      return "Circuit Lab";
    case "stats-data":
      return "Stats Lab";
    case "music-theory":
      return "Music Lab";
    case "economics-sim":
      return "Economics Lab";
    case "general-ink":
      return "General Ink";
    default:
      return "Lab";
  }
}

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

  const renderNodeCard = (node: TopicNodeState) => {
    const isLocked = node.status === "locked";
    const isMastered = node.status === "mastered";

    return (
      <div
        key={node.topic.id}
        className={`flex flex-col justify-between rounded-xl border p-5 transition-colors ${
          isMastered
            ? "border-emerald-200 bg-white"
            : isLocked
              ? "border-slate-200 bg-slate-50/80"
              : "border-slate-200 bg-white hover:border-sky-300"
        }`}
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 text-slate-500">
              <span className="font-medium text-slate-700 capitalize">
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
              <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold whitespace-nowrap">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Mastered
              </span>
            ) : isLocked ? (
              <span className="inline-flex items-center gap-1 text-slate-500 font-medium whitespace-nowrap">
                <Lock className="w-3.5 h-3.5" />
                Locked
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-sky-700 font-semibold whitespace-nowrap">
                <Unlock className="w-3.5 h-3.5" />
                Unlocked
              </span>
            )}
          </div>

          <div>
            <h3 className="font-display text-lg font-semibold text-slate-900">
              {node.topic.title}
            </h3>
            <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
              {node.topic.description}
            </p>
          </div>

          {node.hardPrereqs.length > 0 || node.softPrereqs.length > 0 ? (
            <div className="pt-2 border-t border-slate-100 text-xs text-slate-500 space-y-1">
              {node.hardPrereqs.map((edge) => {
                const prereq = topics.find((t) => t.id === edge.prerequisiteId);
                const prereqDone = masteryMap[edge.prerequisiteId]?.status === "mastered";
                return (
                  <div key={edge.prerequisiteId} className="flex items-center justify-between gap-2">
                    <span className="truncate">
                      Requires: <span className="font-medium text-slate-700">{prereq?.title}</span>
                    </span>
                    <span className={prereqDone ? "text-emerald-700 font-medium shrink-0" : "text-amber-700 font-medium shrink-0"}>
                      {prereqDone ? "Done" : "Pending"}
                    </span>
                  </div>
                );
              })}
              {node.softPrereqs.map((edge) => {
                const prereq = topics.find((t) => t.id === edge.prerequisiteId);
                return (
                  <div key={edge.prerequisiteId} className="text-slate-400 truncate">
                    Helpful background: {prereq?.title}
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>

        <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
          <span className="text-xs text-slate-500 tabular-nums">
            {node.topic.evidence.length} mastery checks
          </span>

          {isLocked ? (
            <button
              type="button"
              onClick={() => {
                const firstMissing = node.hardPrereqs.find(
                  (e) => masteryMap[e.prerequisiteId]?.status !== "mastered",
                );
                const target = topics.find((t) => t.id === firstMissing?.prerequisiteId);
                if (target) onOpenTopic(target.slug);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 whitespace-nowrap"
            >
              Start prerequisite
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onOpenTopic(node.topic.slug)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 whitespace-nowrap"
            >
              {isMastered ? "Review Lab" : "Open Lab"}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <main className="max-w-[1200px] mx-auto px-6 py-10 space-y-10">
      {/* Focused Hero */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-slate-200 pb-8">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-medium text-sky-700">
            Knowledge Tree · Local-First Labs &amp; Synchronized Ink
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
            Learn by stepping through memory, geometry, and live ink sketches
          </h1>
          <p className="text-base text-slate-600 leading-relaxed">
            Every interactive lab runs deterministically in your browser at zero AI cost. Master foundations to unlock downstream concepts, or summon voice-synced ink explanations whenever you get stuck.
          </p>
        </div>

        <div className="flex flex-col items-start lg:items-end gap-2.5 shrink-0">
          <div className="text-sm font-medium text-slate-700 tabular-nums">
            {masteredCount} of {topics.length} topics mastered
            <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
            {savedNotesCount} {savedNotesCount === 1 ? "note" : "notes"} saved
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {savedNotesCount > 0 ? (
              <button
                type="button"
                onClick={handleExportAllNotes}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Export Notes (.md)
              </button>
            ) : null}
            {!isSignedIn ? (
              <button
                type="button"
                onClick={onSignIn}
                className="px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                Sync Progress with Google
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {/* Spaced-Repetition Review Queue */}
      {dueReviews.length > 0 ? (
        <section
          aria-label="Due for 2-Min Refresh"
          className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold text-amber-950">
              <Clock className="w-4 h-4" />
              Due for 2-Min Refresh
            </h2>
            <span className="text-xs text-amber-800">
              {dueReviews.length} mastered {dueReviews.length === 1 ? "topic is" : "topics are"} ready for a quick active-recall check
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {dueReviews.map((due) => (
              <button
                key={due.id}
                type="button"
                onClick={() => onOpenTopic(due.slug)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-amber-300 bg-white text-amber-950 hover:bg-amber-100 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Refresh: {due.title}
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {/* Filter & View Switcher Controls */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {SUBJECT_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubjectFilter(tab.id)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  subjectFilter === tab.id
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {tab.id === "all" ? `${tab.label} (${topics.length})` : tab.label}
              </button>
            ))}
          </div>

          <select
            value={labFilter}
            onChange={(e) => setLabFilter(e.target.value as "all" | LabId)}
            aria-label="Filter by interactive lab"
            className="text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700"
          >
            <option value="all">All Labs ({ALL_LAB_IDS.length})</option>
            {ALL_LAB_IDS.map((labId) => (
              <option key={labId} value={labId}>
                {LAB_METADATA[labId].name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode("cards")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                viewMode === "cards"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Cards
            </button>
            <button
              type="button"
              onClick={() => setViewMode("dag")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                viewMode === "dag"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              DAG Graph
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowBuilder((s) => !s)}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          Add or Generate Topic
        </button>
      </div>

      {/* Collapsible Personal Topic Studio (AI Generator + Taxonomy JSON Importer) */}
      {showBuilder ? (
        <section className="border border-slate-200 rounded-xl bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setBuilderTab("ai")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  builderTab === "ai"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-sky-600" />
                Generate with AI
              </button>
              <button
                type="button"
                onClick={() => setBuilderTab("json")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  builderTab === "json"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                Import Taxonomy JSON
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                resetCurriculum();
                setImportStatus({ ok: true, message: "Reset curriculum to default starter topics." });
              }}
              className="text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              Reset to Default
            </button>
          </div>

          {builderTab === "ai" ? (
            <form onSubmit={handleGenerateTopic} className="space-y-3">
              <p className="text-xs text-slate-500">
                Describe any Python, Math, or Physics concept you want to practice. InkLab creates a tailored interactive lab topic and saves it to your local Knowledge Tree.
              </p>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="e.g., Python list mutation vs tuple safety, or low-gravity Moon projectiles"
                  className="flex-1 text-xs px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
                <select
                  value={aiLabPref}
                  onChange={(e) => setAiLabPref(e.target.value as "" | LabId)}
                  className="text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700"
                  aria-label="Preferred lab simulator"
                >
                  <option value="">Auto-choose Lab</option>
                  {ALL_LAB_IDS.map((labId) => (
                    <option key={labId} value={labId}>
                      {LAB_METADATA[labId].name}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={aiGenerating || aiPrompt.trim().length < 3}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                >
                  {aiGenerating ? "Generating..." : "Create Topic"}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-slate-500">
                Paste JSON matching <code>&#123; &quot;topics&quot;: [...], &quot;dependencies&quot;: [...] &#125;</code>. Cycles are rejected automatically.
              </p>
              <textarea
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                rows={4}
                placeholder='{ "topics": [...], "dependencies": [...] }'
                className="w-full font-mono text-xs border border-slate-200 rounded-lg p-3 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleImportTaxonomy}
                  disabled={!importText.trim()}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  Validate &amp; Merge Topics
                </button>
              </div>
            </div>
          )}

          {importStatus ? (
            <div className={`text-xs font-medium ${importStatus.ok ? "text-emerald-700" : "text-red-700"}`}>
              {importStatus.message}
            </div>
          ) : null}
        </section>
      ) : null}

      {viewMode === "dag" ? (
        <KnowledgeDagGraph
          nodes={filtered}
          edges={filteredEdges}
          onOpenTopic={onOpenTopic}
        />
      ) : (
        <>
          <section className="space-y-4">
            <div className="flex items-baseline justify-between">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                01. Core Foundations
              </h2>
              <span className="text-xs text-slate-500">Unlocked immediately</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {foundationNodes.map(renderNodeCard)}
            </div>
          </section>

          {dependentNodes.length > 0 ? (
            <section className="space-y-4">
              <div className="flex items-baseline justify-between">
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  02. Dependent Concepts
                </h2>
                <span className="text-xs text-slate-500">Unlock by mastering hard prerequisites</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {dependentNodes.map(renderNodeCard)}
              </div>
            </section>
          ) : null}
        </>
      )}
    </main>
  );
}
