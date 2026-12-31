"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";

type Company = {
  slug: string;
  name: string;
  priorityTier: number;
  targetRoles: string[];
};

type CompanyQuestion = {
  id: string;
  companySlug: string;
  roleLevel: string;
  rawTitle: string;
  pattern: string | null;
  difficulty: string | null;
  importanceScore: number;
  mentionCount: number;
  sourceUrl: string | null;
  reportedDate: string | null;
  sourceTier: string;
  linkedProblemSlug: string | null;
};

type SynthesizedProblem = {
  slug: string;
  title: string;
  moduleSlug: string;
  difficulty: string;
  statementSummary: string;
  entryFunction: string;
  verification: {
    allPassed: boolean;
    skippedServerVerify?: boolean;
    results: { passed: boolean; actual?: unknown; error?: string }[];
  };
};

const COMPANIES_DEFAULT: Company[] = [
  { slug: "microsoft", name: "Microsoft", priorityTier: 1, targetRoles: ["SDE-1", "SDE-2"] },
  { slug: "google", name: "Google", priorityTier: 1, targetRoles: ["SDE-1", "SDE-2"] },
  { slug: "zeotap", name: "Zeotap", priorityTier: 2, targetRoles: ["SDE-1"] },
  { slug: "swiggy", name: "Swiggy", priorityTier: 2, targetRoles: ["SDE-1", "AI Engineer"] },
  { slug: "zomato", name: "Zomato", priorityTier: 2, targetRoles: ["SDE-1"] },
  { slug: "twitter", name: "Twitter/X", priorityTier: 2, targetRoles: ["SDE-1", "AI Engineer"] },
  { slug: "nykaa", name: "Nykaa", priorityTier: 3, targetRoles: ["SDE-1"] },
];

const ROLE_LEVELS = ["SDE-1", "SDE-2", "AI Engineer", "Other"];

export default function CompaniesPage() {
  const [companies, setCompanies] = useState<Company[]>(COMPANIES_DEFAULT);
  const [questions, setQuestions] = useState<CompanyQuestion[]>([]);
  const [filterCompany, setFilterCompany] = useState<string | null>(null);
  const [filterRole, setFilterRole] = useState<string | null>(null);
  const [rawQuestion, setRawQuestion] = useState("");
  const [synthesizing, setSynthesizing] = useState(false);
  const [synthesized, setSynthesized] = useState<SynthesizedProblem | null>(null);
  const [synthError, setSynthError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filterCompany) params.set("companySlug", filterCompany);
      if (filterRole) params.set("roleLevel", filterRole);
      params.set("limit", "50");

      const res = await fetch(`/api/intel?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to load company intel");
      const data = (await res.json()) as { companies: Company[]; questions: CompanyQuestion[] };

      if (data.companies.length > 0) setCompanies(data.companies);
      setQuestions(data.questions ?? []);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to load company intel");
    } finally {
      setLoading(false);
    }
  }, [filterCompany, filterRole]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const synthesizeQuestion = async (overrideText?: string, overrideCompany?: string) => {
    const promptText = (overrideText ?? rawQuestion).trim();
    if (!promptText) return;
    if (overrideText) setRawQuestion(overrideText);
    setSynthesizing(true);
    setSynthError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/intel/synthesize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rawQuestion: promptText,
          sourceCompany: overrideCompany ?? filterCompany ?? undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSynthError(data.error ?? "Synthesis failed");
        if (data.verification) {
          setSynthError((prev) => `${prev}\nVerification: ${data.verification.allPassed ? "passed" : "failed"}`);
        }
        return;
      }
      setSynthesized(data.problem as SynthesizedProblem);
      setMessage("Problem generated! Open it below.");
      fetchData();
    } catch (err) {
      setSynthError(err instanceof Error ? err.message : "Synthesis failed");
    } finally {
      setSynthesizing(false);
    }
  };

  const importantBlock = questions
    .slice()
    .sort((a, b) => b.importanceScore - a.importanceScore || b.mentionCount - a.mentionCount)
    .slice(0, 8);

  const latestBlock = questions
    .slice()
    .sort((a, b) => {
      const da = a.reportedDate ? new Date(a.reportedDate).getTime() : 0;
      const db = b.reportedDate ? new Date(b.reportedDate).getTime() : 0;
      return db - da;
    })
    .slice(0, 8);

  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <header className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Company Prep Hub</h1>
          <p className="mt-2 max-w-2xl text-base text-zinc-600 dark:text-zinc-400">
            Targeted interview questions for Microsoft, Google, Zeotap, Swiggy,
            Zomato, Twitter/X, and Nykaa — plus an Auto-Problem Builder for any
            custom question.
          </p>
        </div>
        <button
          onClick={fetchData}
          disabled={loading}
          className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50 transition"
        >
          {loading ? "Refreshing…" : "Refresh feed"}
        </button>
      </header>

      {/* Filter chips (separated into Company and Role groups) */}
      <section className="mb-8 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs font-medium uppercase tracking-wider text-zinc-500">
            Company
          </span>
          <button
            onClick={() => setFilterCompany(null)}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
              !filterCompany
                ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300"
                : "border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900/60 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
            }`}
          >
            All companies
          </button>
          {companies.map((c) => (
            <button
              key={c.slug}
              onClick={() => setFilterCompany(filterCompany === c.slug ? null : c.slug)}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                filterCompany === c.slug
                  ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300"
                  : "border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900/60 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs font-medium uppercase tracking-wider text-zinc-500">
            Role
          </span>
          <button
            onClick={() => setFilterRole(null)}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
              !filterRole
                ? "border-sky-500 bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300"
                : "border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900/60 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
            }`}
          >
            All roles
          </button>
          {ROLE_LEVELS.map((r) => (
            <button
              key={r}
              onClick={() => setFilterRole(filterRole === r ? null : r)}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                filterRole === r
                  ? "border-sky-500 bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300"
                  : "border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900/60 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </section>

      {/* Important / High-Frequency Block */}
      <section className="mb-8">
        <div className="mb-4 flex items-baseline justify-between">
          <h2 className="text-xl font-semibold">Important · High-Frequency</h2>
          <span className="text-xs text-zinc-500">
            Ranked by recent interview frequency
          </span>
        </div>
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/40">
                <th className="px-4 py-2 text-zinc-500 font-medium">Question</th>
                <th className="px-4 py-2 text-zinc-500 font-medium">Company</th>
                <th className="px-4 py-2 text-zinc-500 font-medium">Role</th>
                <th className="px-4 py-2 text-zinc-500 font-medium">Pattern</th>
                <th className="px-4 py-2 text-zinc-500 font-medium text-right">Score</th>
                <th className="px-4 py-2 text-zinc-500 font-medium text-right">Mentions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {importantBlock.length > 0 ? (
                importantBlock.map((q) => {
                  const company = companies.find((c) => c.slug === q.companySlug);
                  return (
                    <tr key={q.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/30 transition">
                      <td className="px-4 py-3">
                        {q.linkedProblemSlug ? (
                          <Link
                            href={`/solve/${q.linkedProblemSlug}`}
                            className="font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
                          >
                            {q.rawTitle}
                          </Link>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium text-zinc-700 dark:text-zinc-300">
                              {q.rawTitle}
                            </span>
                            <button
                              type="button"
                              onClick={() => synthesizeQuestion(q.rawTitle, q.companySlug)}
                              disabled={synthesizing}
                              className="rounded border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 disabled:opacity-50"
                            >
                              Build runnable →
                            </button>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">{company?.name ?? q.companySlug}</td>
                      <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">{q.roleLevel}</td>
                      <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">{q.pattern ?? "—"}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs">{q.importanceScore.toFixed(1)}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs">{q.mentionCount}</td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-zinc-500">
                    No matching questions for this filter. Clear filters or paste a question below to build one.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Latest Interview Reports Feed */}
      <section className="mb-8">
        <div className="mb-4 flex items-baseline justify-between">
          <h2 className="text-xl font-semibold">Latest Interview Reports</h2>
        </div>
        <div className="rounded border border-zinc-200 dark:border-zinc-800 overflow-hidden">
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {latestBlock.length > 0 ? (
              latestBlock.map((q) => (
                <div key={q.id} className="px-4 py-3 hover:bg-zinc-50 dark:hover:bg-zinc-900/30 transition">
                  <div className="flex items-baseline justify-between gap-2">
                    <Link
                      href={q.linkedProblemSlug ? `/solve/${q.linkedProblemSlug}` : "#"}
                      className={q.linkedProblemSlug
                        ? "font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
                        : "font-medium text-zinc-700 dark:text-zinc-300"}
                    >
                      {q.rawTitle}
                    </Link>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-medium ${
                        q.sourceTier === "verified"
                          ? "bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300"
                          : "bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300"
                      }`}
                    >
                      {q.sourceTier.replace("_", " ")}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                    {q.companySlug} · {q.roleLevel} · {q.reportedDate ?? "Date unknown"}{" "}
                    {q.sourceUrl && (
                      <a
                        href={q.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-emerald-600 dark:text-emerald-400 underline"
                      >
                        source
                      </a>
                    )}
                  </p>
                </div>
              ))
            ) : (
              <div className="px-4 py-4 text-center text-zinc-500 dark:text-zinc-500">
                No interview reports yet.
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Paste Any Question — Auto-Problem Builder */}
      <section className="mb-8 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/40 p-6">
        <div className="mb-4 flex items-baseline justify-between">
          <h2 className="text-xl font-semibold">Paste Any Question</h2>
          <span className="text-xs text-zinc-500 dark:text-zinc-500">
            Auto-Problem Builder — generates a full runnable problem
          </span>
        </div>
        <div className="space-y-3">
          <textarea
            value={rawQuestion}
            onChange={(e) => setRawQuestion(e.target.value)}
            rows={4}
            className="w-full rounded bg-zinc-100 dark:bg-zinc-950 p-3 text-sm text-zinc-900 dark:text-zinc-100 outline-none ring-1 ring-zinc-300 dark:ring-zinc-800 focus:ring-emerald-500 focus:outline-none"
            placeholder='Paste an interview question from any company (e.g. "Design a rate limiter...")'
          />
          <button
            onClick={() => synthesizeQuestion()}
            disabled={synthesizing || !rawQuestion.trim()}
            className="rounded bg-emerald-600 px-4 py-2 text-sm font-medium text-white dark:bg-emerald-700 disabled:opacity-50 hover:bg-emerald-700 dark:hover:bg-emerald-600 transition"
          >
            {synthesizing ? "Generating…" : "Build Problem"}
          </button>
          {synthError && (
            <div className="rounded border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-3 py-2 text-sm text-red-700 dark:text-red-300">
              {synthError}
            </div>
          )}
          {synthesized && (
            <div className="mt-4 rounded border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 p-4">
              <h3 className="mb-1 font-semibold">Generated Problem: {synthesized.title}</h3>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                {synthesized.statementSummary}
              </p>
              <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
                Entry: <code className="font-mono">{synthesized.entryFunction}</code> ·
                Difficulty: {synthesized.difficulty} ·
                Verification:{" "}
                {synthesized.verification.skippedServerVerify
                  ? "ready (runs in browser Pyodide)"
                  : synthesized.verification.allPassed
                    ? "passed"
                    : "failed"}
              </p>
              <Link
                href={`/solve/${synthesized.slug}`}
                className="mt-3 inline-block rounded bg-emerald-600 px-3 py-1 text-xs text-white dark:bg-emerald-700 hover:bg-emerald-700 dark:hover:bg-emerald-600"
              >
                Open in Socratic Coach
              </Link>
            </div>
          )}
          {message && (
            <div className="mt-3 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900/60 px-3 py-2 text-sm text-zinc-600 dark:text-zinc-300">
              {message}
            </div>
          )}
        </div>
      </section>

      {loading && (
        <div className="mt-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
          Loading company intel…
        </div>
      )}
    </main>
  );
}
