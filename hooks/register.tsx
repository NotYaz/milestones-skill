import { atom, read, update } from 'claude-code'
import type { EngineInterface, ProcessRunResult, Register } from 'claude-code'

import type { Doc, EvidenceState, Gate, GateCheck, GitInfo, Milestone, ShaPlace, Status, Ticket } from '../types'
import {
  FILE,
  STALE_AFTER,
  ago,
  applyPlanInput,
  bar,
  checkKey,
  checkProblem,
  checkRunForm,
  checkTicket,
  checkWord,
  claimedShas,
  clip,
  cells,
  clipRows,
  isLongNote,
  longNoteText,
  noteNudge,
  oneLine,
  commitNudge,
  countTickets,
  currentMilestone,
  didRun,
  fileChecks,
  finishPlan,
  forYou,
  gateState,
  gatesHolding,
  glyph,
  initPrompt,
  isYours,
  lanesPrompt,
  milestoneStatus,
  movesHead,
  nextForYou,
  normalize,
  parseCommits,
  parseTestRun,
  plural,
  readinessNudge,
  readinessPrompt,
  reconcilePrompt,
  shortenPrompt,
  runsVerify,
  setupPrompt,
  statusColor,
  statusLabel,
  statusLine,
  stopPlan,
  strayNudge,
  testKind,
  testSummary,
  totals,
  trackingSection,
} from './model'

const PANE = 'milestones'
// Neutral: the project's own names for its levels show inside.
const TITLE = 'Roadmap'

// Change a tag when that value's fields change: the new code then reads what
// an earlier version stored, which outlives a reload, as the initial value.
const doc = atom({ plugin: 'milestones', key: 'doc' } as const, null, { shape: 'doc-2' })
const git = atom({ plugin: 'milestones', key: 'git' } as const, null, { shape: 'git-2' })
const evidence = atom({ plugin: 'milestones', key: 'evidence' } as const, null, {
  shape: 'evidence-1',
})
const verifies = atom({ plugin: 'milestones', key: 'verifies' } as const, {}, { shape: 'verifies-1' })
// Gate checks Claude ran this session, by checkKey: exit status only, never output.
const gateChecks = atom({ plugin: 'milestones', key: 'checks' } as const, {}, { shape: 'checks-1' })
const tests = atom({ plugin: 'milestones', key: 'tests' } as const, null, { shape: 'tests-2' })
const plan = atom({ plugin: 'milestones', key: 'plan' } as const, null, { shape: 'plan-2' })
const sectionChoice = atom({ plugin: 'milestones', key: 'section' } as const, null, {
  shape: 'section-1',
})
const expanded = atom({ plugin: 'milestones', key: 'expanded' } as const, null, {
  shape: 'expanded-1',
})
// Stages whose notes the person asked to see in full.
const details = atom({ plugin: 'milestones', key: 'details' } as const, [], { shape: 'details-1' })
// opened-2: the first version set this before a pane could be placed, so a
// value it stored is read as not opened.
const autoOpened = atom({ plugin: 'milestones', key: 'autoOpened' } as const, false, {
  shape: 'opened-2',
})
const minute = atom({ plugin: 'milestones', key: 'minute' } as const, 0)

type $ = EngineInterface

// Module state: rebuilt by session.start after a reload.
// Where to look: the session's root, then the main checkout when the session
// runs in a git worktree whose copy lacks the file.
let roots: string[] = []
// Whether the session runs in a linked git worktree (not merely a subfolder of the main checkout).
let isWorktree = false
// The system-prompt section, as decided for this thread (mirrors `section`).
let section: string | undefined
let lastSeen = ''
let docQueue: Promise<void> = Promise.resolve()
let isGitRunning = false
let isEvidenceRunning = false
// Where each claimed commit stands, by `<base head>:<sha>`: a commit's place
// changes only when the base branch moves, so most refreshes ask git nothing.
const placeCache = new Map<string, ShaPlace>()
// Tickets already nudged this session, by `<id>:<status>[:base]`.
const nudged = new Set<string>()
// Whether a stage branch has work of its own (its reflog records a commit made
// on it), by `<branch>:<tip>`.
const workCache = new Map<string, boolean>()
// Long notes already reminded about this session, by `<id>:<length>:<reason>`:
// a note that grows again, or whose problem changes, is reminded again.
const remindedNotes = new Set<string>()
// Stages already reminded to check readiness this session (`ready:<id>`).
const readied = new Set<string>()
// Stray copies already reminded about this session, by path.
const strayReminded = new Set<string>()
// Whether a worktree's copy of the file is tracked by git, by worktree root.
const trackedCache = new Map<string, boolean>()

// Reads that never take git's index lock, so they cannot make the model's own
// `git add` or `git commit` fail.
const GIT_ENV = { GIT_OPTIONAL_LOCKS: '0' }

function pathIn(root: string): string {
  return `${root}/${FILE}`
}

function shownPath(d: Doc): string {
  return d.root === roots[0] ? FILE : d.path
}

async function findRoots($: $): Promise<string[]> {
  const root = await $.session.root()
  const found = [root]
  isWorktree = false
  const out = await $.process
    .run(['git', 'rev-parse', '--path-format=absolute', '--git-common-dir', '--git-dir'], {
      cwd: root,
      env: GIT_ENV,
      timeoutMs: 3000,
    })
    .catch(() => undefined)
  const [dir = '', gitDir = ''] = out?.exitCode === 0 ? out.stdout.trim().split('\n').map(l => l.trim()) : []
  if (dir.endsWith('/.git')) {
    const main = dir.slice(0, -'/.git'.length)
    if (main !== root) found.push(main)
    // A linked worktree has a git dir of its own under .git/worktrees; a subfolder shares the main one.
    isWorktree = gitDir !== '' && gitDir !== dir
  }
  return found
}

/** One read at a time, so a slow poll cannot land after a newer read. */
function refreshDoc($: $, isForced = false): Promise<void> {
  docQueue = docQueue.then(() => readDocNow($, isForced)).catch(() => undefined)
  return docQueue
}

async function readDocNow($: $, isForced: boolean): Promise<void> {
  // The session's root moves with /cd or a worktree move: follow it.
  const root = await $.session.root()
  if (root !== roots[0]) {
    roots = await findRoots($)
    trackedCache.clear()
    lastSeen = ''
    isForced = true
    $.clock.after(0, () => void refreshGit($).catch(() => undefined))
  }
  const stats = await Promise.all(roots.map(dir => $.fs.stat(pathIn(dir)).catch(() => undefined)))
  let pick = stats.findIndex(s => s !== undefined)
  // In a worktree, an untracked copy is a stray that no other session reads:
  // the main checkout's file wins, and the copy is flagged.
  let stray: string | undefined
  const local = roots[0]
  if (pick === 0 && local !== undefined && isWorktree && stats[1] !== undefined && !(await isTracked($, local))) {
    pick = 1
    stray = pathIn(local)
  }
  const dir = roots[pick]
  const stat = stats[pick]
  if (dir !== undefined && stat !== undefined) {
    const path = pathIn(dir)
    const seen = `${path}@${stat.mtimeMs}@${stat.size}@${stray ?? ''}`
    if (!isForced && seen === lastSeen) return
    lastSeen = seen
    const next = await readDoc($, dir, path, stat.mtimeMs)
    if (stray !== undefined && next.kind !== 'missing') next.stray = stray
    await update($, doc, () => next)
    await refreshStatus($)
    soon($, 'evidence')
    return
  }
  const first = roots[0] ?? root
  const missing = `missing@${first}`
  if (!isForced && lastSeen === missing) return
  lastSeen = missing
  await update($, doc, () => ({ kind: 'missing', root: first, path: pathIn(first) }))
  await refreshStatus($)
}

/** Whether git tracks the file in this checkout; unknown (git failed) reads as tracked, the old order. */
async function isTracked($: $, dir: string): Promise<boolean> {
  const known = trackedCache.get(dir)
  if (known !== undefined) return known
  const r = await $.process
    .run(['git', 'ls-files', '--error-unmatch', '--', FILE], { cwd: dir, env: GIT_ENV, timeoutMs: 3000 })
    .catch(() => undefined)
  if (r === undefined) return true
  trackedCache.set(dir, r.exitCode === 0)
  return r.exitCode === 0
}

async function readDoc($: $, root: string, path: string, mtimeMs: number): Promise<Doc> {
  let raw: unknown
  try {
    const content = await $.fs.read(path)
    raw = JSON.parse(typeof content === 'string' ? content : '')
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err)
    return { kind: 'invalid', root, path, error, mtimeMs }
  }
  const result = normalize(raw)
  if ('error' in result) return { kind: 'invalid', root, path, error: result.error, mtimeMs }
  return { kind: 'ok', root, path, data: result.data, warnings: result.warnings, mtimeMs }
}

async function refreshGit($: $): Promise<void> {
  const cwd = roots[0]
  if (cwd === undefined || isGitRunning) return
  isGitRunning = true
  try {
    const run = (argv: string[]) =>
      $.process.run(argv, { cwd, env: GIT_ENV, timeoutMs: 5000 }).catch(() => undefined)
    const head = await run(['git', 'branch', '--show-current'])
    let next: GitInfo | null = null
    if (head?.exitCode === 0) {
      let branch = head.stdout.trim()
      if (branch === '') {
        const sha = await run(['git', 'rev-parse', '--short', 'HEAD'])
        branch = `detached ${sha?.stdout.trim() ?? ''}`.trim()
      }
      const status = await run(['git', '--no-optional-locks', 'status', '--porcelain'])
      const changed =
        status?.exitCode === 0 ? status.stdout.split('\n').filter(l => l.trim() !== '').length : -1
      const sha = await run(['git', 'rev-parse', 'HEAD'])
      next = { branch, changed, head: sha?.exitCode === 0 ? sha.stdout.trim() : '' }
    }
    const prev = await read($, git)
    if (prev?.branch !== next?.branch || prev?.changed !== next?.changed || prev?.head !== next?.head) {
      await update($, git, () => next)
    }
    // A new commit or merge can move a claim's standing or the checkpoint count.
    if (prev?.head !== next?.head) soon($, 'evidence')
  } finally {
    isGitRunning = false
  }
}

type Run = (argv: string[], stdin?: string) => Promise<ProcessRunResult | undefined>

/** The branch work lands on: the file's `base`, origin's default branch, then main or master. */
async function findBase(run: Run, named: string | undefined): Promise<string | undefined> {
  const candidates: string[] = []
  if (named !== undefined) candidates.push(named)
  const remote = await run(['git', 'symbolic-ref', '--quiet', '--short', 'refs/remotes/origin/HEAD'])
  const remoteName = remote?.exitCode === 0 ? remote.stdout.trim() : ''
  if (remoteName !== '') candidates.push(remoteName.replace(/^origin\//, ''), remoteName)
  candidates.push('main', 'master')
  for (const c of candidates) {
    const r = await run(['git', 'rev-parse', '--verify', '--quiet', `${c}^{commit}`])
    if (r?.exitCode === 0) return c
  }
  return undefined
}

/**
 * Asks git about the file's claims: whether each commit a ticket in review or
 * done names exists and is on the base branch, and how many commits HEAD has
 * moved since the file's checkpoint. Facts, not the agent's word.
 */
async function refreshEvidence($: $): Promise<void> {
  const d = await read($, doc)
  if (d?.kind !== 'ok' || isEvidenceRunning) return
  isEvidenceRunning = true
  try {
    const cwd = d.root
    const run: Run = (argv, stdin) =>
      $.process
        .run(argv, stdin === undefined ? { cwd, env: GIT_ENV, timeoutMs: 5000 } : { cwd, env: GIT_ENV, timeoutMs: 5000, stdin })
        .catch(() => undefined)
    const base = await findBase(run, d.data.base)
    const baseHead =
      base === undefined ? '' : ((await run(['git', 'rev-parse', `${base}^{commit}`]))?.stdout.trim() ?? '')
    const wanted = claimedShas(d.data)
    const unknown = wanted.filter(sha => !placeCache.has(`${baseHead}:${sha}`))
    if (unknown.length > 0) {
      // One process resolves them all: "<full sha> commit", or "<name> missing".
      const out = await run(
        ['git', 'cat-file', '--batch-check=%(objectname) %(objecttype)'],
        `${unknown.map(sha => `${sha}^{commit}`).join('\n')}\n`,
      )
      const lines = (out?.stdout ?? '').split('\n')
      for (const [i, sha] of unknown.entries()) {
        const full = /^([0-9a-f]{40}) commit$/.exec(lines[i] ?? '')?.[1]
        let place: ShaPlace = 'missing'
        if (full !== undefined) {
          const isOn = baseHead !== '' ? await run(['git', 'merge-base', '--is-ancestor', full, baseHead]) : undefined
          place = isOn?.exitCode === 0 ? 'base' : 'other'
        }
        placeCache.set(`${baseHead}:${sha}`, place)
      }
    }
    const shas: Record<string, ShaPlace> = {}
    for (const sha of wanted) shas[sha] = placeCache.get(`${baseHead}:${sha}`) ?? 'missing'
    // Stage branches whose tip is on the base branch: nothing on them is unmerged.
    const branches = [...new Set(d.data.milestones.flatMap(m => (m.branch !== undefined ? [m.branch] : [])))]
    const branchesOnBase: string[] = []
    if (baseHead !== '' && branches.length > 0) {
      const out = await run(
        ['git', 'cat-file', '--batch-check=%(objectname) %(objecttype)'],
        `${branches.map(b => `${b}^{commit}`).join('\n')}\n`,
      )
      const lines = (out?.stdout ?? '').split('\n')
      for (const [i, branch] of branches.entries()) {
        const full = /^([0-9a-f]{40}) commit$/.exec(lines[i] ?? '')?.[1]
        if (full === undefined) continue
        const key = `${baseHead}:${full}`
        let place = placeCache.get(key)
        if (place === undefined) {
          const isOn = await run(['git', 'merge-base', '--is-ancestor', full, baseHead])
          place = isOn === undefined ? undefined : isOn.exitCode === 0 ? 'base' : 'other'
          if (place !== undefined) placeCache.set(key, place)
        }
        if (place !== 'base') continue
        // A branch with nothing committed on it is "on" base too, however it was
        // moved (cut, fast-forwarded, rebased, reset). Only one whose reflog
        // records a commit of its own counts as merged work.
        const workKey = `${branch}:${full}`
        let hasWork = workCache.get(workKey)
        if (hasWork === undefined) {
          const log = await run(['git', 'reflog', 'show', '--format=%gs', `refs/heads/${branch}`])
          if (log !== undefined) {
            hasWork = log.exitCode === 0 && log.stdout.split('\n').some(l => /^(?:commit|cherry-pick|revert|am)\b/.test(l.trim()))
            workCache.set(workKey, hasWork)
          }
        }
        if (hasWork === true) branchesOnBase.push(branch)
      }
    }
    let sinceCheckpoint: number | null = null
    if (d.data.checkpoint !== undefined) {
      const count = await run(['git', 'rev-list', '--count', `${d.data.checkpoint}..HEAD`])
      const n = count?.exitCode === 0 ? Number.parseInt(count.stdout.trim(), 10) : Number.NaN
      sinceCheckpoint = Number.isFinite(n) ? n : null
    }
    const next: EvidenceState = { shas, sinceCheckpoint, at: await $.clock.now() }
    if (base !== undefined) next.base = base
    if (branchesOnBase.length > 0) next.branchesOnBase = branchesOnBase
    const prev = await read($, evidence)
    const same = (a: EvidenceState | null) => JSON.stringify(a === null ? null : { ...a, at: 0 })
    if (same(prev) !== same(next)) {
      await update($, evidence, () => next)
      await refreshStatus($)
    }
  } finally {
    isEvidenceRunning = false
  }
}

async function gitOut($: $, argv: string[]): Promise<string | undefined> {
  const cwd = roots[0] ?? (await $.session.root())
  const r = await $.process.run(['git', ...argv], { cwd, env: GIT_ENV, timeoutMs: 5000 }).catch(() => undefined)
  return r?.exitCode === 0 ? r.stdout.trim() : undefined
}

/**
 * After an edit of the file: a reminder, for the model alone, when a stage's or
 * a ticket's note now runs past one line. Once per note and length, so a note
 * that keeps growing is reminded again and one left alone is not.
 */
async function resolved($: $, filePath: string): Promise<string> {
  return (filePath.startsWith('/') ? filePath : `${await $.session.root()}/${filePath}`).replace(/\/(?:\.\/)+/g, '/')
}

async function noteReminder($: $, filePath: string): Promise<string | undefined> {
  await refreshDoc($, true)
  const d = await read($, doc)
  if (d?.kind !== 'ok') return undefined
  // Only the file the pane draws: another project's file says nothing about this one.
  const edited = await resolved($, filePath)
  if (edited !== d.path) return undefined
  const key = (n: { id: string; length: number; reason: string }) => `${n.id}:${n.length}:${n.reason}`
  const fresh = fileChecks(d.data, null).longNotes.filter(n => !remindedNotes.has(key(n)))
  if (fresh.length === 0) return undefined
  for (const n of fresh) remindedNotes.add(key(n))
  return noteNudge(shownPath(d), fresh)
}

/**
 * After an edit of a worktree's own untracked copy of the file: a reminder that
 * the shared file is the main checkout's. Once per copy per session.
 */
async function strayReminder($: $, filePath: string): Promise<string | undefined> {
  const d = await read($, doc)
  if (d === null || d.kind === 'missing' || d.stray === undefined) return undefined
  const edited = await resolved($, filePath)
  if (edited !== d.stray || strayReminded.has(edited)) return undefined
  strayReminded.add(edited)
  return strayNudge(edited, d.path)
}

/** After an edit that starts a gated stage: a reminder to check readiness, once per stage. */
async function readyReminder($: $, before: Doc | null): Promise<string | undefined> {
  const d = await read($, doc)
  if (before?.kind !== 'ok' || d?.kind !== 'ok' || before.path !== d.path) return undefined
  const nudge = readinessNudge({ before: before.data, after: d.data, seen: readied })
  if (nudge === undefined) return undefined
  for (const k of nudge.keys) readied.add(k)
  return nudge.text
}

/**
 * After a git command made commits land on HEAD: a reminder, for the model
 * alone, when those commits cite tickets whose status may now be behind.
 */
async function nudgeFor($: $, before: string): Promise<string | undefined> {
  const d = await read($, doc)
  if (d?.kind !== 'ok') return undefined
  const after = await gitOut($, ['rev-parse', 'HEAD'])
  if (after === undefined || after === before) return undefined
  const log = await gitOut($, ['log', '--max-count=50', '--format=%h%x1f%s%n%b%x1e', `${before}..${after}`])
  const commits = parseCommits(log ?? '')
  if (commits.length === 0) return undefined
  const ev = await read($, evidence)
  const base = ev?.base ?? d.data.base ?? 'main'
  const branch = (await gitOut($, ['branch', '--show-current'])) ?? ''
  const nudge = commitNudge({
    data: d.data,
    path: shownPath(d),
    commits,
    isOnBase: branch === base,
    base,
    since: ev?.sinceCheckpoint ?? null,
    seen: nudged,
    inWorktree: isWorktree,
  })
  if (nudge === undefined) return undefined
  for (const k of nudge.keys) nudged.add(k)
  return nudge.text
}

async function askToReconcile($: $): Promise<void> {
  const d = await read($, doc)
  const ev = await read($, evidence)
  const path = d === null ? FILE : shownPath(d)
  await $.prompt.submit({ text: reconcilePrompt(path, ev?.sinceCheckpoint ?? null) })
}

async function refreshStatus($: $): Promise<void> {
  const d = await read($, doc)
  if (d?.kind !== 'ok') {
    $.ui.status(d?.kind === 'invalid' ? 'milestones.json: invalid' : undefined)
    return
  }
  $.ui.status(statusLine(d.data, await read($, evidence), await read($, tests), await read($, gateChecks)))
}

/**
 * Decides, for the thread about to start, whether its system prompt carries
 * the tracking section: once, and kept through reloads, so the prompt a
 * thread was sent never changes under it.
 */
async function decideSection($: $, isFresh: boolean): Promise<void> {
  const stored = isFresh ? null : await read($, sectionChoice)
  if (stored !== null) {
    section = stored.text ?? undefined
    return
  }
  const d = await read($, doc)
  // In a worktree reading the main checkout's file, the section says so.
  const worktree = d !== null && isWorktree && d.root === roots[1] ? roots[0] : undefined
  const text = d?.kind === 'ok' || d?.kind === 'invalid' ? trackingSection(shownPath(d), worktree) : null
  section = text ?? undefined
  await update($, sectionChoice, () => ({ text }))
}

/** Rejects with `no-surface` while no window or phone is attached: read as not placed. */
async function openPane($: $): Promise<boolean> {
  if ((await $.session.surfaces()).length === 0) return false
  const placed = await $.ui.open({ id: PANE, title: TITLE }).catch(() => undefined)
  return placed?.isPlaced === true
}

/**
 * Opens the pane unasked once per session, when the project has the file and
 * something can draw it. The desktop app often attaches after the session
 * starts (a window opened later), so this runs again at `session.attach`.
 */
async function autoOpen($: $): Promise<void> {
  if ((await read($, autoOpened)) || (await $.session.surfaces()).length === 0) return
  if ((await read($, doc))?.kind !== 'ok') return
  if (await openPane($)) await update($, autoOpened, () => true)
}

async function askToCreate($: $): Promise<void> {
  // In a worktree, the file belongs in the main checkout, where every session reads it.
  const main = roots.at(-1)
  await $.prompt.submit({ text: initPrompt(main === undefined ? FILE : pathIn(main)) })
}

async function promptPath($: $): Promise<string> {
  const d = await read($, doc)
  // No file yet: it belongs in the main checkout, where every session reads it.
  if (d !== null && d.kind !== 'missing') return shownPath(d)
  const main = roots.at(-1)
  return main === undefined ? FILE : pathIn(main)
}

async function askToSetup($: $): Promise<void> {
  await $.prompt.submit({ text: setupPrompt(await promptPath($)) })
}

async function askForReadiness($: $): Promise<void> {
  await $.prompt.submit({ text: readinessPrompt(await promptPath($)) })
}

async function askForLanes($: $): Promise<void> {
  await $.prompt.submit({ text: lanesPrompt(await promptPath($)) })
}

async function askToFix($: $, d: Doc): Promise<void> {
  if (d.kind !== 'invalid') return
  await $.prompt.submit({
    text: `\`${d.path}\` does not parse (${d.error}). Fix it so it is valid JSON in the milestones format, keeping every status it records.`,
  })
}

async function askToShorten($: $): Promise<void> {
  const d = await read($, doc)
  if (d?.kind !== 'ok') return
  const ids = fileChecks(d.data, await read($, evidence)).longNotes.map(n => n.id)
  if (ids.length === 0) return
  await $.prompt.submit({ text: shortenPrompt(shownPath(d), ids) })
}

function toggleFull($: $, id: string) {
  return update($, details, list => (list.includes(id) ? list.filter(x => x !== id) : [...list, id]))
}

function toggle($: $, id: string, currentId: string | undefined) {
  return update($, expanded, list => {
    const open = list ?? (currentId !== undefined ? [currentId] : [])
    return open.includes(id) ? open.filter(x => x !== id) : [...open, id]
  })
}

/** Work a hook starts but must not wait for: the git calls, a re-read. */
function soon($: $, what: 'git' | 'doc' | 'evidence'): void {
  $.clock.after(0, () =>
    void (what === 'git' ? refreshGit($) : what === 'doc' ? refreshDoc($, true) : refreshEvidence($)).catch(
      () => undefined,
    ),
  )
}

export const register: Register = on => {
  // ------------------------------------------------------------ session

  on('session.start', async ($, e, next) => {
    try {
      await $.command.register({
        name: 'milestones',
        description:
          'Open the roadmap pane; `init` adopts this project, `reconcile` brings .claude/milestones.json up to date with git, `setup` asks what the plan needs from you, `lanes` proposes finishing the stage in parallel sessions',
        argumentHint: '[init | reconcile | setup | lanes]',
      })
      roots = await findRoots($)
      lastSeen = ''
      await refreshDoc($, true)
      await decideSection($, false)
      soon($, 'git')
      await autoOpen($)
      $.clock.every(3_000, () => void refreshDoc($).catch(() => undefined))
      $.clock.every(15_000, () => void refreshGit($).catch(() => undefined))
      $.clock.every(60_000, () => {
        void update($, minute, n => (n ?? 0) + 1).catch(() => undefined)
        void refreshEvidence($).catch(() => undefined)
      })
    } catch (err) {
      $.ui.log(`milestones: could not start (${err instanceof Error ? err.message : String(err)})`)
    }
    return next(e)
  })

  on('session.attach', async ($, e, next) => {
    const attached = await next(e)
    try {
      await autoOpen($)
    } catch {
      // the person can still open it with /milestones
    }
    return attached
  })

  // /clear starts a new thread with no session.start: decide its prompt afresh.
  on('session.end', async ($, e, next) => {
    if (e.reason === 'clear') {
      try {
        await refreshDoc($, true)
        await decideSection($, true)
      } catch {
        // keep the old choice
      }
    }
    return next(e)
  })

  on('prompt.compose', async ($, e, next) => {
    const composed = await next(e)
    if (section === undefined) return composed
    return {
      sections: [
        ...composed.sections,
        { id: 'milestones:tracking', text: section, scope: 'session' as const },
      ],
    }
  })

  // --------------------------------------------------------- the command

  on('command.run', { command: 'milestones' }, async ($, e) => {
    const arg = e.args.trim().toLowerCase()
    if (arg === 'init') {
      // A prompt cannot be submitted while this command holds the turn: send
      // it from a timer, which runs once the hook has answered.
      $.clock.after(0, () =>
        void askToCreate($).catch(err =>
          $.ui.log(`milestones: init failed (${err instanceof Error ? err.message : String(err)})`),
        ),
      )
      return { text: `Asking Claude to create ${FILE} from the project's plan.` }
    }
    if (arg === 'reconcile') {
      $.clock.after(0, () =>
        void askToReconcile($).catch(err =>
          $.ui.log(`milestones: reconcile failed (${err instanceof Error ? err.message : String(err)})`),
        ),
      )
      return { text: `Asking Claude to reconcile ${FILE} with git.` }
    }
    if (arg === 'setup') {
      $.clock.after(0, () =>
        void askToSetup($).catch(err =>
          $.ui.log(`milestones: setup failed (${err instanceof Error ? err.message : String(err)})`),
        ),
      )
      return { text: 'Asking Claude what the plan needs from you: decisions, accounts, keys (names only), sign-offs.' }
    }
    if (arg === 'lanes') {
      $.clock.after(0, () =>
        void askForLanes($).catch(err =>
          $.ui.log(`milestones: lanes failed (${err instanceof Error ? err.message : String(err)})`),
        ),
      )
      return { text: 'Asking Claude to propose parallel lanes for the current stage.' }
    }
    await refreshDoc($, true)
    soon($, 'git')
    const isPlaced = await openPane($)
    const d = await read($, doc)
    let summary: string
    if (d?.kind === 'ok') {
      const t = totals(d.data)
      const { stage, item } = d.data.labels
      summary = `${t.milestonesDone}/${d.data.milestones.length} ${plural(stage)} done, ${t.tickets.done}/${t.tickets.total} ${plural(item)} done.`
      const mine = forYou(d.data, (await read($, gateChecks)) ?? {}).length
      if (mine > 0) summary += ` ${mine} ${mine === 1 ? 'thing waits' : 'things wait'} on you.`
    } else if (d?.kind === 'invalid') {
      summary = `${FILE} does not parse: ${d.error}`
    } else {
      summary = `No ${FILE} here yet. Run /milestones init to create it from the plan.`
    }
    return { text: isPlaced ? `Roadmap pane opened. ${summary}` : summary }
  }).catch(() => ({ text: 'milestones: the command failed; the debug log has the reason.' }))

  // ---------------------------------------- what the session does, live

  on('tool.call', async ($, e, next) => {
    // For a git command that makes commits, HEAD before it runs, to see what landed.
    const command0 = String(e.tool) === 'Bash' ? String((e as unknown as { command?: unknown }).command ?? '') : ''
    const headBefore = movesHead(command0) ? await gitOut($, ['rev-parse', 'HEAD']).catch(() => undefined) : undefined
    // For an edit of the file, what it said before, to see whether a gated stage just started.
    const tool0 = String(e.tool)
    const path0 = (e as unknown as { file_path?: unknown }).file_path
    const docBefore =
      (tool0 === 'Edit' || tool0 === 'Write' || tool0 === 'MultiEdit') && typeof path0 === 'string' && path0.endsWith(FILE)
        ? await read($, doc).catch(() => null)
        : null
    const ran = await next(e)
    let reminder: string | undefined
    try {
      if (ran.deny !== undefined) return ran
      const tool = String(e.tool)
      const args = e as unknown as Record<string, unknown>
      const isMainLoop = e.agentId === undefined
      if (tool === 'Edit' || tool === 'Write' || tool === 'MultiEdit') {
        const filePath = typeof args.file_path === 'string' ? args.file_path : ''
        if (filePath.endsWith(FILE) && ran.isError !== true) {
          const said = [await noteReminder($, filePath), await strayReminder($, filePath), await readyReminder($, docBefore)]
          const all = said.filter((r): r is string => r !== undefined)
          if (all.length > 0) reminder = all.join('\n\n')
        } else if (filePath.endsWith('milestones.json')) soon($, 'doc')
      } else if (tool === 'Bash') {
        const command = typeof args.command === 'string' ? args.command : ''
        const kind = testKind(command)
        const record =
          ran.isError !== true && typeof ran.result === 'object' && ran.result !== null
            ? (ran.result as { backgroundTaskId?: unknown; interrupted?: unknown; returnCodeInterpretation?: unknown })
            : undefined
        const output = ran.text ?? ''
        // Moved to the background (timeout, Ctrl+B, a message to deliver): not finished.
        const isBackgrounded =
          args.run_in_background === true ||
          typeof record?.backgroundTaskId === 'string' ||
          record?.interrupted === true ||
          /\b(?:running in (?:the )?background with ID|moved to the background|backgrounded by (?:the )?user)\b/i.test(output)
        if (kind !== undefined && !isBackgrounded) {
          const run = parseTestRun(kind, command, output, ran.isError === true, await $.clock.now())
          // An errored call that never ran (refused, interrupted) says nothing about the tests.
          if (ran.isError !== true || didRun(output, run)) {
            await update($, tests, () => run)
            await refreshStatus($)
          }
        }
        // A stage's exit check: the agent ran the command the stage names as its proof.
        const d = isBackgrounded ? null : await read($, doc)
        const checked = d?.kind === 'ok' ? d.data.milestones.filter(m => m.verify !== undefined && runsVerify(command, m.verify)) : []
        if (checked.length > 0) {
          const run = parseTestRun(kind ?? 'check', command, output, ran.isError === true, await $.clock.now())
          if (ran.isError !== true || didRun(output, run)) {
            await update($, verifies, prev => {
              const nextRuns = { ...(prev ?? {}) }
              for (const m of checked) nextRuns[m.id] = run
              return nextRuns
            })
          }
        }
        // A gate's quiet check, alone or followed by ` && echo pass || echo fail`: its exit
        // status or the word it printed, never the rest of its output. A refused call has
        // no exit code, so it says nothing about the gate.
        const gateRuns =
          d?.kind === 'ok' && (ran.isError !== true || /^Exit code \d+/m.test(output))
            ? [...new Set(d.data.gates.flatMap(g => g.check ?? []))]
                .filter(c => checkProblem(c) === undefined)
                .map(c => ({ c, form: checkRunForm(command, c, roots) }))
                .filter(r => r.form !== undefined)
            : []
        if (gateRuns.length > 0) {
          const at = await $.clock.now()
          // grep and test exiting 1 come back as a success with an interpretation ("No matches
          // found", "Condition is false"): for a check run alone, that is a failure.
          const exitOk = ran.isError !== true && typeof record?.returnCodeInterpretation !== 'string'
          const word = checkWord(output)
          const results = gateRuns.flatMap(({ c, form }) => {
            const isOk = form === 'word' ? word : exitOk
            return isOk === undefined ? [] : [{ key: checkKey(c), isOk }]
          })
          if (results.length > 0) {
            await update($, gateChecks, prev => {
              const nextChecks: Record<string, GateCheck> = { ...(prev ?? {}) }
              for (const r of results) nextChecks[r.key] = { isOk: r.isOk, at }
              return nextChecks
            })
            await refreshStatus($)
          }
        }
        if (headBefore !== undefined && ran.isError !== true) reminder = await nudgeFor($, headBefore)
        if (/\bgit\b/.test(command)) {
          // A commit or `git rm --cached` can change whether a worktree's copy is tracked.
          trackedCache.clear()
          soon($, 'git')
          soon($, 'doc')
        }
        if (command.includes('milestones.json')) soon($, 'doc')
      } else if (isMainLoop && (tool === 'TodoWrite' || tool === 'TaskCreate' || tool === 'TaskUpdate' || /(?:^|__)update_plan$/.test(tool))) {
        // A subagent keeps a list of its own; the pane follows the main loop's.
        const at = await $.clock.now()
        const result = ran.isError === true ? undefined : ran.result
        await update($, plan, prev => applyPlanInput(prev ?? null, tool, args, at, result))
      } else if (isMainLoop && /(?:^|__)wrap_up$/.test(tool)) {
        const at = await $.clock.now()
        await update($, plan, prev => finishPlan(prev ?? null, at))
      }
    } catch {
      // Watching must never break a tool call.
    }
    // The reminder rides after the command's result, which only the model reads.
    if (reminder !== undefined && ran.deny === undefined && ran.isError !== true) {
      return { ...ran, context: [...(ran.context ?? []), reminder] }
    }
    return ran
  }).catch(($, e, next) => next(e)) // a failure here passes the call through, run once

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) {
      try {
        const at = await $.clock.now()
        await update($, plan, prev => stopPlan(prev ?? null, at))
      } catch {
        // the pane keeps the list as it was
      }
    }
    return next(e)
  })

  // ---------------------------------------------------------- the pane

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const d = await read($, doc)
    const g = await read($, git)
    const t = await read($, tests)
    const p = await read($, plan)
    const open = await read($, expanded)
    const fullIds = await read($, details)
    await read($, minute)
    const now = await $.clock.now()
    const width = Math.max(20, e.props.bodyColumns)

    const project = (d?.root ?? roots[0] ?? '').split('/').filter(Boolean).at(-1) ?? 'project'

    const gitLine =
      g === null
        ? undefined
        : `⎇ ${g.branch}${g.changed > 0 ? ` · ${g.changed} changed` : g.changed === 0 ? ' · clean' : ''}`

    // The last test run: the command gives way first, then its age.
    const testTail = (() => {
      if (t === null) return ''
      const lead = 3 + cells(t.kind) + cells(testSummary(t))
      const age = ` · ${ago(now - t.at)} ago`
      const room = width - lead - cells(age) - 3
      if (room >= 8) return ` · ${clip(t.command, room)}${age}`
      return lead + cells(age) <= width ? age : ''
    })()

    const header = (
      <Box flexDirection="column">
        <Text weight="semibold">{clip(project, width)}</Text>
        {gitLine !== undefined && <Text dimColor>{clip(gitLine, width)}</Text>}
        {t !== null && (
          <Text>
            <Text color={t.isOk ? 'success' : 'error'}>
              {t.isOk ? '✓' : '✗'} {t.kind}
            </Text>{' '}
            {clip(testSummary(t), Math.max(4, width - cells(t.kind) - 3))}
            <Text dimColor>{testTail}</Text>
          </Text>
        )}
      </Box>
    )

    let nowSection = null
    if (p !== null && p.steps.length > 0) {
      const stepNow = p.steps.find(s => s.status === 'in_progress')
      const stepNext = p.steps.find(s => s.status === 'pending')
      const doneCount = p.steps.filter(s => s.status === 'completed').length
      const room = Math.max(10, width - 14)
      const age = ` · ${ago(now - p.at)} ago`
      if (p.isFinished) {
        nowSection = <Text dimColor>{clip(`Last task list: ${doneCount}/${p.steps.length} steps${age}`, width)}</Text>
      } else if (p.isStopped) {
        const lead = `Stopped at ${doneCount}/${p.steps.length}`
        const stepRoom = width - cells(lead) - 2 - cells(age)
        nowSection = (
          <Text dimColor>
            {stepNow !== undefined && stepRoom >= 8
              ? `${lead}: ${clip(stepNow.content, stepRoom)}${age}`
              : clip(`${lead}${age}`, width)}
          </Text>
        )
      } else if (stepNow !== undefined) {
        nowSection = (
          <Text>
            <Text color="claude" weight="semibold">
              Now
            </Text>{' '}
            {clip(stepNow.content, room)}{' '}
            <Text dimColor>
              {doneCount + 1}/{p.steps.length}
            </Text>
          </Text>
        )
      } else if (stepNext !== undefined) {
        nowSection = (
          <Text dimColor>
            {width - 6 - cells(` · ${doneCount}/${p.steps.length} done`) >= 8
              ? `Next: ${clip(stepNext.content, width - 6 - cells(` · ${doneCount}/${p.steps.length} done`))} · ${doneCount}/${p.steps.length} done`
              : clip(`Next: ${stepNext.content}`, width)}
          </Text>
        )
      }
    }

    if (d === null || d.kind === 'missing') {
      return (
        <Box flexDirection="column" gap={1}>
          {header}
          {nowSection}
          <Text dimColor>
            No {FILE} in this project yet. It records the progress of the project's roadmap, taken from
            git; Claude can write it from the plan document, which stays untouched.
          </Text>
          <Box flexDirection="row">
            <Button key="create" variant="primary" onPress={() => askToCreate($)}>
              Create from the plan
            </Button>
          </Box>
        </Box>
      )
    }

    if (d.kind === 'invalid') {
      return (
        <Box flexDirection="column" gap={1}>
          {header}
          {nowSection}
          <Text color="error">
            {FILE} does not parse: {d.error}
          </Text>
          <Box flexDirection="row">
            <Button key="fix" onPress={() => askToFix($, d)}>
              Ask Claude to fix it
            </Button>
          </Box>
        </Box>
      )
    }

    const data = d.data
    const ev = await read($, evidence)
    const runs = (await read($, verifies)) ?? {}
    const cur = currentMilestone(data)
    const openIds = open ?? (cur !== undefined ? [cur.id] : [])
    const all = totals(data)
    const checks = fileChecks(data, ev)
    const { stage, item } = data.labels
    const baseName = ev?.base ?? 'the base branch'
    // A gate title's trailing reference, "(ADR-003)", gives way where room is short.
    const stripRef = (s: string) => s.replace(/\s*\([^)]*\)$/, '')

    // What waits on the user, and the one thing to do next.
    const gateRuns = (await read($, gateChecks)) ?? {}
    const mine = forYou(data, gateRuns)
    const nx = nextForYou(data, gateRuns)
    const nextRow = (() => {
      if (nx === undefined) {
        return data.you !== undefined ? <Text dimColor>{clip('Nothing waits on you', width)}</Text> : null
      }
      const lead = width < 22 ? 'You:' : 'Next for you:'
      let stageTail = nx.stage !== undefined ? ` · ${nx.stage}` : ''
      let leftTail = nx.left > 1 ? ` · ${nx.left} left` : ''
      let itemText = nx.item
      const fits = () => cells(lead) + 1 + cells(itemText) + cells(stageTail) + cells(leftTail) <= width
      if (!fits()) leftTail = ''
      if (!fits()) stageTail = ''
      if (!fits() && !nx.isQuestions) itemText = stripRef(itemText)
      itemText = clip(itemText, Math.max(8, width - cells(lead) - 1 - cells(stageTail) - cells(leftTail)))
      return (
        <Text>
          <Text weight="semibold" color="warning">
            {lead}
          </Text>{' '}
          {itemText}
          <Text dimColor>
            {stageTail}
            {leftTail}
          </Text>
        </Text>
      )
    })()

    // A done ticket's mark says what git found: ✓ on the base branch, ✓? nothing
    // to check, ✓! named commits that are not on it (or not in the repo).
    const ticketMark = (tk: Ticket) => {
      const c = checkTicket(tk, ev)
      if (c === 'no-evidence' || c === 'unknown-sha') return <Text color="warning">✓?</Text>
      if (c === 'not-landed') return <Text color="error">✓!</Text>
      return <Text color={statusColor(tk.status)}>{glyph(tk.status)}</Text>
    }
    const ticketWhy = (tk: Ticket) => {
      const c = checkTicket(tk, ev)
      if (c === 'no-evidence') return 'no evidence'
      if (c === 'not-landed') return `not on ${baseName}`
      if (c === 'unknown-sha') return 'commit not in this repo'
      return undefined
    }

    // One row per ticket, up to three for a stage's note and two for its exit:
    // the pane is read at a glance. "Show full notes" on a stage lifts every
    // clip in it. Rows are counted as the text wraps, at spaces.
    const inner = width - 2
    const ticketLine = (tk: Ticket, isFull: boolean) => {
      const check = checkTicket(tk, ev)
      const markLength = check === 'no-evidence' || check === 'unknown-sha' || check === 'not-landed' ? 2 : 1
      const whyAll = ticketWhy(tk)
      const tagAll = tk.status === 'review' || tk.status === 'blocked' ? ` (${statusLabel(tk.status)})` : ''
      const lead = markLength + 1 + cells(tk.id) + 1
      const fixedOf = (why: string | undefined, tag: string) => lead + (why !== undefined ? cells(why) + 3 : 0) + cells(tag)
      // The title keeps 8 cells: the reason gives way first, then the tag. The
      // mark still tells, and Checks names the ticket.
      let why = whyAll
      let tag = tagAll
      if (!isFull && inner - fixedOf(why, tag) < 8) why = undefined
      if (!isFull && inner - fixedOf(why, tag) < 8) tag = ''
      const fixed = fixedOf(why, tag)
      const title = isFull ? tk.title : clip(tk.title, Math.max(4, inner - fixed))
      const left = inner - fixed - cells(title) - 3
      const note = tk.note === undefined ? undefined : oneLine(tk.note)
      // Beside the title when it fits, or enough of it to read; a blocked
      // ticket's reason gets its own row.
      const fitsWhole = note !== undefined && cells(note) <= left
      const inline =
        note !== undefined && !isFull && (fitsWhole || (left >= 32 && tk.status !== 'blocked')) ? clip(note, left) : undefined
      const below =
        note === undefined || inline !== undefined
          ? undefined
          : isFull
            ? tk.note
            : tk.status === 'blocked'
              ? clip(note, inner - markLength - 1)
              : undefined
      const isClipped =
        title !== tk.title ||
        why !== whyAll ||
        tag !== tagAll ||
        (note !== undefined && inline !== note && below !== note && below !== tk.note)
      return { why, tag, title, inline, below, markLength, isClipped }
    }

    // A gate check as Claude last ran it this session; the pane never runs one.
    const checkTail = (c: string) => {
      const problem = checkProblem(c)
      if (problem !== undefined) return problem === 'not a quiet shape' ? problem : `not a quiet shape: ${problem}`
      const r = gateRuns[checkKey(c)]
      if (r === undefined) return 'not run this session'
      return `${r.isOk ? '✓' : 'failed'} ${ago(now - r.at)} ago`
    }

    const row = (m: Milestone) => {
      const status: Status = milestoneStatus(m)
      const { status: _marked, ...unmarked } = m
      const derived = milestoneStatus(unmarked)
      const c = countTickets(m.tickets)
      const isCurrent = m.id === cur?.id
      const isOpen = openIds.includes(m.id)
      const isFull = (fullIds ?? []).includes(m.id)
      const held = gatesHolding(data, m.id)
      const settled = data.gates.filter(g => g.status !== 'open' && g.holds.includes(m.id))
      let blocked = c.blocked > 0 && status !== 'blocked' ? ` ⊘${c.blocked}` : ''
      let gated = held.length > 0 ? ` ⧗${held.length}` : ''
      const verify = runs[m.id]
      // The bar gives way before the title gets under 8 cells.
      const count = c.total > 0 ? `${c.done}/${c.total}` : statusLabel(status)
      const withBar = c.total > 0 ? `${bar(c.done, c.total, 8)} ${count}` : count
      const roomBeside = (r: string) => width - cells(m.id) - cells(r) - cells(blocked) - cells(gated) - 7
      const right = roomBeside(withBar) >= 8 ? withBar : count
      // Then the ⊘ and ⧗ counts, which Checks and "Waiting on" list anyway.
      if (roomBeside(right) < 4) {
        blocked = ''
        gated = ''
      }
      const titleRoom = Math.max(4, roomBeside(right))
      const title = isFull ? m.title : clip(m.title, titleRoom)
      // A note within the limit is clipped at its end; a log that outgrew it shows its newest part.
      const note =
        m.note === undefined ? undefined : isFull ? m.note : clipRows(m.note, inner, 3, isLongNote(m.note))
      const exit = m.exit !== undefined ? `Exit: ${m.exit}` : undefined
      const exitShown = exit === undefined ? undefined : isFull ? exit : clipRows(exit, inner, 2)
      // One gate: its title and owner on a row. Several: one row naming them.
      const gate = held.length === 1 ? held[0] : undefined
      const gateOwner = gate?.owner !== undefined && inner - 11 - cells(gate.owner) - 3 >= 16 ? ` · ${gate.owner}` : ''
      const gateTitle = gate === undefined ? '' : isFull ? gate.title : clip(gate.title, Math.max(1, inner - 11 - cells(gateOwner)))
      const foldText =
        held.length > 1 ? `⧗ waits on ${held.length} gates: ${held.map(g => stripRef(g.title)).join(', ')}` : undefined
      const gateFold = foldText === undefined ? undefined : clip(foldText, inner)
      // The exit check: the command gives way first, then the result's age;
      // the result takes a row of its own when even that is too wide.
      const resultFull =
        verify === undefined
          ? '· not run this session'
          : `${verify.isOk ? '✓' : '✗'} ${testSummary(verify)} · ${ago(now - verify.at)} ago`
      const resultShort = verify === undefined ? '· not run' : `${verify.isOk ? '✓' : '✗'} ${testSummary(verify)}`
      const verifyResult = isFull || inner - 13 - cells(resultFull) >= 8 ? resultFull : resultShort
      const isVerifySplit = !isFull && inner - 13 - cells(verifyResult) < 8
      const verifyShown =
        m.verify === undefined
          ? undefined
          : isFull
            ? m.verify
            : clip(m.verify, isVerifySplit ? inner - 12 : inner - 13 - cells(verifyResult))
      const isBranchOnBase = m.branch !== undefined && (ev?.branchesOnBase ?? []).includes(m.branch)
      const branchTail = isBranchOnBase ? ` · on ${baseName}` : ''
      const branchShown =
        m.branch === undefined ? undefined : isFull ? m.branch : clip(m.branch, Math.max(4, inner - 2 - cells(branchTail)))
      const estimate = m.estimate !== undefined ? `Estimate: ${m.estimate}` : undefined
      const estimateShown = estimate === undefined || isFull ? estimate : clip(estimate, inner)
      const lines = m.tickets.map(tk => ({ tk, line: ticketLine(tk, isFull) }))
      const isClipped =
        title !== m.title ||
        (m.note !== undefined && note !== oneLine(m.note)) ||
        (exit !== undefined && exitShown !== oneLine(exit)) ||
        (foldText !== undefined &&
          (gateFold !== foldText || held.some(g => g.owner !== undefined || stripRef(g.title) !== g.title))) ||
        (gate !== undefined && (gateTitle !== gate.title || (gate.owner !== undefined && gateOwner === ''))) ||
        held.some(g => g.note !== undefined || g.question !== undefined || g.answer !== undefined || (g.check ?? []).length > 0) ||
        settled.some(g => g.note !== undefined || g.answer !== undefined) ||
        verifyShown !== m.verify ||
        (verify !== undefined && verifyResult !== resultFull) ||
        branchShown !== m.branch ||
        estimateShown !== estimate ||
        lines.some(l => l.line.isClipped)
      return (
        <Box flexDirection="column">
          <Button key={`m:${m.id}`} plain onPress={() => toggle($, m.id, cur?.id)}>
            <Text color={statusColor(status)}>{glyph(status)}</Text>{' '}
            <Text weight={isCurrent ? 'semibold' : 'regular'}>
              {m.id} {title}
            </Text>{' '}
            <Text dimColor>{right}</Text>
            {blocked !== '' && <Text color="error">{blocked}</Text>}
            {gated !== '' && <Text color="warning">{gated}</Text>}
          </Button>
          {isOpen && (
            <Box flexDirection="column" paddingLeft={2}>
              {note !== undefined && <Text>{note}</Text>}
              {/* Several gates fold into one row here; "Waiting on" and the full view list each. */}
              {isFull ? (
                held.map(g => (
                  <Box flexDirection="column">
                    <Text color="warning">
                      ⧗ waits on {g.title}
                      {g.owner !== undefined ? <Text dimColor> · {g.owner}</Text> : null}
                    </Text>
                    {g.question !== undefined && g.answer === undefined && (
                      <Box paddingLeft={2}>
                        <Text dimColor>? {g.question}</Text>
                      </Box>
                    )}
                    {g.answer !== undefined && (
                      <Box paddingLeft={2}>
                        <Text dimColor>decided: {g.answer}</Text>
                      </Box>
                    )}
                    {(g.check ?? []).map(c => (
                      <Box paddingLeft={2}>
                        <Text dimColor>
                          check: {c} · {checkTail(c)}
                        </Text>
                      </Box>
                    ))}
                    {g.note !== undefined && (
                      <Box paddingLeft={2}>
                        <Text dimColor>{g.note}</Text>
                      </Box>
                    )}
                  </Box>
                ))
              ) : gate !== undefined ? (
                <Text color="warning">
                  ⧗ waits on {gateTitle}
                  {gateOwner !== '' ? <Text dimColor>{gateOwner}</Text> : null}
                </Text>
              ) : gateFold !== undefined ? (
                <Text color="warning">{gateFold}</Text>
              ) : null}
              {isFull &&
                settled.map(g => (
                  <Box flexDirection="column">
                    <Text dimColor>
                      {g.status === 'met' ? '✓' : '–'} {g.title}
                      {g.answer !== undefined ? `: ${g.answer}` : ''} · {g.status}
                      {g.owner !== undefined ? ` · ${g.owner}` : ''}
                    </Text>
                    {g.note !== undefined && (
                      <Box paddingLeft={2}>
                        <Text dimColor>{g.note}</Text>
                      </Box>
                    )}
                  </Box>
                ))}
              {lines.map(({ tk, line }) => (
                <Box flexDirection="column">
                  <Text>
                    {ticketMark(tk)} {tk.id} {line.title}
                    {line.why !== undefined && (
                      <Text color={line.why === 'no evidence' ? 'warning' : 'error'}> ({line.why})</Text>
                    )}
                    {line.tag !== '' && <Text color={statusColor(tk.status)}>{line.tag}</Text>}
                    {line.inline !== undefined && <Text dimColor> · {line.inline}</Text>}
                  </Text>
                  {line.below !== undefined && (
                    <Box paddingLeft={line.markLength + 1}>
                      <Text dimColor>{line.below}</Text>
                    </Box>
                  )}
                </Box>
              ))}
              {m.tickets.length === 0 && <Text dimColor>No {plural(item)} listed.</Text>}
              {m.status !== undefined && c.total > 0 && m.status !== derived && (
                <Text dimColor>Marked {statusLabel(m.status)}</Text>
              )}
              {branchShown !== undefined && (
                <Text dimColor>
                  ⎇ {branchShown}
                  {branchTail}
                </Text>
              )}
              {exitShown !== undefined && <Text dimColor>{exitShown}</Text>}
              {verifyShown !== undefined && (
                <Text>
                  <Text dimColor>Exit check: {verifyShown}</Text>
                  {!isVerifySplit && ' '}
                  {!isVerifySplit &&
                    (verify === undefined ? (
                      <Text dimColor>{verifyResult}</Text>
                    ) : (
                      <Text color={verify.isOk ? 'success' : 'error'}>{verifyResult}</Text>
                    ))}
                </Text>
              )}
              {verifyShown !== undefined && isVerifySplit && (
                <Box paddingLeft={2}>
                  {verify === undefined ? (
                    <Text dimColor>{clip(verifyResult, inner - 2)}</Text>
                  ) : (
                    <Text color={verify.isOk ? 'success' : 'error'}>{clip(verifyResult, inner - 2)}</Text>
                  )}
                </Box>
              )}
              {estimateShown !== undefined && <Text dimColor>{estimateShown}</Text>}
              {(isFull || isClipped) && (
                <Button key={`n:${m.id}`} plain onPress={() => toggleFull($, m.id)}>
                  <Text color="suggestion">{isFull ? 'Show less' : 'Show full notes'}</Text>
                </Button>
              )}
            </Box>
          )}
        </Box>
      )
    }

    const openGates = data.gates.filter(g => g.status === 'open')
    // Once the file says who the user is, their gates are listed apart from everyone else's.
    const isSplit = data.you !== undefined || data.gates.some(g => isYours(data, g))
    const others = isSplit ? openGates.filter(g => !isYours(data, g)) : openGates
    // What every listed gate shares is said once, in the heading.
    const sharedOf = (list: Gate[], values: (string | undefined)[]) =>
      list.length > 1 && values.every(v => v !== undefined && v === values[0]) ? values[0] : undefined
    const holdsOf = (g: Gate) => (g.holds.length > 0 ? g.holds.join(', ') : undefined)
    const gateShared = {
      owner: sharedOf(others, others.map(g => g.owner)),
      holds: sharedOf(others, others.map(holdsOf)),
    }
    const mineHolds = sharedOf(mine, mine.map(holdsOf))
    const order = new Map(data.milestones.map((m, i) => [m.id, i]))
    const firstHeld = (g: Gate) => Math.min(...g.holds.map(h => order.get(h) ?? Number.MAX_SAFE_INTEGER), Number.MAX_SAFE_INTEGER)
    const answers = data.gates
      .map((g, i) => ({ g, i }))
      .filter(({ g }) => g.answer !== undefined)
      .sort((a, b) => firstHeld(a.g) - firstHeld(b.g) || a.i - b.i)
      .map(({ g }) => g.answer)
    const decidedText = answers.length > 0 ? clipRows(`Decided: ${answers.join(' · ')}`, width, 2) : undefined
    const hasQuestions = mine.some(g => g.status === 'open' && g.question !== undefined && g.answer === undefined)
    const nextStage = cur === undefined ? undefined : data.milestones[data.milestones.indexOf(cur) + 1]
    const canCheck = data.gates.some(
      g => isYours(data, g) && (g.check ?? []).length > 0 && g.holds.some(h => h === cur?.id || h === nextStage?.id),
    )
    const yourRow = (g: Gate) => {
      const st = gateState(g, gateRuns)
      const isQuestion = g.status === 'open' && g.question !== undefined && g.answer === undefined
      const mark = isQuestion ? (
        <Text color="warning">?</Text>
      ) : st?.isOk === false ? (
        <Text color="error">✗</Text>
      ) : (
        <Text color="warning">⧗</Text>
      )
      // The title keeps 16 cells: holds give way first, then the check, then the decision.
      let decided = g.status === 'open' && g.answer !== undefined ? ` · decided: ${g.answer}` : ''
      let checked = st === undefined ? '' : st.isOk ? ` · ✓ ${ago(now - st.at)} ago` : ` · failed ${ago(now - st.at)} ago`
      let holds = mineHolds === undefined && g.holds.length > 0 ? ` · holds ${g.holds.join(', ')}` : ''
      const room = () => width - 2 - cells(decided) - cells(checked) - cells(holds)
      if (room() < 16) holds = ''
      if (room() < 16) checked = ''
      if (room() < 16) decided = ''
      return (
        <Text>
          {mark} {clip(g.title, Math.max(8, room()))}
          <Text dimColor>
            {decided}
            {checked}
            {holds}
          </Text>
        </Text>
      )
    }
    const youHeading = clip(`Waiting on you${mineHolds !== undefined ? ` · holds ${mineHolds}` : ''}`, width)
    const othersLead = isSplit ? 'Waiting on others' : 'Waiting on'
    const since = ev?.sinceCheckpoint ?? null
    const isStale = since !== null && since >= STALE_AFTER
    const hasProblems =
      checks.noEvidence.length + checks.notLanded.length + checks.unknownSha.length + checks.blockedWithoutReason.length > 0
    const longNotes = checks.longNotes
    // The totals keep to one row; what is in review or blocked takes a second when needed.
    const reviewText = all.tickets.review > 0 ? `${all.tickets.review} in review` : ''
    const blockedText = all.tickets.blocked > 0 ? `${all.tickets.blocked} blocked` : ''
    const totalsText = `${all.milestonesDone}/${data.milestones.length} ${plural(stage)} · ${all.tickets.done}/${all.tickets.total} ${plural(item)} done`
    const isTotalsSplit =
      cells(totalsText) + (reviewText !== '' ? cells(reviewText) + 3 : 0) + (blockedText !== '' ? cells(blockedText) + 3 : 0) > width
    // Narrower still, stages and tickets take a row each.
    const isTotalsNarrow = cells(totalsText) > width
    const waitingHeading = clip(
      `${othersLead}${gateShared.owner !== undefined ? ` · ${gateShared.owner}` : ''}${gateShared.holds !== undefined ? ` · holds ${gateShared.holds}` : ''}`,
      width,
    )
    const firstLong = longNotes[0]
    const longNoteLine =
      longNotes.length === 1 && firstLong !== undefined
        ? firstLong.reason === 'line break'
          ? `✎ ${firstLong.id}'s note has a line break`
          : `✎ ${firstLong.id}'s note ${longNoteText(firstLong)}, past one line`
        : `✎ ${longNotes.length} notes run past one line: ${longNotes.map(n => n.id).join(', ')}`
    const staleLine =
      cells(`⟳ ${since} commits since the file was last reconciled with git`) <= width
        ? `⟳ ${since} commits since the file was last reconciled with git`
        : `⟳ ${since} commits since the last reconcile`

    return (
      <Box flexDirection="column" gap={1}>
        {header}
        {nowSection !== null && nextRow !== null ? (
          <Box flexDirection="column">
            {nowSection}
            {nextRow}
          </Box>
        ) : (
          (nowSection ?? nextRow)
        )}
        <Box flexDirection="column">
          {isTotalsNarrow && (
            <Text>
              <Text weight="semibold">
                {all.milestonesDone}/{data.milestones.length}
              </Text>{' '}
              {plural(stage)}
            </Text>
          )}
          <Text>
            {!isTotalsNarrow && (
              <Text weight="semibold">
                {all.milestonesDone}/{data.milestones.length}
              </Text>
            )}
            {!isTotalsNarrow && ` ${plural(stage)} · `}
            <Text weight="semibold">
              {all.tickets.done}/{all.tickets.total}
            </Text>{' '}
            {plural(item)} done
            {!isTotalsSplit && reviewText !== '' && <Text color="suggestion"> · {reviewText}</Text>}
            {!isTotalsSplit && blockedText !== '' && <Text color="error"> · {blockedText}</Text>}
          </Text>
          {isTotalsSplit && (reviewText !== '' || blockedText !== '') && (
            <Text>
              {reviewText !== '' && <Text color="suggestion">{reviewText}</Text>}
              {reviewText !== '' && blockedText !== '' && cells(`${reviewText} · ${blockedText}`) <= width && ' · '}
              {blockedText !== '' && cells(`${reviewText} · ${blockedText}`) <= width && (
                <Text color="error">{blockedText}</Text>
              )}
            </Text>
          )}
          {isTotalsSplit && reviewText !== '' && blockedText !== '' && cells(`${reviewText} · ${blockedText}`) > width && (
            <Text color="error">{blockedText}</Text>
          )}
        </Box>
        <Box flexDirection="column">{data.milestones.map(row)}</Box>
        {mine.length > 0 && (
          <Box flexDirection="column">
            <Text>
              <Text weight="semibold">{youHeading.slice(0, 14)}</Text>
              <Text dimColor>{youHeading.slice(14)}</Text>
            </Text>
            {mine.map(yourRow)}
            {(hasQuestions || canCheck) && (
              <Box flexDirection={width < 34 ? 'column' : 'row'} gap={width < 34 ? 0 : 1}>
                {hasQuestions && (
                  <Button key="answer" onPress={() => askToSetup($)}>
                    Answer questions
                  </Button>
                )}
                {canCheck && (
                  <Button key="ready" onPress={() => askForReadiness($)}>
                    Check readiness
                  </Button>
                )}
              </Box>
            )}
          </Box>
        )}
        {others.length > 0 && (
          <Box flexDirection="column">
            <Text>
              <Text weight="semibold">{waitingHeading.slice(0, othersLead.length)}</Text>
              <Text dimColor>{waitingHeading.slice(othersLead.length)}</Text>
            </Text>
            {others.map(g => {
              // The title keeps 16 cells: where the row is short, holds give way, then the owner.
              let holds = gateShared.holds === undefined && g.holds.length > 0 ? ` · holds ${g.holds.join(', ')}` : ''
              let owner = gateShared.owner === undefined && g.owner !== undefined ? ` · ${g.owner}` : ''
              if (width - 2 - cells(owner) - cells(holds) < 16) holds = ''
              if (width - 2 - cells(owner) - cells(holds) < 16) owner = ''
              return (
                <Text>
                  <Text color="warning">⧗</Text> {clip(g.title, Math.max(8, width - 2 - cells(owner) - cells(holds)))}
                  <Text dimColor>
                    {owner}
                    {holds}
                  </Text>
                </Text>
              )
            })}
            {!isSplit && (
              <Text dimColor>{clip('Setup asks which of these are yours.', width)}</Text>
            )}
            {!isSplit && (
              <Box flexDirection="row">
                <Button key="setup" onPress={() => askToSetup($)}>
                  Set up
                </Button>
              </Box>
            )}
          </Box>
        )}
        {decidedText !== undefined && <Text dimColor>{decidedText}</Text>}
        {(hasProblems || isStale || longNotes.length > 0 || checks.loudChecks.length > 0 || d.stray !== undefined) && (
          <Box flexDirection="column">
            <Text weight="semibold">Checks</Text>
            {checks.notLanded.length > 0 && (
              <Text color="error">
                {clip(`✓! ${checks.notLanded.length} done but not on ${baseName}: ${checks.notLanded.join(', ')}`, width)}
              </Text>
            )}
            {checks.unknownSha.length > 0 && (
              <Text color="warning">
                {clip(`✓? ${checks.unknownSha.length} name commits git cannot find: ${checks.unknownSha.join(', ')}`, width)}
              </Text>
            )}
            {checks.noEvidence.length > 0 && (
              <Text color="warning">
                {clip(`✓? ${checks.noEvidence.length} done with no evidence: ${checks.noEvidence.join(', ')}`, width)}
              </Text>
            )}
            {checks.blockedWithoutReason.length > 0 && (
              <Text color="warning">
                {clip(`⊘ ${checks.blockedWithoutReason.length} blocked with no reason: ${checks.blockedWithoutReason.join(', ')}`, width)}
              </Text>
            )}
            {isStale && (
              <Text color="warning">{clip(staleLine, width)}</Text>
            )}
            {longNotes.length > 0 && (
              <Text color="warning">{clip(longNoteLine, width)}</Text>
            )}
            {checks.loudChecks.length > 0 && (
              <Text color="warning">
                {clip(
                  checks.loudChecks.length === 1
                    ? `⚠ ${checks.loudChecks[0]?.id}'s check is not a quiet shape${checks.loudChecks[0]?.reason === 'not a quiet shape' ? '' : `: ${checks.loudChecks[0]?.reason}`}`
                    : `⚠ ${checks.loudChecks.length} gate checks are not quiet shapes: ${checks.loudChecks.map(l => l.id).join(', ')}`,
                  width,
                )}
              </Text>
            )}
            {d.stray !== undefined && (
              <Text color="warning">{clip(`⚠ this worktree's own copy of the progress file is not read: ${d.stray}`, width)}</Text>
            )}
            <Box flexDirection="row" gap={1}>
              {(hasProblems || isStale) && (
                <Button key="reconcile" onPress={() => askToReconcile($)}>
                  Reconcile with git
                </Button>
              )}
              {longNotes.length > 0 && (
                <Button key="shorten" onPress={() => askToShorten($)}>
                  Shorten long notes
                </Button>
              )}
            </Box>
          </Box>
        )}
        <Box flexDirection="column">
          {d.warnings.length > 0 && (
            <Text color="warning">
              {d.warnings.length} warning{d.warnings.length === 1 ? '' : 's'}:{' '}
              {clip(d.warnings.join('; '), width * 2)}
            </Text>
          )}
          {ev?.base !== undefined && checks.verified > 0 && (
            <Text dimColor>
              {clip(`${checks.verified} done ${checks.verified === 1 ? 'claim' : 'claims'} checked against ${ev.base}`, width)}
            </Text>
          )}
          {data.checkpoint === undefined && (
            <Text dimColor>
              {cells('No checkpoint yet: reconcile once to start counting commits since.') <= width
                ? 'No checkpoint yet: reconcile once to start counting commits since.'
                : clip('No checkpoint yet: reconcile once.', width)}
            </Text>
          )}
          <Text dimColor>
            {clip(`${shownPath(d)}${data.updated !== undefined ? ` · updated ${data.updated}` : ''}`, width)}
          </Text>
          {data.source !== undefined && <Text dimColor>{clip(`plan: ${data.source}`, width)}</Text>}
        </Box>
      </Box>
    )
  })
}
