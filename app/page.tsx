import DashboardClient from "@/components/DashboardClient";
import {
  listProblems,
  listModules,
  listAttemptsForStats,
  listWeaknessTagCounts,
} from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [problemsRaw, modules, attemptsForStats, tagCounts] = await Promise.all([
    listProblems(),
    listModules(),
    listAttemptsForStats(),
    listWeaknessTagCounts(),
  ]);

  const problems = problemsRaw.map((p) => {
    // status is computed from attempts state, not directly from problem data
    // Use a safe fallback
    return {
      slug: p.slug,
      title: p.title,
      moduleSlug: p.moduleSlug,
      difficulty: p.difficulty,
      status: "New" as "Solved" | "Attempting" | "New",
      statementSummary: p.statementSummary,
    };
  });

  return (
    <DashboardClient
      problems={problems}
      modules={modules}
      attemptsForStats={attemptsForStats}
      tagCounts={tagCounts}
    />
  );
}