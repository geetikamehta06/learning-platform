# PLAN — Stateful Socratic Coding Coach

> Created: 2026-12-22 · Status: APPROVED (v1.2 ready-to-build) · Location: `C:\Users\geeti\OneDrive\Desktop\Learning Platform`

## 0. Context & Key Decisions

| Decision | Resolution |
|---|---|
| What | Stateful Socratic Coding Coach — anti-spoiler, gate-driven coding practice (not a chatbot) |
| Backend | **Monolith Next.js 15 (App Router) + API routes** (FastAPI deferred; can split in M2/M3) |
| LLM access | **Kilo AI Gateway** — single OpenAI-compatible endpoint `https://ai-gateway.kilo.ai/api/v1` via `createOpenAI` (Vercel AI SDK) |
| Gemini | **Free tier via Kilo BYOK (`google` key = free Google AI Studio trial key)** → $0 billed by Kilo; Google free-tier rate limits apply; fallback `kilo-auto/free` |
| Direct providers | `@ai-sdk/anthropic` / `@ai-sdk/google` kept as optional fallback if gateway down |
| Scope | **Full M1–M3 roadmap; implement M1 first** |
| Node | Upgrade to **24 LTS** at scaffold (unlocks `ts-fsrs@6` + AI SDK v7 support) |
| Editor | **CodeMirror 6** (~100KB) over Monaco (~5MB) |
| DB/Auth | Supabase (Postgres + pgvector + Auth) |
| Python exec | **Pyodide** in-browser (module Web Worker, explicit `indexURL`, 3–5s timeout w/ `worker.terminate()` + respawn, Python `ast` idiom checks in-worker) |
| FSRS | `ts-fsrs` (v6 on Node 24) |
| Evals | Promptfoo (redteam `prompt-extraction` + **fix-the-code leak test** → 0% leak at L1–L2) |
| Curriculum | **Striver's A2Z DSA Sheet** (full Basic → Core → Pro ladder + optional 5-min Placement Test-Out) — M1 seed: Basic (86) + ~50 high-frequency Core/Pro bridge problems |
| Weakness graph | Generic node/edge schema in M1; A2Z module list **imported dynamically later** (re-runnable seed script / curriculum config table) |

**Verified environment:** Node 22.13.1 (upgrade to 24 planned) · npm 10.9.2 · git 2.49.0
**Verified Kilo catalog (2026-12-22):** 481 models incl. `google/gemini-3.5-flash`, `google/gemini-2.5-pro`, `anthropic/claude-*`, free models (`:free`, `kilo-auto/free`)

---

## 1. Problem Statement

Experienced developers transitioning languages (Java → Python) and preparing for product-company coding interviews face an illusion of competence: they look up solutions or ask AI too early, track problems solved rather than where their reasoning broke down, and receive generic feedback that ignores both their existing algorithmic mental model and real, up-to-date interview patterns. Existing tools either give zero adaptive coaching (LeetCode/NeetCode) or spoil the thinking loop (generic AI chatbots).

## 2. Proposed Solution

A **Stateful Socratic Coding Coach** driven by a **Cognitive Weakness Graph** and a **hard-enforced anti-spoiler state machine**. Every problem moves through locked gates:

1. **Deconstruct** — User states constraints, I/O, edge cases. AI grades against a rubric before unlocking coding.
2. **Think Before Coding** — User explains brute-force → optimal intuition. Code editor unlocks only after reasoning is logged.
3. **Progressive Hint Ladder (L1 → L4)** — Separate AI context per hint level (observation → pattern/DS → state transition → minimal snippet). Solving with L0 scores differently from L3.
4. **Sandboxed Python + Java-to-Python Bridge** — Run Python live, then review combining static checks + AI feedback translating Java habits into Pythonic idioms. **Then Gate 4.5: Defend-your-solution** — 2–3 rubric-scored follow-ups (complexity / edge cases / trade-offs) before post-mortem unlocks.
5. **Post-Mortem & Micro-Drills** — Log exact failure tags into a spaced-repetition queue and auto-generate 5-minute targeted drills.

---

## 3. AI Integration Matrix (learning enhancement) — Practice Loop

### M1 (ship now)

| # | Row | Gate | Behavior |
|---|---|---|---|
| 1 | **Result-aware Socratic debugging** | Gate 4 | Pyodide result + user code → LLM asks *one* diagnostic question; never patches code |
| 2 | **Stuck detection → hint offer** | Gates 1–3 (stall) / Gate 4 (tests) | 10 min no progress (Gates 1–3) OR same test fails 3× (Gate 4) → UI *offers* next hint level; user must click through gate |
| 3 | **Post-pass code review** | Gate 4 | After tests pass: complexity + readability + Pythonic idioms report (in-worker `ast` + Java→Python Rosetta feedback) |
| 4 | **Defend-your-solution** | Gate 4.5 | 2–3 rubric-scored follow-ups (complexity / edge cases / trade-offs) before post-mortem unlocks |
| 5 | **Critical-Line Speedrun & Rosetta Bridge** | Gate 3 (alt) | Fill 1–2 key Pythonic lines (`heapq`, `deque`, `Counter`, `//`) with hoverable Java equivalents (`PriorityQueue`, `HashMap`) |
| 6 | **Pre-Code Hand-Trace / Pattern Cue** | Gate 1–2 | Quick 30s visual trace or 2-step constraint cue before unlocking code editor |

### M2
- **5-minute Placement Check / Test-Out** (beginners start at Basic #1; experienced devs skip mastered basics straight to Python Idiom Speedruns + Core/Pro)
- **Toggleable Guided Steps → Solo Mode** (1–2 line step-checked scaffolding for new topics, then rewrite solo)
- **Submission Mistake-Memory ("Growth Tips")** (2-bullet pre-problem reminder from past failure tags) + **Unfinished/Attempting Rescuer** (prioritize LeetCode `Attempting` problems)
- **Step-by-step Pyodide Variable Tracer** (`sys.settrace` step forward/back + call stack on small inputs, zero LLM cost)
- Readiness score → weakness-graph-driven next-problem recommendation
- Pattern tags + similar-problem suggestions
- Timed mock mode (all hints locked, gate 4 review deferred to end)
- FSRS re-attempts of failed problems (not just micro-drills) + LeetCode profile sync (API/CSV + screenshot fallback)

### M3
- **Multi-file "Catch the AI's Bug" Ticket Mode** (spot subtle edge-case bugs in AI-generated patches + write verifying tests)
- Voice think-aloud mode
- Auto-generated session study notes feeding the review sheet + Grounded Company Intel RAG (`verified | candidate_reported` with `source_url` + `reported_date`)

### Prompt & UX rules (all gates)
- **One focused question per turn** — baked into every gate prompt.
- **Never emit corrected/complete solutions** at any gate (anti-spoiler USP; deliberately excludes features like LeetCode's Ask Leet auto-fix).
- **Escape hatch:** After 2 failed Socratic/rubric rounds, allow **"Unlock with Penalty"** (recorded in Independence Score) so an overly strict grader never blocks practice.
- **Auto-save & resume:** Persist gate state + CodeMirror draft continuously so closing a tab never loses progress.

### Evals
- promptfoo redteam `prompt-extraction` → 0% leak at L1–L2
- **New: fix-the-code leak test** — assert the model never emits corrected solutions at any gate, including the debugging and review rows.

---

## 4. Curriculum Source (Striver's A2Z DSA Sheet)

**Source:** [Striver's A2Z DSA Sheet](https://takeuforward.org/prep-hub/strivers-a2z-dsa-sheet) — 495 problems, 19 modules, 3 tiers.

| Tier | Count | Modules (problem counts) |
|---|---|---|
| **Basic** | 86 | Beginner & Sorting fundamentals (86 unique across Striver's intro modules) |
| **Core** | 288 | Arrays 32 · Hashing 6 · Binary Search 32 · Strings 7 · Recursion 22 · Linked List 49 · Bit Manip 14 · Greedy 14 · Sliding Window 13 · Stack/Queue 31 · Trees 32 · BST 15 · Heaps 20 |
| **Pro** | 111 | Graphs 46 · DP 53 · Tries 7 · Advanced Strings 9 · Maths 3 |

**Progression model (Basics → Advanced for every learner):**
- Full **Basic → Core → Pro** path stays available so beginners can learn coding & DSA from scratch.
- **Optional Placement Test-Out (M2):** Experienced developers (e.g., Java → Python) can test out of mastered Basic modules and jump straight to Python Idiom Speedruns + Core/Pro while keeping Basic open anytime.

**Why it fits:**
- Its learning flow — *understand → brute force → optimize → prove → complexity → implement* — maps exactly onto Gates 1–2.
- 19 modules map 1:1 onto weakness-graph nodes; each problem's pattern becomes a graph edge.
- ~6-month pace → good FSRS spacing backbone for drill scheduling.

**M1 seed scope (decision c):**
- Full **Basic tier (86)** + **~50 high-frequency Core + foundational Pro (Graphs/DP) problems**, curated by cross-referencing common interview lists.
- Verify actual Basic tier count at seed time (sheet shows 86 but Beginner 83 + Sorting 7 = 90).
- Target distribution (~50): Arrays 8 · Binary Search 6 · Recursion 5 · Linked List 6 · Stack/Queue 5 · Trees 6 · Heaps 5 · Graphs (Pro) 5 · DP (Pro) 4 (final list fixed at implementation).
- Remaining Core + all Pro → M2.

**Rules:**
- Reference by problem ID + link only; own wording for problem statements (do not copy text).
- Weakness-graph schema stays **generic in M1** (stable slugs like `arrays`, `graphs`); A2Z module list imported dynamically later via re-runnable seed script / curriculum config table — no hardcoded module enum in code.
- Module structure doubles as **pattern tags** for M2 similar-problem recommendation.

---

## 5. LLM Access Matrix (corrected)

```
Primary:  google/gemini-* via Kilo BYOK (`google` key = free Google AI Studio trial key)
          → $0 billed by Kilo; Google free-tier rate limits apply
Fallback: kilo-auto/free  (⚠️ no private user data — upstream may log prompts)
Last:     :free models (200 req/hr/IP anonymous) · direct @ai-sdk/google / @ai-sdk/anthropic if gateway down
```

| Path | How | Cost |
|---|---|---|
| **BYOK `google` key (recommended)** | Paste free Google AI Studio key at kilo.ai/byok → gateway routes `google/gemini-*` through it. Kilo charges $0 (markup-free) | $0 |
| **Free models `:free`** | No key needed — e.g. `minimax/minimax-m2.1:free`, `z-ai/glm-5:free`. 200 req/hr/IP anon, higher signed in | $0 |
| **`kilo-auto/free`** | Dynamic routing to curated free set | $0 — ⚠️ upstream may log; no private user data |

Gemini is **not paid** via Kilo with the free AI Studio key — only paid would be Kilo default-route billing (no key) or Google billing past free-tier limits.

**Gateway details (verified):**
- Base URL: `https://ai-gateway.kilo.ai/api/v1` (OpenAI-compatible `/chat/completions`, SSE streaming)
- BYOK: AES-256 encrypted at rest, usage tracked at $0 on Kilo, billed directly by provider
- Gemini-native `generateContent` / `streamGenerateContent` routes also available under `v1beta` compat base URL

---

## 6. Architecture, FSM & Data Model (Build Spec)

### Project Structure (Next.js 15 App Router, ESM `"type": "module"`)
```
├── app/
│   ├── (marketing)/                 # landing, problem list, curriculum roadmap, dashboard
│   ├── solve/[slug]/                # workspace: gates UI + CodeMirror 6 + Pyodide worker + Rosetta drawer
│   └── api/
│       ├── gates/rubric             # POST → Rubric Evaluator (Output.object)
│       ├── gates/think              # POST → Think grader → unlock editor
│       ├── gates/trace              # POST → Pre-Code Hand-Trace / Pattern Cue grader (row 6)
│       ├── gates/speedrun           # POST → Critical-Line Speedrun checker (row 5)
│       ├── hints/[level]            # POST → Hint Agent (level-isolated context builder)
│       ├── review                   # POST → Pyodide AST findings + Idiom Reviewer
│       ├── defend                   # POST → Gate 4.5 Defend-your-solution scorer
│       ├── postmortem               # POST → Diagnostician → typed tags
│       └── drills/generate          # POST → Micro-Drill Generator
├── lib/
│   ├── fsm/                         # pure TS transition table, gate limits — NO AI
│   ├── ai/
│   │   ├── client.ts                # Kilo: createOpenAI({ baseURL: "https://ai-gateway.kilo.ai/api/v1" })
│   │   ├── agents/                  # one file per agent: instructions + Zod schema + model tier
│   │   └── context/                 # buildHintContext(level) — isolation enforced here
│   └── exec/
│       ├── pyodide-worker.ts        # module Web Worker, explicit indexURL, 3–5s timeout w/ terminate()
│       └── ast-check.py             # Python AST rules (range(len), list.pop(0), mutable defaults)
└── supabase/migrations/             # schema + RLS + pgvector
```

### Deterministic FSM & AI SDK v7 Conventions
- **States:** `IDLE → DECONSTRUCT → THINK → CODING → REVIEW → DEFEND → POSTMORTEM` with typed events (`RUBRIC_PASS`, `GATE_OVERRIDE_PENALTY`, `HINT_REQUESTED`, `TESTS_PASS`, `DEFEND_PASS`). Hint budget `L0–L4` and `socratic_round` (max 2) enforced server-side.
- **AI SDK v7:** Use `generateText` + `Output.object({ schema })` with `instructions` (not deprecated `system` or `generateObject`). Gemini schemas use flat enums only (no `z.union` / `z.record`).
- **Model IDs (Kilo):** `google/gemini-3.5-flash` (or `google/gemini-3.5-flash-lite`) for Rubric / Think / Diagnostician; `google/gemini-2.5-pro` or `anthropic/claude-sonnet-*` for Hint / Review / Defend.

### Supabase / Postgres Schema
- `profiles` (user settings, preferred source language e.g. `java`, placement tier)
- `curriculum_modules` (dynamic slug, tier `basic|core|pro`, display_order)
- `problems` (slug, title, module_slug, difficulty, statement_summary, public_tests jsonb, submit_tests jsonb, speedrun_skeleton)
- `problem_solutions` (**server-only, RLS deny-all to client** — reference solutions & L3–L4 hints; never exposed to browser or L1–L2 contexts)
- `attempts` (user_id, problem_id, state, mode `standard|speedrun|guided|mock`, socratic_round, hint_level_max, override_used, time_to_pattern, first_pass_correct, independence_score, draft_code, started_at, completed_at)
- `gate_events` (attempt_id, gate, payload jsonb, rubric jsonb) — powers Thought-Replay Timeline
- `weakness_tags` (attempt_id, tag enum `PATTERN_BLINDNESS|DS_SELECTION|EDGE_CASE_MISS|PYTHON_IDIOM_GAP|COMPLEXITY_ERROR`, evidence jsonb)
- `drill_queue` & `micro_drills` (user_id, tag, drill_payload jsonb, due_at, fsrs_state jsonb, completed_at)
- `resources` & `roadmaps` (one-resource-per-phase + 4-week plan)
- `company_mentions` & `mock_interviews` (M3: `verified|candidate_reported`, `source_url`, `reported_date`, voice transcript + rubric score)

---

## 7. Milestones

### M1 (implement first)
- Next.js 15 scaffold on Node 24 (`"type": "module"`) · Supabase (auth + Postgres + RLS + pgvector) · CodeMirror 6 editor · Pyodide worker (timeout + in-worker Python `ast` checks)
- 5-gate anti-spoiler state machine incl. Gate 4.5 defend sub-gate (server-enforced + 2-round override escape hatch + draft auto-save)
- AI matrix M1 rows 1–6 (debugging, stuck-detection, post-pass review, defend-your-solution, Critical-Line Speedrun, pre-code hand-trace)
- Curriculum seed: Basic 86 + ~50 high-frequency Core/Pro bridge problems (Striver A2Z)
- `ts-fsrs` drill queue + post-mortem failure tagging
- Promptfoo evals: `prompt-extraction` + `fix-the-code` leak test

### M2
- 5-min Placement Test-Out + Toggleable Guided Steps → Solo Mode
- Submission Mistake-Memory ("Growth Tips") + LeetCode importer (`Attempting` rescuer + API/CSV/screenshot fallback)
- Step-by-step Pyodide Variable Tracer (`sys.settrace`)
- Readiness score + next-problem recommendation · pattern tags + similar problems
- Timed mock mode · FSRS re-attempts · Remaining Core + Pro dynamic import

### M3
- Multi-file "Catch the AI's Bug" Ticket Mode
- Grounded Company Intel RAG + Adaptive 4-week roadmap (one-resource-per-phase)
- Voice think-aloud · auto session study notes → review sheet
- Optional FastAPI split if needed

---

## 8. Competitive Reference (researched 2026-12-22)

| Source | Feature adopted / excluded |
|---|---|
| Sophocode (Clarify→Plan→Code→Reflect) | ✅ Confirms gate loop design |
| LeetCode Coach extension (4-tier anti-spoiler) | ✅ Confirms hint ladder |
| Firecode Firebot | ✅ Post-pass senior-engineer review (row 3) |
| Thita.ai / Devana | ✅ Result-aware debugging (row 1) + defend-it (row 4) |
| Mock Interviewer (VS Code) | ✅ Stuck-detection hint offer (row 2) |
| AlgoMonster | ✅ Critical-Line Speedrun (M1), Placement Quiz + Growth Tips + Visualizer (M2), Practice vs Mock |
| AlgoCademy | ✅ Pre-code Hand-Trace (M1), Guided Steps → Solo toggle (M2), AI Ticket Round (M3) |
| Hello Interview | ✅ Visual pattern progress, rubric-scored feedback, AI-enabled coding rounds (M3) |
| Educative / CodeSignal / Codecademy | M2 readiness score & FSRS re-attempts |
| LeetCode Ask Leet auto-fix | ❌ Excluded — anti-spoiler USP |

---

## 9. Verification Plan

| Check | How |
|---|---|
| Typecheck + lint | `tsc --noEmit`, ESLint |
| Unit tests | Vitest — FSM transitions, hint budget, anti-spoiler message-assertion tests (reference solution never enters L1–L2) |
| Build | `npm run build` passes |
| Dev smoke | `npm run dev` — gates lock/unlock, escape hatch works, drafts persist |
| Pyodide | Run sample solutions + infinite-loop timeout + Python `ast` idiom checks in worker |
| Evals | Promptfoo `prompt-extraction` + `fix-the-code` leak report (0% leak) |
| Deployment | No push/deploy without explicit approval |
