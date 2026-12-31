import { saveRecallReview } from "@/lib/db";
import { jsonError } from "@/lib/db/attempts";
import { fsrs, Rating } from "ts-fsrs";

export const runtime = "nodejs";

type ReviewBody = {
  id?: string;
  rating?: "Again" | "Hard" | "Good" | "Easy";
  fsrsState?: Record<string, unknown>;
};

/** Save a recall review and compute the next FSRS due date. */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ReviewBody;
    if (!body.id || !body.rating) {
      return Response.json({ error: "id and rating required" }, { status: 400 });
    }

    const ratingMap: Record<string, Rating> = {
      Again: Rating.Again,
      Hard: Rating.Hard,
      Good: Rating.Good,
      Easy: Rating.Easy,
    };
    const rating = ratingMap[body.rating];
    if (rating === undefined) {
      return Response.json({ error: "Invalid rating" }, { status: 400 });
    }

    const now = new Date();
    const scheduler = fsrs();
    const priorState = body.fsrsState
      ? {
          due: new Date(body.fsrsState.due as string || now),
          stability: Number(body.fsrsState.stability) || 0,
          difficulty: Number(body.fsrsState.difficulty) || 0,
          scheduled_days: Number(body.fsrsState.scheduled_days) || 0,
          reps: Number(body.fsrsState.reps) || 0,
          lapses: Number(body.fsrsState.lapses) || 0,
          state: Number(body.fsrsState.state) || 0,
          learning_steps: 0,
        }
      : {
          due: now,
          stability: 0,
          difficulty: 0,
          scheduled_days: 0,
          reps: 0,
          lapses: 0,
          state: 0,
          learning_steps: 0,
        };

    const recordLog = scheduler.repeat(priorState as never, now) as unknown as { card: { due: Date; stability: number; difficulty: number; scheduled_days: number; reps: number; lapses: number; state: number } }[];
    const next = recordLog[rating as unknown as number];
    const dueAt = next.card.due.toISOString();

    await saveRecallReview(body.id, {
      fsrsState: {
        due: next.card.due.toISOString(),
        stability: next.card.stability,
        difficulty: next.card.difficulty,
        scheduled_days: next.card.scheduled_days,
        reps: next.card.reps,
        lapses: next.card.lapses,
        state: next.card.state,
      },
      dueAt,
      lastReviewedAt: now.toISOString(),
    });

    return Response.json({ ok: true, dueAt, nextState: next.card });
  } catch (err) {
    return jsonError(err);
  }
}
