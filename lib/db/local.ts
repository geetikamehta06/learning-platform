import "server-only";
import { promises as fs } from "fs";
import path from "path";
import type {
  Attempt,
  DrillRow,
  GateEventRow,
  WeaknessTagRow,
} from "./types";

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

async function readDb(): Promise<LocalDb> {
  try {
    const raw = await fs.readFile(DB_PATH, "utf8");
    return { ...EMPTY, ...(JSON.parse(raw) as Partial<LocalDb>) };
  } catch {
    return structuredClone(EMPTY);
  }
}

async function writeDb(db: LocalDb): Promise<void> {
  await fs.mkdir(path.dirname(DB_PATH), { recursive: true });
  await fs.writeFile(DB_PATH, JSON.stringify(db, null, 2), "utf8");
}

export const localStore = {
  async getAttempt(id: string): Promise<Attempt | null> {
    const db = await readDb();
    return db.attempts.find((a) => a.id === id) ?? null;
  },

  async saveAttempt(attempt: Attempt): Promise<void> {
    const db = await readDb();
    const idx = db.attempts.findIndex((a) => a.id === attempt.id);
    if (idx >= 0) db.attempts[idx] = attempt;
    else db.attempts.push(attempt);
    await writeDb(db);
  },

  async appendEvent(row: GateEventRow): Promise<void> {
    const db = await readDb();
    db.events.push(row);
    await writeDb(db);
  },

  async listEvents(attemptId: string): Promise<GateEventRow[]> {
    const db = await readDb();
    return db.events.filter((e) => e.attemptId === attemptId);
  },

  async addWeaknessTags(rows: WeaknessTagRow[]): Promise<void> {
    const db = await readDb();
    db.weaknessTags.push(...rows);
    await writeDb(db);
  },

  async addDrill(row: DrillRow): Promise<void> {
    const db = await readDb();
    db.drills.push(row);
    await writeDb(db);
  },

  async listDrills(userId: string | null): Promise<DrillRow[]> {
    const db = await readDb();
    return db.drills.filter((d) => d.userId === userId);
  },
};
