import "server-only";
import {
  listAttemptsForStats,
  listEventDays,
  listWeaknessTagCounts,
  listProblems,
  listModules,
  listRecallDue,
} from "./index";

export interface TopicStat {
  slug: string;
  title: string;
  tier: string;
  total: number;
  solved: number;
  attempting: number;
}

export interface DashboardStats {
  totalProblems: number;
  solvedCount: number;
  attemptingCount: number;
  streakDays: number;
  avgIndependence: number;
  dueRecallCount: number;
  weaknessTags: { tag: string; count: number }[];
  topics: TopicStat[];
}

const DONE_STATES = new Set(["DONE"]);
const ATTEMPT_STATES = new Set([
  "DECONSTRUCT",
  "THINK",
  "CODING",
  "REVIEW",
  "DEFEND",
  "POSTMORTEM",
]);

/** Distinct consecutive days ending today (or yesterday) = current streak. */
function computeStreak(days: string[]): number {
  if (days.length === 0) return 0;
  const set = new Set(days);
  const today = new Date();
  const fmt = (d: Date) => d.toISOString().slice(0, 10);

  // Streak anchor: today if active today, else yesterday (grace), else 0.
  let anchor = new Date(today);
  if (!set.has(fmt(anchor))) {
    anchor = new Date(today.getTime() - 86400000);
    if (!set.has(fmt(anchor))) return 0;
  }
  let streak = 0;
  for (;;) {
    const key = fmt(anchor);
    if (!set.has(key)) break;
    streak += 1;
    anchor = new Date(anchor.getTime() - 86400000);
  }
  return streak;
}

export async function getDashboardStats(): Promise<DashboardStats> {
  const [problems, modules, attempts, tagCounts, eventDays] = await Promise.all([
    listProblems(),
    listModules(),
    listAttemptsForStats(),
    listWeaknessTagCounts(),
    listEventDays(),
  ]);

  // Latest attempt per problem (by startedAt).
  const latest = new Map<
    string,
    { state: string; independenceScore: number; startedAt: string }
  >();
  for (const a of attempts) {
    const prev = latest.get(a.problemSlug);
    if (!prev || a.startedAt > prev.startedAt) {
      latest.set(a.problemSlug, {
        state: a.state,
        independenceScore: a.independenceScore,
        startedAt: a.startedAt,
      });
    }
  }

  let solvedCount = 0;
  let attemptingCount = 0;
  let indepSum = 0;
  let indepN = 0;
  for (const v of latest.values()) {
    if (DONE_STATES.has(v.state)) {
      solvedCount += 1;
      indepSum += v.independenceScore;
      indepN += 1;
    } else if (ATTEMPT_STATES.has(v.state)) {
      attemptingCount += 1;
    }
  }

  // Per-topic rollup.
  const byModule = new Map<string, { total: number; solved: number; attempting: number }>();
  for (const p of problems) {
    const m = byModule.get(p.moduleSlug) ?? { total: 0, solved: 0, attempting: 0 };
    m.total += 1;
    const st = latest.get(p.slug)?.state;
    if (st && DONE_STATES.has(st)) m.solved += 1;
    else if (st && ATTEMPT_STATES.has(st)) m.attempting += 1;
    byModule.set(p.moduleSlug, m);
  }
  const topics: TopicStat[] = modules.map((m) => ({
    slug: m.slug,
    title: m.title,
    tier: m.tier,
    total: byModule.get(m.slug)?.total ?? 0,
    solved: byModule.get(m.slug)?.solved ?? 0,
    attempting: byModule.get(m.slug)?.attempting ?? 0,
  }));

  // Due recall count is owned by the recall module (0 in local mode).
  const { listRecallDue } = await import("./index");
  const due = await listRecallDue(null);

  return {
    totalProblems: problems.length,
    solvedCount,
    attemptingCount,
    streakDays: computeStreak(eventDays),
    avgIndependence: indepN > 0 ? Math.round(indepSum / indepN) : 100,
    dueRecallCount: due.length,
    weaknessTags: tagCounts.slice(0, 4),
    topics,
  };
}
