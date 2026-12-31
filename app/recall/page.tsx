"use client";

import { useEffect, useState, useCallback } from "react";

type RecallCard = {
  id: string;
  problemSlug: string;
  trafficLight: "red" | "yellow" | "green";
  fsrsState: Record<string, unknown>;
  dueAt: string;
  lastReviewedAt: string | null;
};

type Problem = {
  slug: string;
  title: string;
  moduleSlug: string;
  difficulty: string;
  statementSummary: string;
};

export default function RecallPage() {
  const [cards, setCards] = useState<RecallCard[]>([]);
  const [problems, setProblems] = useState<Record<string, Problem>>({});
  const [loading, setLoading] = useState(true);
  const [reviewing, setReviewing] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const fetchCards = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/recall");
      if (!res.ok) throw new Error("Failed to load recall cards");
      const data = (await res.json()) as { cards: RecallCard[] };
      setCards(data.cards ?? []);

      // Fetch problem details for each card
      for (const card of data.cards ?? []) {
        if (problems[card.problemSlug]) continue;
        try {
          const pres = await fetch(`/api/problems/${card.problemSlug}`);
          if (pres.ok) {
            const pdata = (await pres.json()) as { problem: Problem };
            setProblems((prev) => ({ ...prev, [card.problemSlug]: pdata.problem }));
          }
        } catch {
          // ignore individual problem fetch failures
        }
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to load recall cards");
    } finally {
      setLoading(false);
    }
  }, [problems]);

  useEffect(() => {
    fetchCards();
  }, [fetchCards]);

  const reviewCard = async (cardId: string, rating: "Again" | "Hard" | "Good" | "Easy") => {
    setReviewing(cardId);
    try {
      const res = await fetch("/api/recall/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: cardId, rating }),
      });
      if (!res.ok) throw new Error("Review save failed");
      setMessage(`Review saved: ${rating}`);
      setReviewing(null);
      // Remove the card from the local list and refetch
      setCards((prev) => prev.filter((c) => c.id !== cardId));
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Review failed");
      setReviewing(null);
    }
  };

  if (loading) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-16">
        <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading recall cards…</p>
      </main>
    );
  }

  if (message && cards.length === 0 && !reviewing) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-16">
        <div className="rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/40 p-6">
          <h2 className="text-xl font-semibold mb-2">30-Second Recall Drills</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {message}
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <div className="flex items-baseline justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">30-Second Recall Drills</h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Name the pattern, key invariant, and Time/Space complexity for each
            due problem. Rate your recall to reschedule the card.
          </p>
        </div>
      </div>

      {cards.length === 0 ? (
        <div className="rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/40 p-8 text-center">
          <h2 className="text-lg font-semibold text-zinc-700 dark:text-zinc-300">
            No recall cards due today
          </h2>
          <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
            Come back tomorrow or solve more problems to generate drills.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {cards.map((card) => {
            const p = problems[card.problemSlug];
            const lightColor: Record<string, string> = {
              red: "bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300",
              yellow: "bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300",
              green: "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300",
            };
            return (
              <div
                key={card.id}
                className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4"
              >
                <div className="mb-3 flex items-baseline justify-between gap-2">
                  <div>
                    <h3 className="font-semibold">{p?.title ?? card.problemSlug}</h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {p?.moduleSlug} · {p?.difficulty}
                    </p>
                  </div>
                  <span
                    className={`rounded px-2 py-0.5 text-xs font-medium ${lightColor[card.trafficLight]}`}
                  >
                    {card.trafficLight}
                  </span>
                </div>
                {p && (
                  <p className="mb-4 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300 italic">
                    {p.statementSummary}
                  </p>
                )}
                <p className="mb-3 text-xs uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                  30-second recall: name the pattern, key invariant, and
                  Time/Space complexity.
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={() => reviewCard(card.id, "Again")}
                    disabled={reviewing === card.id}
                    className="flex-1 rounded border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-3 py-1.5 text-sm text-red-700 dark:text-red-300 disabled:opacity-50 hover:bg-red-100 dark:hover:bg-red-900/30 transition"
                  >
                    {reviewing === card.id ? "Saving…" : "Again (red)"}
                  </button>
                  <button
                    onClick={() => reviewCard(card.id, "Hard")}
                    disabled={reviewing === card.id}
                    className="flex-1 rounded border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/50 px-3 py-1.5 text-sm text-amber-700 dark:text-amber-300 disabled:opacity-50 hover:bg-amber-100 dark:hover:bg-amber-900/30 transition"
                  >
                    {reviewing === card.id ? "Saving…" : "Hard (yellow)"}
                  </button>
                  <button
                    onClick={() => reviewCard(card.id, "Good")}
                    disabled={reviewing === card.id}
                    className="flex-1 rounded bg-emerald-600 px-3 py-1.5 text-sm text-white dark:bg-emerald-700 disabled:opacity-50 hover:bg-emerald-700 transition"
                  >
                    {reviewing === card.id ? "Saving…" : "Good (green)"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {message && (
        <div className="mt-4 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900/60 px-3 py-2 text-sm text-zinc-600 dark:text-zinc-300">
          {message}
        </div>
      )}
    </main>
  );
}
