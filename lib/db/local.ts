import "server-only";
import { promises as fs } from "fs";
import path from "path";
import { cookies } from "next/headers";
import type {
  Attempt,
  DrillRow,
  GateEventRow,
  WeaknessTagRow,
} from "./types";

const ATTEMPT_COOKIE = "sc_attempt";
const SOLVED_COOKIE = "sc_solved";

function compactAttempt(attempt: Attempt): Attempt {
  return {
    ...attempt,
    draftCode: attempt.draftCode ? attempt.draftCode.slice(0, 1800) : null,
    gateTrace: attempt.gateTrace.slice(-6).map((s) => s.slice(0, 160)),
  };
}

async function readAttemptCookie(id: string): Promise<Attempt | null> {
  try {
    const store = await cookies();
    const raw = store.get(ATTEMPT_COOKIE)?.value;
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Attempt;
    return parsed?.id === id ? parsed : null;
  } catch {
    return null;
  }
}

async function writeAttemptCookie(attempt: Attempt): Promise<void> {
  try {
    const store = await cookies();
    const payload = JSON.stringify(compactAttempt(attempt));
    if (payload.length <= 3800) {
      store.set(ATTEMPT_COOKIE, payload, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 7,
      });
    }
    if (attempt.state === "DONE") {
      const prevRaw = store.get(SOLVED_COOKIE)?.value;
      const prev = prevRaw ? (JSON.parse(prevRaw) as string[]) : [];
      const next = [...new Set([...prev, attempt.problemSlug])].slice(-50);
      store.set(SOLVED_COOKIE, JSON.stringify(next), {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      });
    }
  } catch {
    // No-op outside Next.js request context (e.g. unit tests, static render)
  }
}

async function readSolvedCookie(): Promise<string[]> {
  try {
    const store = await cookies();
    const raw = store.get(SOLVED_COOKIE)?.value;
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

interface LocalDb {
  attempts: Attempt[];
  events: GateEventRow[];
  weaknessTags: WeaknessTagRow[];
  drills: DrillRow[];
}

const DB_PATH = path.join(process.cwd(), ".data", "local-db.json");

const EMPTY: LocalDb = {
  attempts: [],
  events: [],
  weaknessTags: [],
  drills: [],
};

/**
 * Memory-first store with best-effort file persistence.
 *
 * On serverless hosts (Vercel) the filesystem is read-only (EROFS) — writes
 * are then skipped instead of throwing, and all reads/writes are served from
 * the in-process copy so the API keeps working. On a writable disk (local dev)
 * the file stays the durable store across restarts.
 */
let memory: LocalDb | null = null;
let hydrated = false;
let writable = true;

async function load(): Promise<LocalDb> {
  if (hydrated && memory) return memory;
  try {
    const raw = await fs.readFile(DB_PATH, "utf8");
    memory = { ...EMPTY, ...(JSON.parse(raw) as Partial<LocalDb>) };
  } catch {
    memory = structuredClone(EMPTY);
  }
  hydrated = true;
  return memory;
}

async function persist(db: LocalDb): Promise<void> {
  memory = db;
  if (!writable) return;
  try {
    await fs.mkdir(path.dirname(DB_PATH), { recursive: true });
    await fs.writeFile(DB_PATH, JSON.stringify(db, null, 2), "utf8");
  } catch {
    // Read-only filesystem (e.g. Vercel lambda) — stay in-memory from here on.
    writable = false;
  }
}

export const localStore = {
  async getAttempt(id: string): Promise<Attempt | null> {
    const db = await load();
    const local = db.attempts.find((a) => a.id === id);
    if (local) return local;
    const fromCookie = await readAttemptCookie(id);
    if (fromCookie) {
      memory = { ...db, attempts: [...db.attempts, fromCookie] };
      return fromCookie;
    }
    return null;
  },

  async saveAttempt(attempt: Attempt): Promise<void> {
    const db = await load();
    const idx = db.attempts.findIndex((a) => a.id === attempt.id);
    const next = { ...db, attempts: [...db.attempts] };
    if (idx >= 0) next.attempts[idx] = attempt;
    else next.attempts.push(attempt);
    await persist(next);
    await writeAttemptCookie(attempt);
  },

  async appendEvent(row: GateEventRow): Promise<void> {
    const db = await load();
    await persist({ ...db, events: [...db.events, row] });
  },

  async listEvents(attemptId: string): Promise<GateEventRow[]> {
    const db = await load();
    return db.events.filter((e) => e.attemptId === attemptId);
  },

  async addWeaknessTags(rows: WeaknessTagRow[]): Promise<void> {
    if (rows.length === 0) return;
    const db = await load();
    await persist({ ...db, weaknessTags: [...db.weaknessTags, ...rows] });
  },

  async addDrill(row: DrillRow): Promise<void> {
    const db = await load();
    await persist({ ...db, drills: [...db.drills, row] });
  },

  async listDrills(userId: string | null): Promise<DrillRow[]> {
    const db = await load();
    return db.drills.filter((d) => d.userId === userId);
  },

  // ── M4: stats aggregates (local mode) ──────────────────────────────────────

  async listAttemptsForStats(): Promise<
    Pick<
      Attempt,
      "id" | "problemSlug" | "state" | "independenceScore" | "startedAt" | "completedAt"
    >[]
  > {
    const db = await load();
    const rows = db.attempts.map(
      ({ id, problemSlug, state, independenceScore, startedAt, completedAt }) => ({
        id,
        problemSlug,
        state,
        independenceScore,
        startedAt,
        completedAt,
      }),
    );
    const existingSlugs = new Set(rows.map((r) => r.problemSlug));
    const solved = await readSolvedCookie();
    const now = new Date().toISOString();
    for (const slug of solved) {
      if (!existingSlugs.has(slug)) {
        rows.push({
          id: `cookie-${slug}`,
          problemSlug: slug,
          state: "DONE",
          independenceScore: 100,
          startedAt: now,
          completedAt: now,
        });
      }
    }
    return rows;
  },

  async listWeaknessTagCounts(): Promise<{ tag: string; count: number }[]> {
    const db = await load();
    const counts = new Map<string, number>();
    for (const row of db.weaknessTags) {
      counts.set(row.tag, (counts.get(row.tag) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count);
  },

  async listEventDays(): Promise<string[]> {
    const db = await load();
    const days = new Set<string>();
    for (const e of db.events) {
      days.add(e.at.slice(0, 10));
    }
    return [...days].sort();
  },
};
