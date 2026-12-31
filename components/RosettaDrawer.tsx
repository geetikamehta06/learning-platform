"use client";

import { useState } from "react";

interface RosettaDrawerProps {
  /** Idioms surfaced by the Gate 4 AI review. */
  reviewIdioms?: { issue: string; suggestion: string; javaEquivalent: string }[];
}

const BASE_EQUIVALENCES = [
  { java: "HashMap<K, V>", py: "dict" },
  { java: "ArrayList<T>", py: "list" },
  { java: "LinkedList / ArrayDeque (queue)", py: "collections.deque" },
  { java: "PriorityQueue<T>", py: "heapq (heapq.heapify / heappush)" },
  { java: "StringBuilder", py: "''.join(parts)" },
  { java: "for (int i = 0; i < n; i++)", py: "for i in range(n) / enumerate(xs)" },
  { java: "stream().map().filter()", py: "list comprehension" },
  { java: "Set<T>", py: "set" },
  { java: "TreeMap", py: "sortedcontainers / bisect on sorted keys" },
];

export default function RosettaDrawer({ reviewIdioms = [] }: RosettaDrawerProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className="border-t border-zinc-200 dark:border-zinc-800">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between px-4 py-2 text-left text-sm text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900/60"
      >
        <span>
          ☰ Java → Python Rosetta
          {reviewIdioms.length > 0 && (
            <span className="ml-2 rounded bg-emerald-100 dark:bg-emerald-900/60 px-1.5 py-0.5 text-xs text-emerald-700 dark:text-emerald-300">
              {reviewIdioms.length} from your review
            </span>
          )}
        </span>
        <span className="text-xs">{open ? "hide" : "show"}</span>
      </button>
      {open && (
        <div className="grid gap-4 px-4 pb-4 pt-2 sm:grid-cols-2">
          {reviewIdioms.length > 0 && (
            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                From your passing code
              </h4>
              <ul className="space-y-2">
                {reviewIdioms.map((i) => (
                  <li key={i.issue} className="rounded bg-zinc-100 dark:bg-zinc-900 p-2 text-sm">
                    <p className="text-zinc-700 dark:text-zinc-300">{i.issue}</p>
                    <p className="mt-1 text-zinc-500">{i.suggestion}</p>
                    <p className="mt-1 font-mono text-xs text-amber-600 dark:text-amber-400">
                      Java: {i.javaEquivalent}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div>
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Reference equivalences
            </h4>
            <table className="w-full text-sm">
              <tbody>
                {BASE_EQUIVALENCES.map((e) => (
                  <tr key={e.java} className="border-b border-zinc-200/70 dark:border-zinc-800/60">
                    <td className="py-1 pr-3 font-mono text-xs text-zinc-500">
                      {e.java}
                    </td>
                    <td className="py-1 font-mono text-xs text-sky-600 dark:text-sky-400">{e.py}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
