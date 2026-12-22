-- Socratic Coding Coach — M1 schema
-- Column names intentionally camelCase to match TS types in lib/db/types.ts
-- (single-process monolith; service-role key used server-side only).

create extension if not exists vector;

-- ── Curriculum (dynamic A2Z import — re-runnable seed script) ──────────────
create table if not exists curriculum_modules (
  slug         text primary key,
  tier         text not null check (tier in ('basic', 'core', 'pro')),
  displayOrder int  not null,
  title        text not null
);

create table if not exists problems (
  slug              text primary key,
  title             text not null,
  moduleSlug        text not null references curriculum_modules (slug),
  difficulty        text not null check (difficulty in ('basic', 'medium', 'hard')),
  statementSummary  text not null,   -- our own wording, never copied source text
  entryFunction     text not null,
  publicTests       jsonb not null default '[]',
  submitTests       jsonb not null default '[]',
  speedrunSkeleton  jsonb
);

-- Server-only: RLS deny-all to clients (see policies below).
-- Never joined into any API response; stripped by toPublicProblem().
create table if not exists problem_solutions (
  problemSlug   text primary key references problems (slug) on delete cascade,
  pattern       text not null,        -- L2+
  stateTransition text not null,      -- L3+
  snippet       text not null,        -- L4 minimal
  solutionCode  text not null         -- full reference, server-only
);

-- ── Attempts & gates ───────────────────────────────────────────────────────
create table if not exists attempts (
  id                uuid primary key,
  userId            uuid references auth.users (id) on delete set null,
  problemSlug       text not null references problems (slug),
  state             text not null,
  mode              text not null default 'standard'
                    check (mode in ('standard', 'speedrun', 'guided', 'mock')),
  ctx               jsonb not null,   -- { socraticRound, hintLevel, overrideUsed, mode }
  draftCode         text,
  hintsUsed         int  not null default 0,
  independenceScore int  not null default 100,
  gateTrace         jsonb not null default '[]',
  startedAt         timestamptz not null default now(),
  completedAt       timestamptz
);

create table if not exists gate_events (
  id         bigserial primary key,
  attemptId  uuid not null references attempts (id) on delete cascade,
  gate       text not null,
  payload    jsonb,
  at         timestamptz not null default now()
);

create table if not exists weakness_tags (
  id        bigserial primary key,
  attemptId uuid not null references attempts (id) on delete cascade,
  tag       text not null check (tag in (
              'PATTERN_BLINDNESS', 'DS_SELECTION', 'EDGE_CASE_MISS',
              'PYTHON_IDIOM_GAP', 'COMPLEXITY_ERROR')),
  evidence  jsonb
);

-- ── FSRS drill queue ───────────────────────────────────────────────────────
create table if not exists micro_drills (
  id               uuid primary key,
  tag              text not null,
  drillPayload     jsonb not null,
  expectedConcept  text,
  minutes          int  not null default 5
);

create table if not exists drill_queue (
  id           uuid primary key,
  userId       uuid references auth.users (id) on delete set null,
  tag          text not null,
  drillPayload jsonb not null,
  dueAt        timestamptz not null,
  completedAt  timestamptz,
  fsrsState    jsonb
);

-- ── M3 tables (company intel RAG + mock interviews) ────────────────────────
create table if not exists company_mentions (
  id            uuid primary key,
  company       text not null,
  claim         text not null,
  status        text not null check (status in ('verified', 'candidate_reported')),
  sourceUrl     text,
  reportedDate  date,
  embedding     vector(1536)
);

create table if not exists mock_interviews (
  id          uuid primary key,
  userId      uuid references auth.users (id) on delete set null,
  transcript  jsonb,
  rubricScore int,
  createdAt   timestamptz not null default now()
);

-- ── RLS: deny-all to clients; service role (server-only) bypasses ──────────
-- problem_solutions is the anti-spoiler vault: no client policy, ever.
alter table curriculum_modules enable row level security;
alter table problems            enable row level security;
alter table problem_solutions   enable row level security;
alter table attempts            enable row level security;
alter table gate_events         enable row level security;
alter table weakness_tags       enable row level security;
alter table micro_drills        enable row level security;
alter table drill_queue         enable row level security;
alter table company_mentions    enable row level security;
alter table mock_interviews     enable row level security;

-- No policies created → authenticated + anon can read/write NOTHING directly.
-- All access flows through Next.js API routes with the secret key.
create index if not exists idx_attempts_user on attempts (userId);
create index if not exists idx_gate_events_attempt on gate_events (attemptId);
create index if not exists idx_drill_queue_user_due on drill_queue (userId, dueAt);
create index if not exists idx_problems_module on problems (moduleSlug);
