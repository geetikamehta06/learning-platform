import Link from "next/link";
import { listModules, listProblems } from "@/lib/db";

export const dynamic = "force-dynamic";

const GATES = [
  { n: "1", name: "Deconstruct", desc: "State constraints, I/O, edge cases before coding" },
  { n: "2", name: "Think", desc: "Brute force → optimal intuition, editor stays locked" },
  { n: "3", name: "Hint ladder", desc: "L1–L4 progressive hints, solving at L0 scores higher" },
  { n: "4", name: "Code & review", desc: "Sandboxed Python + Java→Python Rosetta feedback" },
  { n: "4.5", name: "Defend", desc: "Complexity, edge cases, trade-offs — pass to continue" },
  { n: "5", name: "Post-mortem", desc: "Failure tags → spaced-repetition micro-drills" },
];

export default async function HomePage() {
  const [problems, modules] = await Promise.all([listProblems(), listModules()]);

  return (
    <main className="mx-auto max-w-5xl px-6 py-16">
      <header className="mb-14">
        <p className="mb-2 text-sm uppercase tracking-widest text-zinc-500">
          Anti-spoiler · gate-driven · stateful
        </p>
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
          Socratic Coding Coach
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-zinc-400">
          An illusion of competence dies here. You deconstruct, you think, you
          defend — the editor stays locked until your reasoning is logged. AI
          asks one question at a time and never hands you the solution.
        </p>
      </header>

      <section className="mb-14">
        <h2 className="mb-4 text-xl font-semibold">The five gates</h2>
        <ol className="grid gap-3 sm:grid-cols-2">
          {GATES.map((g) => (
            <li
              key={g.n}
              className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-4"
            >
              <span className="mr-2 font-mono text-sm text-emerald-400">
                Gate {g.n}
              </span>
              <span className="font-medium">{g.name}</span>
              <p className="mt-1 text-sm text-zinc-400">{g.desc}</p>
            </li>
          ))}
        </ol>
      </section>

      <section>
        <div className="mb-4 flex items-baseline justify-between">
          <h2 className="text-xl font-semibold">Problems</h2>
          <span className="text-sm text-zinc-500">
            {modules.length} modules · seed curriculum (Striver A2Z ladder)
          </span>
        </div>
        <ul className="divide-y divide-zinc-800 rounded-lg border border-zinc-800">
          {problems.map((p) => (
            <li key={p.slug}>
              <Link
                href={`/solve/${p.slug}`}
                className="flex items-center justify-between px-4 py-3 transition hover:bg-zinc-900/60"
              >
                <div>
                  <span className="font-medium">{p.title}</span>
                  <span className="ml-3 text-xs uppercase tracking-wide text-zinc-500">
                    {p.moduleSlug}
                  </span>
                </div>
                <span className="text-sm text-zinc-500">{p.difficulty}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
