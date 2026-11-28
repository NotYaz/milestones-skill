export type Status = 'todo' | 'in_progress' | 'review' | 'done' | 'blocked'

export type Ticket = {
  id: string
  title: string
  status: Status
  /** What moved the status: commit SHAs, merges, PRs, a test run. */
  evidence: string[]
  note?: string
}

/** A decision or prerequisite, often owned by a person, that holds stages back. */
export type Gate = {
  id: string
  title: string
  owner?: string
  status: 'open' | 'met' | 'waived'
  /** Stage ids this gate holds back. */
  holds: string[]
  note?: string
  /** The question that settles it, as asked: its presence makes the gate a decision. */
  question?: string
  /** The choices offered, recommended first. */
  options?: string[]
  /** The user's choice, in words that read alone. Open with an answer: decided, still to do. */
  answer?: string
  /** Quiet commands whose exit status 0 shows the gate holds; Claude runs them, never the pane. */
  check?: string[]
  /** Names (never values) of the secrets the gate puts in place. */
  secrets?: string[]
}

/** One run of a gate's check, as Claude ran it this session: exit status only, never output. */
export type GateCheck = { isOk: boolean; at: number }

/** Why a gate's check is not run unasked (null: it is a quiet shape). */
export type CheckProblem = 'sends data out' | 'runs other code' | 'may print a secret' | 'changes something' | 'not a quiet shape'

/** The project's own names for its levels, singular: "Milestone"/"Ticket", "Wave"/"Task". */
export type Labels = { stage: string; item: string }

export type Milestone = {
  id: string
  title: string
  /** Absent: derived from the tickets. */
  status?: Status
  branch?: string
  exit?: string
  /** A command whose passing run shows the exit criterion holds, e.g. `pnpm test`. */
  verify?: string
  estimate?: string
  note?: string
  tickets: Ticket[]
}

/** The contents of `.claude/milestones.json`, after normalizing. */
export type MilestonesFile = {
  version: 1
  labels: Labels
  /** The plan document the file mirrors, relative to the project root. */
  source?: string
  /** The branch work lands on; absent: origin's default, else main or master. */
  base?: string
  /** The commit (HEAD) the statuses were last reconciled against. */
  checkpoint?: string
  /** YYYY-MM-DD of the last edit. */
  updated?: string
  /** The milestone being worked on. */
  current?: string
  /** The owner names that mean the person using this checkout ("product owner"); `you` and `me` always do. */
  you?: string[]
  gates: Gate[]
  milestones: Milestone[]
}

export type Doc =
  | { kind: 'missing'; root: string; path: string }
  | {
      kind: 'invalid'
      root: string
      path: string
      error: string
      mtimeMs: number
      /** An untracked copy in this worktree that is not read, in favour of the main checkout's file. */
      stray?: string
    }
  | {
      kind: 'ok'
      root: string
      path: string
      data: MilestonesFile
      warnings: string[]
      mtimeMs: number
      stray?: string
    }

export type GitInfo = { branch: string; changed: number; head: string }

/** Where a commit named as evidence stands: on the base branch, elsewhere, or not in the repo. */
export type ShaPlace = 'base' | 'other' | 'missing'

/** What git says about the file's claims; recomputed as the file or the repo changes. */
export type EvidenceState = {
  /** The base branch it checked against, absent when none was found. */
  base?: string
  shas: Record<string, ShaPlace>
  /** Commits on HEAD since `checkpoint`; null when the file names none or git cannot find it. */
  sinceCheckpoint: number | null
  /** Stage branches whose tip is on the base branch. Absent in values stored before it existed. */
  branchesOnBase?: string[]
  at: number
}

/** `tests`: a test runner; `check`: a check script that may run tests among other things. */
export type TestKind = 'tests' | 'check'

export type TestRun = {
  kind: TestKind
  command: string
  isOk: boolean
  passed?: number
  failed?: number
  skipped?: number
  /** Test files that failed to load (vitest `Test Files`, jest `Test Suites:`). */
  filesFailed?: number
  /** vitest's unhandled errors. */
  errors?: number
  at: number
}

export type PlanStep = {
  /** A CLI task's id (TaskCreate); absent for update_plan and TodoWrite. */
  id?: string
  content: string
  status: 'pending' | 'in_progress' | 'completed'
}

export type Plan = {
  /** Which tool keeps the list: the desktop app's, the CLI's TodoWrite, or its tasks. */
  source: 'update_plan' | 'todo' | 'tasks'
  steps: PlanStep[]
  isFinished: boolean
  /** The turn that kept it ended before it was finished. */
  isStopped: boolean
  at: number
}

/** Whether this session's system prompt carries the tracking section, decided once per thread. */
export type SectionChoice = { text: string | null }

declare module 'claude-code' {
  interface PluginState {
    milestones: {
      doc: Shaped<Doc | null>
      evidence: Shaped<EvidenceState | null>
      /** The last run of each stage's `verify` command, by stage id. */
      verifies: Shaped<Record<string, TestRun>>
      /** The last run of each gate check Claude ran this session, by checkKey(command). */
      checks: Shaped<Record<string, GateCheck>>
      git: Shaped<GitInfo | null>
      tests: Shaped<TestRun | null>
      plan: Shaped<Plan | null>
      /** null: not decided yet for this thread. */
      section: Shaped<SectionChoice | null>
      /** Milestone ids the person expanded; null: the current one. */
      expanded: Shaped<string[] | null>
      /** Stage ids whose notes the person asked to see in full. */
      details: Shaped<string[]>
      /** Whether the pane was opened unasked this session. */
      autoOpened: Shaped<boolean>
      /** Ticks once a minute, so ages redraw. */
      minute: number
    }
  }
}
