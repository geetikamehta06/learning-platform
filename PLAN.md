# PLAN v2.1 — Socratic Coding Coach (Product-Company Switcher Edition)

> Updated: 2026-12-24 · Status: READY FOR IMPLEMENTATION · Location: `C:\Users\geeti\OneDrive\Desktop\Learning Platform`  
> Live Deployment: `https://learning-platform-ten-iota.vercel.app/`  
> Core Mission: Help engineers in **service-based companies** transition to **product-based companies** (Microsoft, Google, Zeotap, Swiggy, Zomato, Twitter/X, Nykaa, etc.) through anti-spoiler, gate-driven Python practice.

---

## 1. Current Baseline (Verified Live 2026-12-23)

**Already shipped & working:**
- **Curriculum:** 451 questions across 15 topics (Love Babbar DSA sheet: `Array`, `Matrix`, `String`, `Searching & Sorting`, `Linked List`, `Binary Trees`, `Binary Search Trees`, `Greedy`, `Backtracking`, `Stacks & Queues`, `Heap`, `Graph`, `Trie`, `Dynamic Programming`, `Bit Manipulation`).
- **Core Stack:** Next.js 15 (App Router), TypeScript, Tailwind CSS, CodeMirror 6, in-browser Pyodide worker, Supabase (Postgres + RLS), Kilo AI Gateway (`google/gemini-3.5-flash` / `google/gemini-2.5-pro` / fallback), `ts-fsrs`.
- **Workspace & UX:** 6-step gate flow (`1 Deconstruct → 2 Think → 3 Hints → 4 Code & Review → 4.5 Defend → 5 Post-mortem`), 30-second hand-trace input, Independence Score, Dark/Light mode toggle.

**Quick polish items (fix alongside Phase A):**
1. Update `"The five gates"` copy on `app/page.tsx` to match the 6-gate flow.
2. Guard `POST /api/attempts` on workspace mount (`useRef` / idempotency) to eliminate the duplicate aborted request in React Strict Mode.

---

## 2. Dashboard UI/UX Redesign (`app/page.tsx` — Switcher Command Center)

Replace the plain text list on the homepage with a modern, clean, **Dark & Light mode** dashboard (without breaking `/solve/[slug]`):

1. **Today's "Switch Sprint" Hero Card:**
   - Designed for full-time working engineers (45–60 min/day): shows **1 recommended problem** from your target companies, **due 30-sec Recall count**, current **Streak**, and overall **Independence Score** badge.
2. **Target Company Readiness Strip:**
   - Quick-filter cards/chips for **Microsoft, Google, Zeotap, Swiggy, Zomato, Twitter/X, Nykaa** showing solved/unassisted progress + `"Open Company Hub →"` (`/companies`).
3. **15-Topic Mastery & Weakness Heatmap:**
   - Clean progress bars across all 15 DSA topics + top recurring failure tags (`PATTERN_BLINDNESS`, `EDGE_CASE_MISS`, `PYTHON_IDIOM_GAP`, `COMPLEXITY_ERROR`) so you know *why* you lose points.
4. **Upgraded Problem Explorer:**
   - Search bar, topic/difficulty/company filters, **Blind Mode** toggle (masks topic tag until Gate 2 passes), and status pills (`Solved`, `Attempting`, `New`).
   - Compact, collapsible 6-gate quick-guide (replaces the static gate text wall).

---

## 3. Dedicated Product-Company Intel & Auto-Problem Builder (`/companies`)

A **separate page** (`/companies`) + additive backend modules so zero existing code breaks, running on **$0/month free tiers**:

### A. Free-Tier Live Interview Intelligence Pipeline
- **Scheduled Background Ingestion (never scrape on page load):**
  - **Search:** **Exa AI Starter** ($10/mo free, no card) + **Tavily Researcher** (1,000 credits/mo free, no card) querying target companies (`Microsoft`, `Google`, `Zeotap`, `Swiggy`, `Zomato`, `Twitter/X`, `Nykaa`).
  - **Zero-Cost Public Feeds:** Reddit JSON (`r/developersIndia`, `r/leetcode`, `r/cscareerquestions`), Hacker News Algolia API, public GitHub company sheets.
  - **Scheduler:** GitHub Actions daily cron (free, avoids Vercel Hobby 10s serverless timeout) or Vercel Hobby daily cron calling `POST /api/intel/sync` (protected by `CRON_SECRET`).
- **Two Curated Blocks on `/companies`:**
  1. **Important / High-Frequency Block:** Ranked deterministically in SQL (`mention_count_across_sources × recency_decay`)—never AI-guessed.
  2. **Latest Interview Reports Feed:** Filter by company & role (`SDE-1`, `SDE-2`, `AI Engineer`), showing `source_url`, `reported_date` (or `"Date unknown"`), and `Verified | Candidate Reported` badge.

### B. Auto-Problem Builder (Every Company Question → Full Runnable Problem)
- **No lightweight stubs:** When ingestion (or the **"Paste Any Question"** box on `/companies`) discovers a brand-new question not in the 451 Love Babbar set:
  1. **Synthesize (`Output.object` via Kilo):** Generates clean statement, constraints, Python entry signature (supports both **functions** and **class/method-sequence** problems like `LRUCache`, `RateLimiter`, `TwitterFeed`), 3 public Input/Output examples, 6–8 edge-case submit tests, and a **server-only** reference solution.
  2. **Self-Verify Before Publishing:** Runs the generated reference solution against all generated tests in Python before saving—broken/mismatched generations are auto-regenerated or rejected.
  3. **Save & Launch:** Inserts into `problems` + `problem_solutions` (RLS deny-all to client) and opens directly in `/solve/[slug]` with all 6 gates, Input/Output runner, AST review, and FSRS.

---

## 4. New Learning Features (Open-Source Inspired + Service → Product Focus)

Inspired by **Exercism**, **freeCodeCamp**, **`yashvikram30/interviewly`**, and **`nirajkvinit/StructWeave-Algorithms`**:

### Phase A — Quick Wins & Dashboard (Week 1)
| # | Feature | Details |
|---|---|---|
| **A1** | **Dashboard Redesign** | Switcher Command Center (`app/page.tsx`) with Switch Sprint card, company strip, topic heatmap, filters, and Dark/Light polish. |
| **A2** | **Blind / Hidden-Topic Mode** | Toggle hiding topic badge (`Array`, `DP`, etc.) & optional title until **Gate 2 (Think)** passes. Server strips `moduleSlug` in `toPublicProblem` when `blind_mode=true`. |
| **A3** | **30-Second Recall Drills (`/recall`)** | Daily non-coding FSRS cards for `red`/`yellow` problems: *"Name the pattern, key invariant, and Time/Space complexity."* |

### Phase B — Company Intel, Auto-Problem Builder & Core Depth (Weeks 2–3)
| # | Feature | Details |
|---|---|---|
| **B1** | **Company Prep Hub (`/companies`)** | Free-tier daily intel feed + **Important** & **Latest** blocks for Microsoft, Google, Zeotap, Swiggy, Zomato, Twitter/X, Nykaa + **"Paste Any Question"** Auto-Problem Builder. |
| **B2** | **Class-Based Problem Runner** | Extend Pyodide worker to run stateful class/method-sequence tests (`["RateLimiter", "allow", "allow"]`) for real product-company LLD/DSA questions. |
| **B3** | **Scale & Complexity Pressure** | Gate 1 & Gate 5 explicitly check $N = 10^5$ scale/TLE bottlenecks (bridging the service → product complexity gap). |
| **B4** | **Python Concept Micro-Exercises (`/concepts`)** | 5-min Python-only drills (`heapq`, `deque`, `Counter`, slicing, mutable defaults) in a Concept Unlock Graph (`Learning Mode` vs. `Practice Mode`). |
| **B5** | **AST Approach Recognizer** | Extend `lib/exec/ast-check.py` in Pyodide to classify approach (two-pointer vs. hash map vs. brute force) for instant deterministic feedback. |
| **B6** | **Entry Diagnostic & Topic Checkpoints** | 5-min placement check to test out of mastered basics + 5-question end-of-topic quiz for topic mastery. |

### Phase C — Advanced & AI-Era Interview Prep (Week 4)
| # | Feature | Details |
|---|---|---|
| **C1** | **"Say-Before-Help" Broken Code Clinic (`/clinic`)** | Given buggy Python code + a failing test, state your hypothesis for *why* it fails before receiving any hint. |
| **C2** | **Judge the AI Patch (`/clinic`)** | Inspect an AI-proposed fix with a subtle edge-case bug, run tests, and approve/reject with justification. |

---

## 5. Architecture & Data Model Additions (Additive-Only)

### New Supabase Migration (`supabase/migrations/0002_company_intel_and_learning.sql`)
*(Zero destructive edits to existing tables: `problems`, `problem_solutions`, `attempts`, `gate_events`, `weakness_tags`, `drill_queue`)*
- `attempts`: add `blind_mode boolean not null default false`
- `problems`: add optional `source_company text`, `source_url text`, `reported_date date`, `problem_kind enum('function','class') default 'function'`, `is_generated boolean default false`
- `companies`: `(slug, name, priority_tier, target_roles text[])`
- `company_questions`: `(id, company_slug, role_level, raw_title, pattern, difficulty, importance_score float, mention_count int, source_url, reported_date, source_tier enum('verified','candidate_reported'), linked_problem_slug text)`
- `intel_sync_runs`: `(id, started_at, finished_at, queries_used int, new_items int, status text)`
- `recall_cards`: `(id, user_id, problem_slug, traffic_light enum('red','yellow','green'), fsrs_state jsonb, due_at timestamptz, last_reviewed_at timestamptz)`
- `concept_drills` & `concept_progress`: `(slug, title, concept_tag, prerequisite_slugs text[], starter_code text, tests jsonb, java_equivalent text)`
- `topic_checkpoints`: `(id, user_id, topic_slug, score int, passed boolean, completed_at timestamptz)`
- `clinic_cases`: `(id, kind enum('broken_code','ai_patch'), problem_slug, buggy_code text, patch_diff text, failing_test jsonb, expected_bug_reason text)`

### New Pages & Isolated Modules
- **Pages:** `/companies` (Company Prep Hub + Paste Question), `/recall` (30s Recall), `/concepts` (Python Concept Graph), `/clinic` (Debugging & AI Patch Review) + redesigned `/` (`app/page.tsx`).
- **Backend Modules:** `lib/intel/` (`sources.ts`, `extractor.ts`, `problem-builder.ts`, `matcher.ts`, `sync.ts`) — completely isolated from `lib/fsm/` and existing `lib/ai/agents/`.
- **API Routes:** `app/api/intel/route.ts`, `app/api/intel/sync/route.ts`, `app/api/intel/synthesize/route.ts` (for Paste Any Question), `app/api/recall/*`, `app/api/concepts/route.ts`, `app/api/diagnostic/route.ts`, `app/api/checkpoints/[topic]/route.ts`, `app/api/clinic/route.ts`.

---

## 6. Verification Plan

| Check | How |
|---|---|
| Typecheck & lint | `npm run lint` and `npx tsc --noEmit` pass with 0 errors |
| Unit tests | `npm test` (Vitest) — Blind Mode payload stripping, FSRS traffic-light transitions, AST approach fingerprinting, Auto-Problem Builder self-verification |
| Regression | Existing `/solve/[slug]` 6-gate flow & 451 Love Babbar problems run unchanged |
| Build | `npm run build` passes cleanly |
| Evals | `npm run eval` (Promptfoo) — 0% spoiler leak across Recall, Clinic, and standard gates |
| Live smoke | Verify `/`, `/companies`, `/recall`, `/solve/[slug]?blind=1`, and Dark/Light mode on Vercel preview |
