-- Socratic Coding Coach — M4: Company intel + learning features (additive only)
-- Zero destructive edits to existing tables. camelCase columns to match
-- lib/db/types.ts (same convention as 0001_init.sql). RLS deny-all (no
-- policies) — service-role server access only.

-- ── attempts: blind mode flag ────────────────────────────────────────────────
alter table attempts
  add column if not exists blindMode boolean not null default false;

-- ── problems: provenance + generated problems ────────────────────────────────
alter table problems
  add column if not exists sourceCompany text,
  add column if not exists sourceUrl text,
  add column if not exists reportedDate date,
  add column if not exists problemKind text not null default 'function'
    check (problemKind in ('function', 'class')),
  add column if not exists isGenerated boolean not null default false;

-- ── companies: target-company registry ───────────────────────────────────────
create table if not exists companies (
  slug          text primary key,
  name          text not null,
  priorityTier  int  not null default 3,   -- 1 = top target
  targetRoles   text[] not null default '{}'
);

-- ── companyQuestions: extracted interview intel ──────────────────────────────
create table if not exists companyQuestions (
  id                 uuid primary key default gen_random_uuid(),
  companySlug        text not null references companies (slug) on delete cascade,
  roleLevel          text not null default 'SDE-1'
                       check (roleLevel in ('SDE-1', 'SDE-2', 'AI Engineer', 'Other')),
  rawTitle           text not null,
  pattern            text,
  difficulty         text check (difficulty in ('basic', 'medium', 'hard')),
  importanceScore    double precision not null default 0,
  mentionCount       int  not null default 1,
  sourceUrl          text,
  reportedDate       date,
  sourceTier         text not null default 'candidate_reported'
                       check (sourceTier in ('verified', 'candidate_reported')),
  linkedProblemSlug  text references problems (slug) on delete set null,
  createdAt          timestamptz not null default now(),
  updatedAt          timestamptz not null default now(),
  unique (companySlug, rawTitle)
);

-- ── intelSyncRuns: ingestion audit ───────────────────────────────────────────
create table if not exists intelSyncRuns (
  id           uuid primary key default gen_random_uuid(),
  startedAt    timestamptz not null default now(),
  finishedAt   timestamptz,
  queriesUsed  int not null default 0,
  newItems     int not null default 0,
  status       text not null default 'running'
                 check (status in ('running', 'success', 'failed'))
);

-- ── recallCards: 30-second FSRS recall drills ────────────────────────────────
create table if not exists recallCards (
  id               uuid primary key default gen_random_uuid(),
  userId           uuid references auth.users (id) on delete set null,
  problemSlug      text not null references problems (slug) on delete cascade,
  trafficLight     text not null check (trafficLight in ('red', 'yellow', 'green')),
  fsrsState        jsonb not null default '{}',
  dueAt            timestamptz not null default now(),
  lastReviewedAt   timestamptz,
  createdAt        timestamptz not null default now(),
  unique (userId, problemSlug)
);

-- ── concept drills + progress (Python micro-exercises) ───────────────────────
create table if not exists conceptDrills (
  slug               text primary key,
  title              text not null,
  conceptTag         text not null,
  prerequisiteSlugs  text[] not null default '{}',
  starterCode        text not null default '',
  tests              jsonb not null default '[]',
  javaEquivalent     text
);

create table if not exists conceptProgress (
  userId       uuid references auth.users (id) on delete set null,
  conceptSlug  text not null references conceptDrills (slug) on delete cascade,
  mode         text not null default 'practice' check (mode in ('learning', 'practice')),
  passed       boolean not null default false,
  completedAt  timestamptz not null default now(),
  primary key (userId, conceptSlug)
);

-- ── topicCheckpoints: diagnostic + end-of-topic quizzes ──────────────────────
create table if not exists topicCheckpoints (
  id           uuid primary key default gen_random_uuid(),
  userId       uuid references auth.users (id) on delete set null,
  topicSlug    text not null,
  score        int not null,
  passed       boolean not null default false,
  completedAt  timestamptz not null default now()
);

-- ── clinicCases: broken-code + judge-the-patch exercises ─────────────────────
create table if not exists clinicCases (
  id                  uuid primary key default gen_random_uuid(),
  kind                text not null check (kind in ('broken_code', 'ai_patch')),
  problemSlug         text references problems (slug) on delete set null,
  title               text not null default '',
  buggyCode           text not null,
  patchDiff           text,
  failingTest         jsonb not null,
  expectedBugReason   text not null,
  difficulty          text not null default 'medium'
                        check (difficulty in ('basic', 'medium', 'hard'))
);

-- ── RLS: deny-all to clients (no policies → nothing readable/writable) ──────
alter table companies         enable row level security;
alter table companyQuestions  enable row level security;
alter table intelSyncRuns    enable row level security;
alter table recallCards      enable row level security;
alter table conceptDrills    enable row level security;
alter table conceptProgress  enable row level security;
alter table topicCheckpoints enable row level security;
alter table clinicCases      enable row level security;

-- ── Indexes ──────────────────────────────────────────────────────────────────
create index if not exists idx_companyQuestions_rank
  on companyQuestions (companySlug, importanceScore desc);
create index if not exists idx_companyQuestions_date
  on companyQuestions (reportedDate desc nulls last);
create index if not exists idx_recallCards_due
  on recallCards (dueAt);
create index if not exists idx_recallCards_user
  on recallCards (userId);
create index if not exists idx_topicCheckpoints_user
  on topicCheckpoints (userId, topicSlug);
create index if not exists idx_problems_generated
  on problems (isGenerated) where isGenerated = true;
