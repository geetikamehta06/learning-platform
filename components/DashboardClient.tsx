"use client";

import { useState } from "react";
import Link from "next/link";

const COMPANIES = [
  { slug: "microsoft", name: "Microsoft" },
  { slug: "google", name: "Google" },
  { slug: "zeotap", name: "Zeotap" },
  { slug: "swiggy", name: "Swiggy" },
  { slug: "zomato", name: "Zomato" },
  { slug: "twitter", name: "Twitter/X" },
  { slug: "nykaa", name: "Nykaa" },
];

export interface DashboardClientProps {
  problems: { slug: string; title: string; moduleSlug: string; difficulty: string; status: "Solved" | "Attempting" | "New"; statementSummary: string }[];
  modules: { slug: string; title: string }[];
  attemptsForStats: { problemSlug: string; state: string; startedAt: string }[];
  tagCounts: { tag: string; count: number }[];
}

export default function DashboardClient({ problems, modules, attemptsForStats, tagCounts }: DashboardClientProps) {
  const [selectedTopic, setSelectedTopic] = useState<string | null>(null);
  const [selectedDifficulty, setSelectedDifficulty] = useState<string | null>(null);
  const [selectedStatus, setSelectedStatus] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const filteredProblems = problems.filter((p) => {
    const matchesTopic = !selectedTopic || p.moduleSlug === selectedTopic;
    const matchesDifficulty = !selectedDifficulty || p.difficulty === selectedDifficulty;
    const matchesStatus = !selectedStatus || p.status === selectedStatus;
    const matchesSearch = p.title.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesTopic && matchesDifficulty && matchesStatus && matchesSearch;
  });

  const activeDays = new Set(attemptsForStats.map((a) => a.startedAt.slice(0, 10))).size;

  const stats = {
    totalProblems: problems.length,
    solvedCount: problems.filter((p) => p.status === "Solved").length,
    attemptingCount: problems.filter((p) => p.status === "Attempting").length,
    streakDays: activeDays,
    avgIndependence: 100,
    dueRecallCount: 0,
    weaknessTags: tagCounts?.slice(0, 4) || [],
    topics:
      modules?.map((m: { slug: string; title: string }) => {
        const inModule = problems.filter((p) => p.moduleSlug === m.slug);
        return {
          slug: m.slug,
          title: m.title,
          total: inModule.length,
          solved: inModule.filter((p) => p.status === "Solved").length,
        };
      }) || [],
  };

  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      {/* Header */}
      <header className="mb-10">
        <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
          Think first · Code smarter · Ace interviews
        </p>
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
          Socratic Coding Coach
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-zinc-600 dark:text-zinc-400">
          Stop memorizing answers—build real problem-solving instincts. Break
          down the question, plan your logic, and write Python step by step
          with an AI coach that guides you without giving away the solution.
        </p>
      </header>

      {/* Daily Practice Hero Card */}
      <section className="mb-8 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/40 p-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <h2 className="mb-1 text-xl font-semibold">Today’s Daily Practice</h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              45–60 min/day · built for learners &amp; engineers switching to product companies
            </p>
          </div>
          <div className="flex gap-3 text-sm">
            <span className="rounded bg-emerald-100 dark:bg-emerald-900/60 px-3 py-1 font-medium text-emerald-700 dark:text-emerald-300">
              Streak {stats.streakDays} day{stats.streakDays === 1 ? "" : "s"}
            </span>
            <span className="rounded bg-zinc-200 dark:bg-zinc-800 px-3 py-1 font-medium text-zinc-700 dark:text-zinc-300">
              Independence {stats.avgIndependence}
            </span>
            <span className="rounded bg-sky-100 dark:bg-sky-900/60 px-3 py-1 font-medium text-sky-700 dark:text-sky-300">
              {stats.dueRecallCount} due recall{" " + (stats.dueRecallCount === 1 ? "card" : "cards")}
            </span>
          </div>
        </div>
        {problems.length > 0 && (
          <div className="mt-6 flex items-center justify-between gap-4 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Recommended next
              </p>
              <h3 className="mt-0.5 font-semibold text-zinc-900 dark:text-zinc-100">
                {problems[0]?.title}
              </h3>
              <p className="text-xs text-zinc-500">
                {problems[0]?.moduleSlug} · {problems[0]?.difficulty}
              </p>
            </div>
            <Link
              href={`/solve/${problems[0]?.slug}`}
              className="shrink-0 rounded bg-emerald-600 px-4 py-2 text-sm font-medium text-white dark:bg-emerald-700 hover:bg-emerald-700 dark:hover:bg-emerald-600"
            >
              Start problem
            </Link>
          </div>
        )}
      </section>

      {/* Target Company Readiness Strip */}
      <section className="mb-8">
        <div className="mb-4 flex items-baseline justify-between">
          <h2 className="text-xl font-semibold">Target Company Readiness</h2>
          <Link
            href="/companies"
            className="text-sm font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
          >
            Open Company Hub →
          </Link>
        </div>
        <div className="flex flex-wrap gap-3">
          {COMPANIES.map((c) => (
            <Link
              key={c.slug}
              href="/companies"
              className="rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900/40 px-4 py-2 text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition"
            >
              {c.name}
            </Link>
          ))}
        </div>
      </section>

      {/* 15-Topic Mastery Heatmap + Weakness Tags */}
      <section className="mb-8 grid lg:grid-cols-2 gap-8">
        <div className="lg:col-span-1">
          <h2 className="mb-4 text-xl font-semibold">Topic Mastery Heatmap</h2>
          <div className="space-y-3">
            {stats.topics.map((t) => {
              const pct = t.total > 0 ? Math.round((t.solved / t.total) * 100) : 0;
              return (
                <div key={t.slug} className="group">
                  <div className="mb-1 flex justify-between text-xs font-medium">
                    <span className="text-zinc-700 dark:text-zinc-300">{t.title}</span>
                    <span className="text-zinc-500 dark:text-zinc-500">
                      {t.solved}/{t.total}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full border border-zinc-200 dark:border-zinc-800 bg-zinc-200 dark:bg-zinc-800">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${pct >= 66 ? "bg-emerald-600" : pct >= 33 ? "bg-amber-600" : "bg-red-600"}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <div>
          <h2 className="mb-4 text-xl font-semibold">Top Weakness Tags</h2>
          <div className="rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/40 p-4">
            {stats.weaknessTags.length > 0 ? (
              <ul className="space-y-2">
                {stats.weaknessTags.map((w) => (
                  <li key={w.tag} className="flex justify-between text-sm">
                    <span className="text-zinc-700 dark:text-zinc-300">{w.tag}</span>
                    <span className="text-zinc-500 dark:text-zinc-500">{w.count}x</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-zinc-500 dark:text-zinc-500">No weakness data yet — solve a problem to see tags.</p>
            )}
          </div>
        </div>
      </section>

      {/* Problem Explorer */}
      <section className="mb-8">
        <div className="mb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold">Problem Explorer</h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {filteredProblems.length} questions · {modules.length} topics · Love Babbar DSA sheet
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              placeholder="Search problems…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900/60 px-3 py-1.5 text-sm text-zinc-900 dark:text-zinc-100 focus:border-emerald-500 focus:outline-none"
            />
            <select
              value={selectedTopic ?? "All topics"}
              onChange={(e) => setSelectedTopic(e.target.value === "All topics" ? null : e.target.value)}
              className="rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900/60 px-3 py-1.5 text-sm text-zinc-900 dark:text-zinc-100 focus:border-emerald-500 focus:outline-none"
            >
              <option>All topics</option>
              {modules.map((m) => (
                <option key={m.slug} value={m.slug}>
                  {m.title}
                </option>
              ))}
            </select>
            <select
              value={selectedDifficulty ?? "All difficulties"}
              onChange={(e) => setSelectedDifficulty(e.target.value === "All difficulties" ? null : e.target.value)}
              className="rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900/60 px-3 py-1.5 text-sm text-zinc-900 dark:text-zinc-100 focus:border-emerald-500 focus:outline-none"
            >
              <option value="All difficulties">All difficulties</option>
              <option value="basic">Basic</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
            <select
              value={selectedStatus ?? "All statuses"}
              onChange={(e) => setSelectedStatus(e.target.value === "All statuses" ? null : e.target.value)}
              className="rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900/60 px-3 py-1.5 text-sm text-zinc-900 dark:text-zinc-100 focus:border-emerald-500 focus:outline-none"
            >
              <option value="All statuses">All statuses</option>
              <option value="Solved">Solved</option>
              <option value="Attempting">Attempting</option>
              <option value="New">New</option>
            </select>
          </div>
        </div>

        {/* Collapsible 6-gate quick-guide */}
        <details className="mb-4 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/40">
          <summary className="flex items-center justify-between cursor-pointer px-4 py-2 text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800/60 list-none">
            <span>6-gate quick guide</span>
            <span className="text-xs">▾</span>
          </summary>
          <ol className="grid gap-2 sm:grid-cols-2 p-4">
            {[
              { n: "1", name: "Deconstruct", desc: "State constraints, I/O, edge cases before coding" },
              { n: "2", name: "Think", desc: "Brute force → optimal intuition, editor stays locked" },
              { n: "3", name: "Hints", desc: "L1–L4 progressive hints, solving at L0 scores higher" },
              { n: "4", name: "Code", desc: "Sandboxed Python + Java→Python Rosetta feedback" },
              { n: "4.5", name: "Defend", desc: "Complexity, edge cases, trade-offs — pass to continue" },
              { n: "5", name: "Post-mortem", desc: "Failure tags → spaced-repetition micro-drills" },
            ].map((g) => (
              <li
                key={g.n}
                className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3"
              >
                <span className="mr-2 font-mono text-xs text-emerald-600 dark:text-emerald-400">
                  Gate {g.n}
                </span>
                <span className="text-xs font-medium">{g.name}</span>
                <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-500">{g.desc}</p>
              </li>
            ))}
          </ol>
        </details>

        {/* Status filter pills */}
        <div className="mb-4 flex gap-2">
          {["All", "Solved", "Attempting", "New"].map((s) => (
            <button
              key={s}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                s === "All"
                  ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300"
                  : "border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900/60 text-zinc-700 dark:text-zinc-300"}
              }`}
            >
              {s}
            </button>
          ))}
        </div>

        {/* Problem list */}
        <div className="space-y-2">
          {filteredProblems.map((p) => {
            const statusColor: Record<string, string> = {
              Solved: "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900",
              Attempting: "bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-900",
              New: "bg-zinc-50 dark:bg-zinc-900/40 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-800",
            };
            return (
              <Link
                key={p.slug}
                href={`/solve/${p.slug}${p.status === "New" ? "?blind=1" : ""}`}
                className="flex items-center justify-between rounded border px-4 py-3 transition hover:bg-zinc-100 dark:hover:bg-zinc-900/60"
              >
                <div className="flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="font-medium">{p.title}</span>
                    <span
                      className={`ml-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${statusColor[p.status]}`}
                    >
                      {p.status}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {p.moduleSlug} · {p.difficulty}
                  </p>
                </div>
                <span className="text-emerald-600 dark:text-emerald-400">{p.difficulty}</span>
              </Link>
            );
          })}
          {filteredProblems.length === 0 && (
            <div className="col-span-full text-center text-zinc-500 dark:text-zinc-400 py-8">
              No problems match your filters. Try adjusting the topic, difficulty, or status.
            </div>
          )}
        </div>
      </section>
    </main>
  );
}