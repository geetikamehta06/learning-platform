"use client";

import { useEffect, useState } from "react";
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

export default function DashboardPage() {
  const [stats, setStats] = useState({
    totalProblems: 0,
    solvedCount: 0,
    attemptingCount: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchStats() {
      try {
        const res = await fetch("/api/stats");
        if (!res.ok) throw new Error("Failed to load stats");
        const data = await res.json();
        setStats(data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    fetchStats();
  }, []);

  if (loading) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-16">
        <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading dashboard…</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-6 py-16">
      <header className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
        <p className="mt-2 text-lg text-zinc-600 dark:text-zinc-400">
          Your progress overview
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Total Problems */}
        <div className="rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/40 p-6">
          <div className="flex items-baseline justify-between">
            <div>
              <p className="text-3xl font-bold text-emerald-600 dark:text-emerald-400">
                {stats.totalProblems}
              </p>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">Total Problems</p>
            </div>
          </div>
        </div>

        {/* Solved */}
        <div className="rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/40 p-6">
          <div className="flex items-baseline justify-between">
            <div>
              <p className="text-3xl font-bold text-emerald-700 dark:text-emerald-300">
                {stats.solvedCount}
              </p>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">Solved</p>
            </div>
          </div>
        </div>

        {/* Attempting */}
        <div className="rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/40 p-6">
          <div className="flex items-baseline justify-between">
            <div>
              <p className="text-3xl font-bold text-amber-600 dark:text-amber-400">
                {stats.attemptingCount}
              </p>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">Attempting</p>
            </div>
          </div>
        </div>
      </div>

      {/* Company Readiness */}
      <section className="mt-8 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/40 p-6">
        <h2 className="mb-4 text-xl font-semibold">Target Company Readiness</h2>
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

      {/* Quick links */}
      <section className="mt-8">
        <h2 className="mb-4 text-xl font-semibold">Quick Links</h2>
        <div className="flex gap-4">
          <Link
            href="/"
            className="rounded bg-zinc-200 dark:bg-zinc-800 px-4 py-2 text-sm text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition"
          >
            Home
          </Link>
          <Link
            href="/companies"
            className="rounded bg-zinc-200 dark:bg-zinc-800 px-4 py-2 text-sm text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition"
          >
            Companies
          </Link>
          <Link
            href="/recall"
            className="rounded bg-zinc-200 dark:bg-zinc-800 px-4 py-2 text-sm text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition"
          >
            Recall
          </Link>
          <Link
            href="/concepts"
            className="rounded bg-zinc-200 dark:bg-zinc-800 px-4 py-2 text-sm text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition"
          >
            Concepts
          </Link>
        </div>
      </section>
    </main>
  );
}