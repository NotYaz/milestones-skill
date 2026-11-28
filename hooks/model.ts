// Pure helpers: no `$`, so the tests can call them directly.
import type {
  CheckProblem,
  EvidenceState,
  Gate,
  GateCheck,
  Labels,
  Milestone,
  MilestonesFile,
  Plan,
  PlanStep,
  Status,
  TestKind,
  TestRun,
  Ticket,
} from '../types'

export const FILE = '.claude/milestones.json'

const STATUS_ALIASES: Record<string, Status> = {
  todo: 'todo',
  'to do': 'todo',
  pending: 'todo',
  'not started': 'todo',
  planned: 'todo',
  in_progress: 'in_progress',
  'in progress': 'in_progress',
  'in-progress': 'in_progress',
  inprogress: 'in_progress',
  wip: 'in_progress',
  doing: 'in_progress',
  started: 'in_progress',
  review: 'review',
  'in review': 'review',
  in_review: 'review',
  'awaiting review': 'review',
  'ready for review': 'review',
  done: 'done',
  complete: 'done',
  completed: 'done',
  merged: 'done',
  shipped: 'done',
  blocked: 'blocked',
  'on hold': 'blocked',
}

/** Reads a status as written; `undefined` when absent or unknown. */
export function toStatus(raw: unknown): Status | undefined {
  if (typeof raw !== 'string') return undefined
  return STATUS_ALIASES[raw.trim().toLowerCase()]
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

const text = (v: unknown): string | undefined =>
  typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined

/** A list of strings, or one string, as a list; anything else as none. */
const strings = (v: unknown): string[] =>
  (Array.isArray(v) ? v : [v]).map(text).filter((x): x is string => x !== undefined)

// C0 and C1 control characters except \t and \n: a cloned repo's file cannot move
// the cursor, open links or recolour the terminal through the pane.
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g

export function stripControl(s: string): string {
  return s.replace(CONTROL, '')
}

const gateText = (v: unknown): string | undefined => {
  const t = text(v)
  if (t === undefined) return undefined
  const s = stripControl(t).trim()
  return s === '' ? undefined : s
}

/** What the pane shows in place of gate text that looks like a secret value. */
export const HIDDEN = '(hidden: looks like a secret value)'

const SECRET_SHAPES = [
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}/,
  /\bgithub_pat_\w{20,}/,
  /\b(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]{10,}/,
  /(?<![\w/-])sk-(?=[\w-]*\d)[\w-]{20,}/,
  /\bre_(?=\w*\d)\w{16,}/,
  /\bnpm_[A-Za-z0-9]{30,}/,
  /\bglpat-[\w-]{20,}/,
  /\bxox[abposr]-[A-Za-z0-9-]{10,}/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\beyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{10,}/,
  /\bFlyV1 \S{20,}/,
  // NAME=value: a value with a digit and no spaces, not a word like "generated".
  /\b[A-Z][A-Z0-9_]*(?:KEY|TOKEN|SECRET|PASSWORD|PASSWD|PWD)\s*[=:]\s*(?=[^\s,;]*\d)[^\s,;]{8,}/,
  /\bpass(?:word|wd)\s*[=:]\s*\S{6,}/i,
  /\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@]+:[^\s/@]+@/,
]

/** Whether text carries something shaped like a credential: a token, a key, a password in a URL. */
export function looksSecret(s: string): boolean {
  return SECRET_SHAPES.some(re => re.test(s))
}

/** An environment variable's name, never its value. */
export function isSecretName(s: string): boolean {
  return /^[A-Z][A-Z0-9_]{0,63}$/.test(s) && !looksSecret(s)
}

/** An id safe to put in text the model reads: short, no spaces, no punctuation that could start a sentence. */
export function safeId(id: string): string | undefined {
  return /^[A-Za-z0-9][A-Za-z0-9._-]{0,23}$/.test(id) ? id : undefined
}

/**
 * Checks and normalizes the parsed JSON. Lenient where it can be (unknown
 * statuses read as todo, with a warning); refuses only what it cannot draw.
 */
export function normalize(
  raw: unknown,
): { data: MilestonesFile; warnings: string[] } | { error: string } {
  if (!isRecord(raw)) return { error: 'the file is not a JSON object' }
  // `milestones` is the key; `stages` is read too, for a project that calls them that.
  const rawStages = Array.isArray(raw.milestones) ? raw.milestones : raw.stages
  if (!Array.isArray(rawStages)) {
    return { error: '"milestones" is missing or not a list' }
  }
  const warnings: string[] = []
  const milestones: Milestone[] = []
  rawStages.forEach((m, i) => {
    if (!isRecord(m)) {
      warnings.push(`milestone #${i + 1} is not an object`)
      return
    }
    const id = text(m.id) ?? `M?${i + 1}`
    if (text(m.id) === undefined) warnings.push(`milestone #${i + 1} has no id`)
    const tickets: Ticket[] = []
    const rawTickets = Array.isArray(m.tickets) ? m.tickets : []
    rawTickets.forEach((t, j) => {
      if (!isRecord(t)) {
        warnings.push(`${id}: ticket #${j + 1} is not an object`)
        return
      }
      const tid = text(t.id) ?? `#${j + 1}`
      const status = toStatus(t.status)
      if (status === undefined && t.status !== undefined) {
        warnings.push(`${tid}: unknown status "${String(t.status)}", read as todo`)
      }
      const ticket: Ticket = {
        id: tid,
        title: text(t.title) ?? '',
        status: status ?? 'todo',
        evidence: strings(t.evidence),
      }
      const note = text(t.note)
      if (note !== undefined) ticket.note = note
      tickets.push(ticket)
    })
    const milestone: Milestone = { id, title: text(m.title) ?? '', tickets }
    const status = toStatus(m.status)
    if (status !== undefined) milestone.status = status
    else if (m.status !== undefined) {
      warnings.push(`${id}: unknown status "${String(m.status)}", derived from tickets`)
    }
    const branch = text(m.branch)
    if (branch !== undefined) milestone.branch = branch
    const exit = text(m.exit)
    if (exit !== undefined) milestone.exit = exit
    const verify = text(m.verify)
    if (verify !== undefined) milestone.verify = verify
    const estimate = text(m.estimate)
    if (estimate !== undefined) milestone.estimate = estimate
    const note = text(m.note)
    if (note !== undefined) milestone.note = note
    milestones.push(milestone)
  })
  const labelsRaw = isRecord(raw.labels) ? raw.labels : {}
  const labels: Labels = {
    stage: text(labelsRaw.stage) ?? 'Milestone',
    item: text(labelsRaw.item) ?? 'Ticket',
  }
  const ids = new Set(milestones.map(m => m.id))
  const gates: Gate[] = []
  const rawGates = Array.isArray(raw.gates) ? raw.gates : []
  rawGates.forEach((g, i) => {
    if (!isRecord(g)) return
    const id = gateText(g.id) ?? `G${i + 1}`
    // Gate text reaches the pane and the user's eyes: no terminal escapes, no secret values.
    const clean = (v: unknown, field: string): string | undefined => {
      const s = gateText(v)
      if (s === undefined || !looksSecret(s)) return s
      warnings.push(`gate ${id}: ${field} looks like a secret value and is hidden; remove it from the file and rotate it`)
      return HIDDEN
    }
    const st = typeof g.status === 'string' ? g.status.trim().toLowerCase() : 'open'
    const status: Gate['status'] = st === 'met' || st === 'done' ? 'met' : st === 'waived' ? 'waived' : 'open'
    const holds = strings(g.holds)
    for (const h of holds) if (!ids.has(h)) warnings.push(`gate ${id} holds ${h}, which is not in the list`)
    const gate: Gate = { id, title: clean(g.title, 'title') ?? id, status, holds }
    const owner = clean(g.owner, 'owner')
    if (owner !== undefined) gate.owner = owner
    const note = clean(g.note, 'note')
    if (note !== undefined) gate.note = note
    const question = clean(g.question, 'question')
    if (question !== undefined) gate.question = question
    const options = strings(g.options).map(o => clean(o, 'an option')).filter((o): o is string => o !== undefined)
    if (options.length > 0) gate.options = options
    const answer = clean(g.answer, 'answer')
    if (answer !== undefined) gate.answer = answer
    const checks = strings(g.check).map(stripControl)
    const keptChecks = checks.filter(c => c.length <= 200 && !looksSecret(c))
    if (keptChecks.length < checks.length) warnings.push(`gate ${id}: a check was ignored`)
    if (keptChecks.length > 0) gate.check = keptChecks
    const names = strings(g.secrets)
    const keptNames = names.filter(isSecretName)
    const dropped = names.length - keptNames.length
    // The warning never repeats the entry: it may be the value itself.
    if (dropped > 0) {
      warnings.push(`gate ${id}: ${dropped} secrets ${dropped === 1 ? 'entry is' : 'entries are'} not a variable name and ${dropped === 1 ? 'was' : 'were'} ignored`)
    }
    if (keptNames.length > 0) gate.secrets = keptNames
    if (status === 'met' && question !== undefined && answer === undefined && note === undefined) {
      warnings.push(`gate ${id} is met with no answer`)
    }
    gates.push(gate)
  })
  const data: MilestonesFile = { version: 1, labels, gates, milestones }
  const you = strings(raw.you).map(stripControl).filter(y => y.trim() !== '')
  if (you.length > 0) data.you = you
  const base = text(raw.base)
  if (base !== undefined) data.base = base
  const checkpoint = text(raw.checkpoint)
  if (checkpoint !== undefined) data.checkpoint = checkpoint
  const source = text(raw.source)
  if (source !== undefined) data.source = source
  const updated = text(raw.updated)
  if (updated !== undefined) data.updated = updated
  const current = text(raw.current)
  if (current !== undefined) {
    if (milestones.some(m => m.id === current)) data.current = current
    else warnings.push(`"current" names ${current}, which is not in the list`)
  }
  return { data, warnings }
}

export type Counts = {
  done: number
  review: number
  inProgress: number
  blocked: number
  total: number
}

export function countTickets(tickets: readonly Ticket[]): Counts {
  const c: Counts = { done: 0, review: 0, inProgress: 0, blocked: 0, total: tickets.length }
  for (const t of tickets) {
    if (t.status === 'done') c.done += 1
    else if (t.status === 'review') c.review += 1
    else if (t.status === 'in_progress') c.inProgress += 1
    else if (t.status === 'blocked') c.blocked += 1
  }
  return c
}

/** The milestone's own status, else what its tickets say. */
export function milestoneStatus(m: Milestone): Status {
  if (m.status !== undefined) return m.status
  const c = countTickets(m.tickets)
  if (c.total === 0) return 'todo'
  if (c.done === c.total) return 'done'
  // Blocked: everything not finished or waiting on review is stuck.
  if (c.blocked > 0 && c.done + c.review + c.blocked === c.total) return 'blocked'
  if (c.done + c.review === c.total) return 'review'
  if (c.done + c.review + c.inProgress + c.blocked > 0) return 'in_progress'
  return 'todo'
}

/** The milestone named `current`, else the first that is not done. */
export function currentMilestone(data: MilestonesFile): Milestone | undefined {
  const named = data.milestones.find(m => m.id === data.current)
  return named ?? data.milestones.find(m => milestoneStatus(m) !== 'done')
}

export function totals(data: MilestonesFile): { milestonesDone: number; tickets: Counts } {
  const all = data.milestones.flatMap(m => m.tickets)
  return {
    milestonesDone: data.milestones.filter(m => milestoneStatus(m) === 'done').length,
    tickets: countTickets(all),
  }
}

export function glyph(s: Status): string {
  switch (s) {
    case 'done':
      return '✓'
    case 'review':
      return '◉'
    case 'in_progress':
      return '◐'
    case 'blocked':
      return '⊘'
    default:
      return '○'
  }
}

export function statusLabel(s: Status): string {
  return s === 'in_progress' ? 'in progress' : s
}

/** A theme key, so the colors follow the person's theme. */
export function statusColor(s: Status): 'success' | 'warning' | 'error' | 'suggestion' | 'inactive' {
  switch (s) {
    case 'done':
      return 'success'
    case 'review':
      return 'suggestion'
    case 'in_progress':
      return 'warning'
    case 'blocked':
      return 'error'
    default:
      return 'inactive'
  }
}

/** `▰▰▰▱▱`: done filled, the rest empty; `width` cells. */
export function bar(done: number, total: number, width = 10): string {
  if (total <= 0) return ''
  const filled = Math.round((Math.min(done, total) / total) * width)
  return '▰'.repeat(filled) + '▱'.repeat(width - filled)
}

export function ago(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s}s`
  const m = Math.round(s / 60)
  if (m < 60) return `${m}m`
  const h = Math.round(m / 60)
  if (h < 48) return `${h}h`
  return `${Math.round(h / 24)}d`
}

// ------------------------------------------------- text in terminal cells

const isRegional = (cp: number) => cp >= 0x1f1e6 && cp <= 0x1f1ff
const PICTOGRAPH = /\p{Extended_Pictographic}/u
const EMOJI_WIDE = /\p{Emoji_Presentation}/u

/**
 * A text split into what a reader sees as one character: a base with its
 * variation selector, skin tone, combining marks and zero-width-joined parts,
 * or a pair of regional indicators (a flag).
 */
function graphemes(s: string): string[] {
  const cps = [...s]
  const out: string[] = []
  for (let i = 0; i < cps.length; i += 1) {
    let g = cps[i] ?? ''
    if (isRegional(g.codePointAt(0) ?? 0) && isRegional(cps[i + 1]?.codePointAt(0) ?? 0)) {
      out.push(g + (cps[i + 1] ?? ''))
      i += 1
      continue
    }
    while (i + 1 < cps.length) {
      const next = cps[i + 1] ?? ''
      const cp = next.codePointAt(0) ?? 0
      const isMark =
        cp === 0xfe0f || cp === 0xfe0e || cp === 0x20e3 || (cp >= 0x1f3fb && cp <= 0x1f3ff) || (cp >= 0x0300 && cp <= 0x036f)
      if (isMark) {
        g += next
        i += 1
      } else if (cp === 0x200d && i + 2 < cps.length) {
        g += next + (cps[i + 2] ?? '')
        i += 2
      } else break
    }
    out.push(g)
  }
  return out
}

/**
 * The cells one grapheme takes in a terminal: 2 for wide East Asian scripts
 * and emoji shown as emoji, 0 for a lone joiner or mark, 1 otherwise. Close to
 * what Claude Code's own string width does, without its tables.
 */
function graphemeCells(g: string): number {
  const cp = g.codePointAt(0) ?? 0
  if (cp === 0x200d || (cp >= 0x200b && cp <= 0x200f) || (cp >= 0x0300 && cp <= 0x036f) || cp === 0xfe0f || cp === 0xfe0e)
    return 0
  if (isRegional(cp)) return 2
  if (g.includes('\ufe0e')) return 1
  const base = String.fromCodePoint(cp)
  if (g.includes('\ufe0f') && (PICTOGRAPH.test(base) || g.includes('\u20e3'))) return 2
  if (EMOJI_WIDE.test(base)) return 2
  if (
    (cp >= 0x1100 && cp <= 0x115f) ||
    (cp >= 0x2e80 && cp <= 0x303e) ||
    (cp >= 0x3041 && cp <= 0x33ff) ||
    (cp >= 0x3400 && cp <= 0x4dbf) ||
    (cp >= 0x4e00 && cp <= 0x9fff) ||
    (cp >= 0xa000 && cp <= 0xa4cf) ||
    (cp >= 0xac00 && cp <= 0xd7a3) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0xfe30 && cp <= 0xfe4f) ||
    (cp >= 0xff00 && cp <= 0xff60) ||
    (cp >= 0xffe0 && cp <= 0xffe6) ||
    (cp >= 0x20000 && cp <= 0x3fffd)
  )
    return 2
  return 1
}

/** The cells a text takes on one row. */
export function cells(s: string): number {
  let n = 0
  for (const g of graphemes(s)) n += graphemeCells(g)
  return n
}

/** The longest start of `s` that fits in `room` cells, cut between graphemes. */
function headCells(s: string, room: number): string {
  let n = 0
  let out = ''
  for (const g of graphemes(s)) {
    const w = graphemeCells(g)
    if (n + w > room) break
    n += w
    out += g
  }
  return out
}

/** `s` cut to `max` cells, with "…" in the last one when it is cut. */
export function clip(s: string, max: number): string {
  if (cells(s) <= max) return s
  if (max <= 1) return headCells(s, Math.max(0, max))
  return `${headCells(s, max - 1)}…`
}

/** A note as one line: runs of spaces and line breaks become one space. */
export function oneLine(s: string): string {
  return s.replace(/\s+/g, ' ').trim()
}

/**
 * The end of a text that is too long, in at most `max` cells. A note that
 * outgrew its line is nearly always a log someone kept appending to, so its
 * last sentences are the newest and the ones worth showing. It starts at a
 * sentence when the tail from there still fills most of the room, otherwise
 * at the first word that fits.
 */
export function clipTail(s: string, max: number): string {
  const text = oneLine(s)
  if (cells(text) <= max) return text
  if (max < 3) return '…'.slice(0, Math.max(0, max))
  const room = max - 2
  // `from`: the first index whose tail fits in room, on a character boundary.
  const parts = graphemes(text)
  let from = text.length
  let n = 0
  for (let i = parts.length - 1; i >= 0; i -= 1) {
    const g = parts[i] ?? ''
    const w = graphemeCells(g)
    if (n + w > room) break
    n += w
    from -= g.length
  }
  const starts = [...text.matchAll(/[.;!?]\s+(?=\S)/g)].map(m => (m.index ?? 0) + m[0].length)
  const sentence = starts.find(i => i >= from)
  if (sentence !== undefined && cells(text.slice(sentence)) >= (room * 2) / 3) return `… ${text.slice(sentence)}`
  // A word starting exactly at `from` fits, so the search starts one before it.
  const space = text.indexOf(' ', Math.max(0, from - 1))
  const start = space >= 0 && space < text.length - 1 ? space + 1 : from
  return `… ${text.slice(start)}`
}

/**
 * The rows a text takes in a column `width` cells wide, wrapped the way the
 * terminal pane wraps it (Ink: wrap-ansi with trim off and hard breaks): at
 * spaces, keeping the space, so a row that ends exactly full pushes the next
 * word's space onto the next row; a word wider than the row is broken.
 */
export function wrappedRows(text: string, width: number): number {
  if (width <= 0) return Number.POSITIVE_INFINITY
  let rows = 1
  let col = 0
  for (const [i, word] of text.split(' ').entries()) {
    const w = cells(word)
    if (i > 0) {
      if (col >= width) {
        rows += 1
        col = 0
      }
      col += 1
    }
    if (w > width) {
      const breaksHere = 1 + Math.floor((w - (width - col) - 1) / width)
      const breaksNext = Math.floor((w - 1) / width)
      if (breaksNext < breaksHere) {
        rows += 1
        col = 0
      }
      // Fill the row, then carry on to new ones.
      const chars = graphemes(word)
      for (const [k, ch] of chars.entries()) {
        const cw = graphemeCells(ch)
        if (col + cw > width) {
          rows += 1
          col = 0
        }
        col += cw
        if (col === width && k < chars.length - 1) {
          rows += 1
          col = 0
        }
      }
      continue
    }
    if (col + w > width && col > 0 && w > 0) {
      rows += 1
      col = 0
    }
    col += w
  }
  return rows
}

/**
 * The longest clip of `text` that wraps to at most `rows` rows. `fromEnd`
 * keeps the end (clipTail) instead of the start.
 */
export function clipRows(text: string, width: number, rows: number, fromEnd = false): string {
  const line = oneLine(text)
  const cut = (max: number) => (fromEnd ? clipTail(line, max) : clip(line, max))
  let max = Math.min(cells(line), Math.max(1, width) * rows)
  let shown = cut(max)
  while (max > 1 && wrappedRows(shown, width) > rows) {
    max -= 1
    shown = cut(max)
  }
  return shown
}

/** Characters as a reader counts them: an emoji is one. */
export function textLength(s: string): number {
  return [...s].length
}

/**
 * A note longer than this is no longer one line of where things stand. A
 * note with a line break is past one line whatever its length.
 */
export const NOTE_MAX = 200

/** Why a note is past one line: too long, or broken over lines. */
export function longNoteReason(note: string | undefined): 'length' | 'line break' | undefined {
  if (note === undefined) return undefined
  const text = note.trim()
  // Too long is the bigger problem: joining its lines would not fix it.
  if (textLength(text) > NOTE_MAX) return 'length'
  return /\n/.test(text) ? 'line break' : undefined
}

export function isLongNote(note: string | undefined): boolean {
  return longNoteReason(note) !== undefined
}

/** How the pane and the reminder name a long note's problem. */
export function longNoteText(n: { length: number; reason: 'length' | 'line break' }): string {
  return n.reason === 'line break' ? 'has a line break' : `runs ${n.length} characters`
}

// ------------------------------------------------- evidence, checked by git

/**
 * The commit SHAs a ticket names as evidence: 7 to 40 hex characters with at
 * least one digit, so words like "defaced" are not read as commits. A file
 * written before `evidence` existed kept them in `note`, so a note is read
 * when `evidence` names none; otherwise a note's SHA only explains its state.
 */
export function evidenceShas(t: Ticket): string[] {
  const shasIn = (texts: string[]) => {
    const found = new Set<string>()
    for (const s of texts) {
      for (const m of s.matchAll(/\b[0-9a-f]{7,40}\b/gi)) {
        const sha = (m[0] ?? '').toLowerCase()
        if (/\d/.test(sha)) found.add(sha)
      }
    }
    return [...found]
  }
  const fromEvidence = shasIn(t.evidence)
  return fromEvidence.length > 0 ? fromEvidence : shasIn([t.note ?? ''])
}

/** Every SHA the file names on tickets in review or done: what the pane asks git about. */
export function claimedShas(data: MilestonesFile): string[] {
  const all = new Set<string>()
  for (const m of data.milestones) {
    for (const t of m.tickets) {
      if (t.status === 'done' || t.status === 'review') for (const sha of evidenceShas(t)) all.add(sha)
    }
  }
  return [...all]
}

/**
 * How well git backs a ticket's status:
 * - `verified`: done, and a commit it names is on the base branch;
 * - `not-landed`: done, but the commits it names are not on the base branch;
 * - `unknown-sha`: done, and git knows none of the commits it names;
 * - `no-evidence`: done with nothing to check (no SHA; a PR or a note alone is not checked);
 * - `undefined`: not done, or git has not been asked yet.
 */
export type TicketCheck = 'verified' | 'not-landed' | 'unknown-sha' | 'no-evidence'

export function checkTicket(t: Ticket, ev: EvidenceState | null): TicketCheck | undefined {
  if (t.status !== 'done') return undefined
  const shas = evidenceShas(t)
  if (shas.length === 0) return t.evidence.length > 0 ? undefined : 'no-evidence'
  if (ev === null || ev.base === undefined) return undefined
  const places = shas.map(s => ev.shas[s]).filter((p): p is NonNullable<typeof p> => p !== undefined)
  if (places.length === 0) return undefined
  if (places.includes('base')) return 'verified'
  if (places.includes('other')) return 'not-landed'
  return 'unknown-sha'
}

export type FileChecks = {
  verified: number
  noEvidence: string[]
  notLanded: string[]
  unknownSha: string[]
  blockedWithoutReason: string[]
  /**
   * Stages and tickets whose note runs past one line (isLongNote), with its
   * length. A gate's note is the record of a decision and may run longer.
   */
  longNotes: { id: string; length: number; reason: 'length' | 'line break' }[]
  /** Gates with a check that is not a quiet shape: shown to the user, never run unasked. */
  loudChecks: { id: string; reason: CheckProblem }[]
}

/** The claims git or the file itself contradicts, by ticket id. */
export function fileChecks(data: MilestonesFile, ev: EvidenceState | null): FileChecks {
  const out: FileChecks = {
    verified: 0,
    noEvidence: [],
    notLanded: [],
    unknownSha: [],
    blockedWithoutReason: [],
    longNotes: [],
    loudChecks: [],
  }
  for (const g of data.gates) {
    const reason = (g.check ?? []).map(checkProblem).find((p): p is CheckProblem => p !== undefined)
    if (reason !== undefined) out.loudChecks.push({ id: g.id, reason })
  }
  const noteLength = (id: string, note: string | undefined) => {
    const reason = longNoteReason(note)
    if (note !== undefined && reason !== undefined) out.longNotes.push({ id, length: textLength(note.trim()), reason })
  }
  for (const m of data.milestones) {
    noteLength(m.id, m.note)
    for (const t of m.tickets) {
      noteLength(t.id, t.note)
      const c = checkTicket(t, ev)
      if (c === 'verified') out.verified += 1
      else if (c === 'no-evidence') out.noEvidence.push(t.id)
      else if (c === 'not-landed') out.notLanded.push(t.id)
      else if (c === 'unknown-sha') out.unknownSha.push(t.id)
      if (t.status === 'blocked' && t.note === undefined && t.evidence.length === 0) out.blockedWithoutReason.push(t.id)
    }
  }
  return out
}

/** Open gates that hold a stage back. */
export function gatesHolding(data: MilestonesFile, stageId: string): Gate[] {
  return data.gates.filter(g => g.status === 'open' && g.holds.includes(stageId))
}

// ------------------------------------------- setup: what waits on the user

/** Whether the gate is the user's: owner `you` or `me`, or one of the names in `you`. */
export function isYours(data: MilestonesFile, g: Gate): boolean {
  const owner = g.owner?.trim().toLowerCase()
  if (owner === undefined || owner === '') return false
  if (owner === 'you' || owner === 'me') return true
  return (data.you ?? []).some(y => y.trim().toLowerCase() === owner)
}

/** A command as a key: trimmed, inner whitespace collapsed. */
export function checkKey(command: string): string {
  return command.trim().replace(/\s+/g, ' ')
}

/**
 * The gate's checks as Claude last ran them this session: failed if any failed,
 * passed if all ran and passed, undefined if any has not run (or it has none).
 */
export function gateState(g: Gate, runs: Readonly<Record<string, GateCheck>>): GateCheck | undefined {
  const checks = g.check ?? []
  if (checks.length === 0) return undefined
  const found = checks.map(c => runs[checkKey(c)])
  const at = Math.max(0, ...found.map(r => r?.at ?? 0))
  if (found.some(r => r?.isOk === false)) return { isOk: false, at }
  if (found.every(r => r?.isOk === true)) return { isOk: true, at }
  return undefined
}

const isOpenQuestion = (g: Gate) => g.status === 'open' && g.question !== undefined && g.answer === undefined

/**
 * What waits on the user: their open gates, and met ones whose check failed this
 * session. By the earliest stage held, then questions, then failed checks, then the rest.
 */
export function forYou(data: MilestonesFile, runs: Readonly<Record<string, GateCheck>>): Gate[] {
  const order = new Map(data.milestones.map((m, i) => [m.id, i]))
  const stageOf = (g: Gate) => Math.min(...g.holds.map(h => order.get(h) ?? Number.MAX_SAFE_INTEGER), Number.MAX_SAFE_INTEGER)
  const group = (g: Gate) => (isOpenQuestion(g) ? 0 : gateState(g, runs)?.isOk === false ? 1 : 2)
  return data.gates
    .map((g, i) => ({ g, i }))
    .filter(({ g }) => isYours(data, g) && (g.status === 'open' || (g.status === 'met' && gateState(g, runs)?.isOk === false)))
    .sort((a, b) => stageOf(a.g) - stageOf(b.g) || group(a.g) - group(b.g) || a.i - b.i)
    .map(({ g }) => g)
}

/** The one thing to show as next for the user, and how many are theirs in all. */
export function nextForYou(
  data: MilestonesFile,
  runs: Readonly<Record<string, GateCheck>>,
): { item: string; isQuestions: boolean; stage?: string; left: number } | undefined {
  const mine = forYou(data, runs)
  const first = mine[0]
  if (first === undefined) return undefined
  const order = new Map(data.milestones.map((m, i) => [m.id, i]))
  const earliest = (g: Gate) => [...g.holds].filter(h => order.has(h)).sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0))[0]
  const stage = earliest(first)
  if (isOpenQuestion(first)) {
    const k = mine.filter(g => isOpenQuestion(g) && earliest(g) === stage).length
    const out = { item: `Answer ${k} question${k === 1 ? '' : 's'}`, isQuestions: true, left: mine.length }
    return stage === undefined ? out : { ...out, stage }
  }
  const out = { item: first.title, isQuestions: false, left: mine.length }
  return stage === undefined ? out : { ...out, stage }
}

// The shapes of a quiet check: one command that prints no secret and changes nothing.
// No argument may start with `-`: `dig +short -f.env` reads .env as a batch file.
const PATH_ARG = String.raw`[\w./][\w./-]*`
const VAR_NAME = '[A-Z][A-Z0-9_]{0,63}'
const IDENTITY = new Set([
  'gh auth status',
  'glab auth status',
  'fly auth whoami',
  'flyctl auth whoami',
  'vercel whoami',
  'wrangler whoami',
  'netlify status',
  'railway whoami',
  'heroku auth:whoami',
  'doctl account get',
])
const QUIET = [
  /^command -v [\w.][\w.-]*$/,
  /^docker info --format '\{\{\.ServerVersion\}\}'$/,
  new RegExp(`^test -[defs] ${PATH_ARG}$`),
  new RegExp(`^git check-ignore -q ${PATH_ARG}$`),
  new RegExp(`^grep -q '\\^${VAR_NAME}=\\.' ${PATH_ARG}$`),
  new RegExp(
    `^(?:gh (?:secret|variable) list|fly(?:ctl)? secrets list|wrangler secret list|vercel env ls)` +
      `(?: (?:-a|--app|-e|--env|-R|--repo) ${PATH_ARG}| production| preview| development)* \\| grep -qw ${VAR_NAME}$`,
  ),
  // dig exits 0 for a name that does not resolve: the grep makes an empty answer fail.
  /^dig \+short [a-z0-9][a-z0-9.-]*\.[a-z0-9.-]*[a-z0-9] \| grep -q \.$/,
]

// One line of plain printable ASCII: a line break or a tab would let two commands pass as one.
const isOneLine = (command: string) => !/[^\x20-\x7e]/.test(command.trim())

/** Undefined when the command is a quiet check Claude may run unasked; otherwise why not. */
export function checkProblem(command: string): CheckProblem | undefined {
  const c = checkKey(command)
  if (isOneLine(command) && c.length <= 200 && (IDENTITY.has(c) || QUIET.some(re => re.test(c)))) return undefined
  if (/\b(?:curl|wget|nc|ncat|ssh|scp|rsync|ftp)\b/.test(c)) return 'sends data out'
  if (/\|\s*(?:sh|bash|zsh|node|python3?)\b|\b(?:npx|bunx|uvx|dlx|eval|source|exec)\b|^(?:sh|bash|zsh|node|python3?|perl|ruby)\b|(?:^|\s)\.\//.test(c)) {
    return 'runs other code'
  }
  if (/\b(?:cat|head|tail|less|more|printenv|env|echo|printf|base64|strings)\b|token|--show|reveal|\bpull\b/i.test(c)) {
    return 'may print a secret'
  }
  if (/\b(?:login|logout|signup|set|create|delete|destroy|deploy|push|apply|rm|mv|chmod|sudo|install)\b|>/.test(c)) {
    return 'changes something'
  }
  return 'not a quiet shape'
}

/**
 * What Claude adds after a quiet check so its result shows. Most checks print
 * nothing, and one that exits 1 can reach the model as "(Bash completed with no
 * output)", exactly like a pass: the word is the result, for Claude and the pane.
 */
export const CHECK_WORDS = ' && echo pass || echo fail'

/**
 * How a shell command Claude ran runs this check: `word` when followed by
 * CHECK_WORDS (the word printed is the result), `exact` when alone (its exit
 * status is), undefined when it is not this check. A leading `cd <dir> && ` is
 * allowed only for a directory in `dirs` (the session's root, the main
 * checkout's), written plainly or quoted.
 */
export function checkRunForm(command: string, check: string, dirs: readonly string[] = []): 'word' | 'exact' | undefined {
  if (!isOneLine(command) || !isOneLine(check)) return undefined
  const want = checkKey(check)
  const formOf = (ran: string) => (ran === want ? 'exact' : ran === checkKey(want + CHECK_WORDS) ? 'word' : undefined)
  const ran = checkKey(command)
  const bare = formOf(ran)
  if (bare !== undefined) return bare
  const m = /^cd (?:"([^"$`]*)"|'([^']*)'|([\w./~-]+)) && (.*)$/.exec(ran)
  if (m === null) return undefined
  const dir = (m[1] ?? m[2] ?? m[3] ?? '').replace(/\/+$/, '')
  return dirs.some(d => d.replace(/\/+$/, '') === dir) ? formOf(m[4] ?? '') : undefined
}

/** Whether a shell command Claude ran is this check, alone or followed by CHECK_WORDS. */
export function runsCheck(command: string, check: string, dirs: readonly string[] = []): boolean {
  return checkRunForm(command, check, dirs) !== undefined
}

/**
 * The result a check run with CHECK_WORDS printed: its last line that is exactly
 * `pass` or `fail` (a note such as "Shell cwd was reset" may follow it), or
 * undefined when it printed neither.
 */
export function checkWord(output: string): boolean | undefined {
  const word = output
    .split('\n')
    .map(l => l.trim())
    .filter(l => l === 'pass' || l === 'fail')
    .at(-1)
  return word === undefined ? undefined : word === 'pass'
}

/** "Milestone" → "milestones", "Wave" → "waves", "Phase" → "phases". */
export function plural(noun: string): string {
  const n = noun.toLowerCase()
  if (/(?:s|x|z|ch|sh)$/.test(n)) return `${n}es`
  if (/[^aeiou]y$/.test(n)) return `${n.slice(0, -1)}ies`
  return `${n}s`
}

/** Commits since the checkpoint at which the pane asks for a reconcile. */
export const STALE_AFTER = 5

/**
 * Stages other than `current` with work in flight: a ticket in progress or in
 * review, or the stage's own status saying so. A stage whose derived status is
 * "in progress" only because some tickets are done and the rest wait (todo,
 * blocked) is stalled, not active.
 */
export function activeStages(data: MilestonesFile, current: Milestone | undefined): Milestone[] {
  return data.milestones.filter(m => {
    if (m === current) return false
    if (m.status !== undefined) return m.status === 'in_progress' || m.status === 'review'
    const c = countTickets(m.tickets)
    return c.inProgress + c.review > 0
  })
}

/** Stages named in the status line before the rest become "+N". */
const ACTIVE_SHOWN = 3
/**
 * Cells the status line keeps to. The desktop footer shares its row with the
 * model's name and fits about 44 to 55 characters, depending on the window.
 */
export const STATUS_ROOM = 50

/**
 * The session's status line: `◐ M2 3/9 · 2 review ⊘1 · ⟳12 · M3 M4 active`.
 * The current stage's done count alone hides what is moving: tickets in review,
 * and work going on in other stages. `⧗N for you` counts the gates waiting on
 * the user (forYou). What a narrow footer may cut comes last: other stages, then
 * a passing test result (which the pane also shows). Past STATUS_ROOM the
 * passing result is left out, the stage list becomes a count, and then the
 * count goes too; `⧗N for you` shortens to `⧗N` before it is left out.
 */
export function statusLine(
  data: MilestonesFile,
  ev: EvidenceState | null,
  tests: TestRun | null,
  runs: Readonly<Record<string, GateCheck>> | null = null,
): string | undefined {
  const parts: string[] = []
  const cur = currentMilestone(data)
  if (cur) {
    const c = countTickets(cur.tickets)
    const blocked = c.blocked > 0 ? ` ⊘${c.blocked}` : ''
    const head = `${glyph(milestoneStatus(cur))} ${cur.id}${c.total > 0 ? ` ${c.done}/${c.total}` : ''}`
    if (c.review > 0) parts.push(head, `${c.review} review${blocked}`)
    else parts.push(`${head}${blocked}`)
  }
  const notLanded = fileChecks(data, ev).notLanded.length
  if (notLanded > 0) parts.push(`${notLanded} done not on ${ev?.base ?? 'base'}`)
  const since = ev?.sinceCheckpoint ?? null
  // The pane says it in words ("⟳ N commits since the checkpoint"), with a Reconcile button.
  if (since !== null && since >= STALE_AFTER) parts.push(`⟳${since}`)
  // A failing run is never the part left out.
  const result = tests ? `${tests.kind} ${tests.isOk ? '✓' : '✗'}` : undefined
  if (tests?.isOk === false && result !== undefined) parts.push(result)

  const fits = (extra: string[]) => cells([...parts, ...extra].join(' · ')) <= STATUS_ROOM
  // What waits on the user comes before the other stages, which give way to it.
  const mine = forYou(data, runs ?? {}).length
  if (mine > 0) {
    const full = `⧗${mine} for you`
    if (fits([full])) parts.push(full)
    else if (fits([`⧗${mine}`])) parts.push(`⧗${mine}`)
  }
  const active = activeStages(data, cur)
  if (active.length > 0) {
    const ids = active.slice(0, ACTIVE_SHOWN).map(m => m.id)
    // Ids with spaces ("Wave 2") need commas to read apart.
    const list = ids.join(ids.some(id => /\s/.test(id)) ? ', ' : ' ')
    const more = active.length > ACTIVE_SHOWN ? ` +${active.length - ACTIVE_SHOWN}` : ''
    const named = `${list}${more} active`
    const counted = `+${active.length} active`
    if (fits([named])) parts.push(named)
    else if (fits([counted])) parts.push(counted)
  }
  if (tests?.isOk === true && result !== undefined && fits([result])) parts.push(result)
  return parts.length > 0 ? parts.join(' · ') : undefined
}

/** Whether a shell command runs a stage's verify command. */
export function runsVerify(command: string, verify: string): boolean {
  const norm = (s: string) => s.trim().replace(/\s+/g, ' ')
  const v = norm(verify)
  return v !== '' && norm(command).includes(v)
}

// ------------------------------------------- a nudge when commits cite tickets

/** Git commands that make commits land on HEAD (not checkout or reset, which only move it). */
const MOVES_HEAD = /\bgit\b(?:\s+-[cC]\s+\S+|\s+--?[\w-]+(?:=\S+)?)*\s+(?:commit|merge|cherry-pick|pull|rebase|am|revert)\b/

export function movesHead(command: string): boolean {
  return MOVES_HEAD.test(command)
}

export type NewCommit = { sha: string; text: string }

/** Reads `git log --format=%h%x1f%s%n%b%x1e` output into commits. */
export function parseCommits(out: string): NewCommit[] {
  return out
    .split('\x1e')
    .map(rec => rec.trim())
    .filter(rec => rec !== '')
    .map(rec => {
      const [sha = '', text = ''] = rec.split('\x1f')
      return { sha: sha.trim(), text: text.trim() }
    })
    .filter(c => c.sha !== '')
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The ticket ids of the file that a commit's message names, branch-name spellings included ("abc-17-report"). */
export function citedTickets(data: MilestonesFile, text: string): string[] {
  const ids = new Set(data.milestones.flatMap(m => m.tickets.map(t => t.id)))
  return [...ids].filter(id => new RegExp(`(?<![A-Za-z0-9])${escapeRe(id)}(?![A-Za-z0-9])`, 'i').test(text))
}

export type Nudge = { text: string; keys: string[] }

/**
 * A short reminder for the model when commits it just made cite tickets whose
 * recorded status may now be behind: a ticket not done gets one per status,
 * and one more when its work lands on the base branch. `seen` holds the keys
 * already nudged this session, so forty commits on one ticket nudge once.
 */
export function commitNudge(input: {
  data: MilestonesFile
  path: string
  commits: NewCommit[]
  isOnBase: boolean
  base: string
  since: number | null
  seen: ReadonlySet<string>
  /** The session runs in a git worktree: a lane may leave the file to its coordinator. */
  inWorktree?: boolean
}): Nudge | undefined {
  const { data, path, commits, isOnBase, base, since, seen } = input
  // An id can sit under two stages (a later stage extending a ticket): take
  // the entry still open, in the current stage first, and name its stage.
  const entries = new Map<string, { t: Ticket; stage: string }[]>()
  for (const m of data.milestones) {
    for (const t of m.tickets) entries.set(t.id, [...(entries.get(t.id) ?? []), { t, stage: m.id }])
  }
  const cur = currentMilestone(data)?.id
  const pick = (id: string) => {
    const all = entries.get(id) ?? []
    return (
      all.find(e => e.t.status !== 'done' && e.stage === cur) ?? all.find(e => e.t.status !== 'done') ?? all[0]
    )
  }
  const lines: string[] = []
  const keys: string[] = []
  for (const id of new Set(commits.flatMap(c => citedTickets(data, c.text)))) {
    const entry = pick(id)
    if (entry === undefined || entry.t.status === 'done') continue
    const t = entry.t
    const isShared = (entries.get(id) ?? []).length > 1
    const key = `${id}${isShared ? `@${entry.stage}` : ''}:${t.status}${isOnBase ? ':base' : ''}`
    if (seen.has(key)) continue
    const shas = commits.filter(c => citedTickets(data, c.text).includes(id)).map(c => c.sha)
    const where = isOnBase ? `on ${base}` : 'on this branch'
    const hint = isOnBase
      ? 'landed on the base branch: done if its acceptance holds, with that SHA as evidence'
      : t.status === 'todo'
        ? 'work has started: in_progress'
        : 'new work: in_progress, or review once complete'
    const label = isShared ? `${id} in ${entry.stage}` : id
    lines.push(`- ${label} (${t.status}): ${shas.slice(0, 3).join(', ')} ${where}; ${hint}`)
    keys.push(key)
    if (lines.length >= 6) break
  }
  if (lines.length === 0) return undefined
  const behind = since !== null && since >= STALE_AFTER ? ` The file is also ${since} commits behind its checkpoint.` : ''
  return {
    keys,
    text: [
      `[roadmap] These commits cite tickets whose status in ${path} may now be behind:`,
      ...lines,
      `Update it with the milestones:roadmap skill if the status moved; leave it if it still holds.${behind}${input.inWorktree === true ? LANE_DEFERS : ''}`,
    ].join('\n'),
  }
}

// ------------------------------------------------- which commands are runs

/** Package-manager subcommands that never run tests. */
const PM_NON_RUNS = new Set([
  'install', 'i', 'ci', 'add', 'remove', 'rm', 'uninstall', 'un', 'update', 'up', 'upgrade',
  'why', 'ls', 'list', 'll', 'view', 'info', 'show', 'outdated', 'audit', 'config', 'init',
  'create', 'publish', 'pack', 'link', 'unlink', 'prune', 'dedupe', 'store', 'cache', 'help',
  'version', 'licenses', 'import', 'patch', 'setup', 'env', 'root', 'bin',
])
/** Flags of npm/pnpm/yarn/bun that take the next word as their value. */
const PM_VALUE_FLAGS = new Set(['--filter', '-F', '-C', '--dir', '--prefix', '--workspace', '--cwd', '--reporter'])
const RUNNERS = new Set(['vitest', 'jest', 'mocha', 'ava', 'pytest', 'playwright', 'tap', 'uvu'])

function testScript(name: string | undefined): TestKind | undefined {
  if (name === undefined) return undefined
  if (/^(?:test|tests|t)(?::[\w:.-]+)?$/.test(name)) return 'tests'
  if (/^(?:check|verify|ci)$/.test(name)) return 'check'
  return undefined
}

/** A runner binary and its arguments: `vitest run`, `pytest -q`, `playwright test`. */
function runnerKind(words: readonly string[]): TestKind | undefined {
  const [bin, sub] = words
  if (bin === undefined || !RUNNERS.has(bin)) return undefined
  if (words.some(w => w === '--version' || w === '-v' && bin !== 'pytest' || w === '--help' || w === '-h')) {
    return undefined
  }
  if (bin === 'playwright') return sub === 'test' ? 'tests' : undefined
  if (bin === 'vitest' && sub !== undefined && /^(?:list|init|bench)$/.test(sub)) return undefined
  return 'tests'
}

function dropLeadingFlags(words: readonly string[]): string[] {
  const i = words.findIndex(w => !w.startsWith('-'))
  return i < 0 ? [] : words.slice(i)
}

/** One simple command (no `&&`, `|` or `;`), from its first word. */
function segmentKind(segment: string): TestKind | undefined {
  // Drop `FOO=1`, `env`, `time`, `timeout 600`, `nice` before the command word.
  const words = segment.split(/\s+/).filter(w => w !== '')
  while (words.length > 0) {
    const w = words[0] ?? ''
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(w) || w === 'env' || w === 'time' || w === 'nice' || w === 'command') {
      words.shift()
    } else if (w === 'timeout' || w === 'gtimeout') {
      words.splice(0, 2)
    } else break
  }
  const [head, ...rest] = words
  if (head === undefined) return undefined
  const base = head.split('/').at(-1) ?? head

  if (base === 'npx' || base === 'bunx') return runnerKind(dropLeadingFlags(rest))
  if (base === 'python' || base === 'python3' || base === 'uv' || base === 'poetry') {
    const m = rest.indexOf('-m')
    if (m >= 0 && rest[m + 1] === 'pytest') return 'tests'
    if ((base === 'uv' || base === 'poetry') && rest[0] === 'run') return runnerKind(rest.slice(1))
    return undefined
  }
  if (base === 'cargo') return rest[0] === 'test' || (rest[0] === 'nextest' && rest[1] === 'run') ? 'tests' : undefined
  if (base === 'go') return rest[0] === 'test' ? 'tests' : undefined
  if (base === 'deno' || base === 'bun') {
    if (rest[0] === 'test') return 'tests'
    if (base === 'deno') return undefined
  }
  if (base === 'node') return rest.includes('--test') ? 'tests' : undefined
  if (base === 'make' || base === 'just') return testScript(rest.find(w => !w.startsWith('-')))
  if (base === 'turbo') {
    const words2 = rest[0] === 'run' ? rest.slice(1) : rest
    return testScript(words2.find(w => !w.startsWith('-')))
  }
  if (base === 'npm' || base === 'pnpm' || base === 'yarn' || base === 'bun') {
    // Skip flags (and the value of those that take one) to the subcommand.
    let i = 0
    while (i < rest.length) {
      const w = rest[i] ?? ''
      if (!w.startsWith('-')) break
      i += PM_VALUE_FLAGS.has(w) || (base === 'npm' && w === '-w') ? 2 : 1
    }
    const sub = rest[i]
    const after = rest.slice(i + 1)
    const firstWord = after.find(w => !w.startsWith('-'))
    if (sub === undefined || PM_NON_RUNS.has(sub)) return undefined
    if (sub === 'run' || sub === 'run-script' || sub === 'recursive') return testScript(firstWord)
    if (sub === 'exec' || sub === 'dlx' || sub === 'x') return runnerKind(dropLeadingFlags(after))
    const asScript = testScript(sub)
    if (asScript !== undefined) return asScript
    // pnpm and yarn run a binary or a script by its bare name.
    return base === 'npm' ? undefined : runnerKind([sub, ...after])
  }
  return runnerKind([base, ...rest])
}

/**
 * Whether a shell command runs a test suite (`tests`), or a check script that
 * may include one (`check`); `undefined` for anything else. Each part of a
 * chain (`&&`, `||`, `;`, `|`) is read from its own first word, so
 * `cd api && pnpm test` and `git stash && pnpm test` are runs, while
 * `pnpm add -D vitest`, `find . -name vitest.config.ts` and `grep -r jest`
 * are not.
 */
export function testKind(command: string): TestKind | undefined {
  let kind: TestKind | undefined
  // Quoted text (a commit message, a PR body) is not a command.
  const unquoted = command.replace(/'[^']*'|"(?:\\.|[^"\\])*"/g, '""')
  for (const part of unquoted.split(/&&|\|\||;|\||\n|\$\(|`/)) {
    const k = segmentKind(part.trim().replace(/^[({]\s*/, ''))
    if (k === 'tests') return 'tests'
    if (k === 'check') kind = 'check'
  }
  return kind
}

// ------------------------------------------------- what a run printed

// pnpm -r / --stream ("packages/a test: "), turbo ("@acme/a:test: "), lerna.
// The first word is a path (it has a slash, or is ".") or a scoped package, so a
// summary line like "test result: ok." or "Test Suites: 1 failed" is left whole.
const RUNNER_PREFIX = /^(?:(?:\.|[\w@.-]*\/[\w@./-]*) [\w:.-]+: |@?[\w.-]+(?:\/[\w.-]+)?:[\w.-]+(?::[\w.-]+)*: (?=\S| )|lerna (?:info|ERR!) )/gm
const ANSI = /\x1b\[[0-9;?]*[A-Za-z]/g

/** Lines a workspace runner prints when a child script failed, kept even when the exit status is lost (`| tail`). */
const FAILURE_MARKERS = [
  /ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL/,
  /\bELIFECYCLE\b/,
  /^npm (?:ERR!|error) /m,
  /^(?:\.|[\w@.-]*\/[\w@./-]*) [\w:.-]+: Failed$/m,
  /^\s*ERROR\s+run failed\b/m,
  /^\s*Failed:\s+\S/m,
]

const num = (s: string | undefined): number => (s === undefined ? 0 : Number.parseInt(s, 10))

type Counted = { passed?: number; failed?: number; skipped?: number }

function countsIn(line: string): Counted {
  const out: Counted = {}
  const p = /(\d+)\s+(?:passed|passing|pass)\b/i.exec(line)
  const f = /(\d+)\s+(?:failed|failing|fail)\b/i.exec(line)
  const s = /(\d+)\s+(?:skipped|pending|todo|ignored)\b/i.exec(line)
  if (p) out.passed = num(p[1])
  if (f) out.failed = num(f[1])
  if (s) out.skipped = num(s[1])
  return out
}

function lastMatch(text: string, re: RegExp): RegExpMatchArray | undefined {
  return [...text.matchAll(re)].at(-1)
}

/**
 * Reads a run's outcome from what the shell printed: the per-package
 * summaries of a workspace run summed (vitest `Tests  12 passed (12)`, jest
 * `Tests: 1 failed, 11 passed`), else cargo's, pytest's, mocha's or
 * node:test's; files that failed to load (`Test Files  1 failed`) and a
 * runner's own failure lines count as a failure even when a pipe hid the
 * exit status.
 */
export function parseTestRun(
  kind: TestKind,
  command: string,
  output: string,
  isError: boolean,
  at: number,
): TestRun {
  const clean = output.replace(ANSI, '').replace(RUNNER_PREFIX, '')
  let passed: number | undefined
  let failed: number | undefined
  let skipped: number | undefined
  let filesFailed: number | undefined
  const add = (c: Counted) => {
    if (c.passed !== undefined) passed = (passed ?? 0) + c.passed
    if (c.failed !== undefined) failed = (failed ?? 0) + c.failed
    if (c.skipped !== undefined) skipped = (skipped ?? 0) + c.skipped
  }

  // vitest / jest: one "Tests" line per package.
  const testsLines = [...clean.matchAll(/^[\s│|>]*Tests:?\s+(.*\d.*)$/gm)].map(m => m[1] ?? '')
  // vitest "Test Files", jest "Test Suites:": a file that failed to load has no tests to count.
  for (const m of clean.matchAll(/^[\s│|>]*Test (?:Files|Suites:)\s+(.*\d.*)$/gm)) {
    const f = countsIn(m[1] ?? '').failed
    if (f !== undefined) filesFailed = (filesFailed ?? 0) + f
  }
  const errors = [...clean.matchAll(/^[\s│|>]*Errors\s+(\d+)\s+errors?\b/gm)].reduce(
    (n, m) => n + num(m[1]),
    0,
  )

  if (testsLines.length > 0) {
    for (const l of testsLines) add(countsIn(l))
  } else {
    const cargo = [...clean.matchAll(/^test result: .*$/gm)].map(m => m[0])
    if (cargo.length > 0) {
      for (const l of cargo) add(countsIn(l))
    } else {
      // pytest: "==== 10 passed, 2 failed in 1.2s ====", or with -q the bare line.
      const pytest =
        lastMatch(clean, /^=+ (.*\b(?:passed|failed)\b.*) =+$/gm) ??
        lastMatch(clean, /^\s*((?:\d+ \w+, )*\d+ (?:passed|failed|error|errors)\b[^\n]*?) in [\d.]+s\b/gm)
      if (pytest) add(countsIn(pytest[1] ?? ''))
      else {
        // mocha: "12 passing (34ms)", "2 failing", "1 pending"
        const passing = lastMatch(clean, /^\s*(\d+) passing\b/gm)
        const failing = lastMatch(clean, /^\s*(\d+) failing\b/gm)
        const pending = lastMatch(clean, /^\s*(\d+) pending\b/gm)
        // node:test / tap: "# pass 12", "# fail 0"
        const pass = lastMatch(clean, /^#\s*pass\s+(\d+)/gm)
        const fail = lastMatch(clean, /^#\s*fail\s+(\d+)/gm)
        if (passing ?? pass) passed = num((passing ?? pass)?.[1])
        if (failing ?? fail) failed = num((failing ?? fail)?.[1])
        if (pending) skipped = num(pending[1])
      }
    }
  }

  const hasMarker = FAILURE_MARKERS.some(re => re.test(clean))
  const run: TestRun = {
    kind,
    command: command.trim().split('\n')[0] ?? '',
    isOk:
      !isError &&
      !hasMarker &&
      (failed ?? 0) === 0 &&
      (filesFailed ?? 0) === 0 &&
      errors === 0,
    at,
  }
  if (passed !== undefined) run.passed = passed
  if (failed !== undefined) run.failed = failed
  if (skipped !== undefined) run.skipped = skipped
  if (filesFailed !== undefined && filesFailed > 0) run.filesFailed = filesFailed
  if (errors > 0) run.errors = errors
  return run
}

/**
 * Whether an errored Bash call ran at all: a non-zero exit reads `Exit code N`;
 * a refused, denied or interrupted call does not, and says nothing about the
 * tests.
 */
export function didRun(output: string, run: TestRun): boolean {
  return (
    /^Exit code \d+/m.test(output) ||
    run.passed !== undefined ||
    run.failed !== undefined ||
    run.filesFailed !== undefined
  )
}

export function testSummary(t: TestRun): string {
  const parts: string[] = []
  if (t.failed !== undefined && t.failed > 0) parts.push(`${t.failed} failed`)
  else if (t.filesFailed !== undefined) {
    parts.push(`${t.filesFailed} file${t.filesFailed === 1 ? '' : 's'} failed`)
  }
  if (t.errors !== undefined) parts.push(`${t.errors} error${t.errors === 1 ? '' : 's'}`)
  if (t.passed !== undefined) parts.push(`${t.passed} passed`)
  if (t.skipped !== undefined && t.skipped > 0) parts.push(`${t.skipped} skipped`)
  if (parts.length === 0) return t.isOk ? 'passed' : 'failed'
  return parts.join(', ')
}

// ---------------------------------------------------------- the turn's plan

const STEP_STATUSES = new Set(['pending', 'in_progress', 'completed'])

function readSteps(raw: unknown): PlanStep[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const steps: PlanStep[] = []
  for (const item of raw) {
    if (!isRecord(item)) continue
    const content = text(item.content)
    const status =
      typeof item.status === 'string' && STEP_STATUSES.has(item.status)
        ? (item.status as PlanStep['status'])
        : 'pending'
    if (content !== undefined) steps.push({ content, status })
  }
  return steps
}

function plan(source: Plan['source'], steps: PlanStep[], at: number): Plan {
  return {
    source,
    steps,
    isFinished: steps.length > 0 && steps.every(s => s.status === 'completed'),
    isStopped: false,
    at,
  }
}

/**
 * Follows the task list the main loop keeps:
 * - the desktop app's `update_plan`: a whole list, `advance`, or `done` +
 *   `start` (1-based), the last two only on a list of the turn that is running;
 * - the CLI's `TodoWrite` (a whole list);
 * - the CLI's `TaskCreate` / `TaskUpdate`, keyed by task id (`result` is the
 *   tool's record, which holds a new task's id).
 * Anything else leaves it as it was.
 */
export function applyPlanInput(
  prev: Plan | null,
  tool: string,
  args: Record<string, unknown>,
  at: number,
  result?: unknown,
): Plan | null {
  if (tool === 'TodoWrite') {
    const steps = readSteps(args.todos)
    return steps === undefined ? prev : plan('todo', steps, at)
  }
  if (tool === 'TaskCreate') {
    const task = isRecord(result) && isRecord(result.task) ? result.task : undefined
    const id = text(task?.id)
    const subject = text(args.subject) ?? text(task?.subject)
    if (id === undefined || subject === undefined) return prev
    const base = prev?.source === 'tasks' ? prev.steps : []
    return plan('tasks', [...base.filter(s => s.id !== id), { id, content: subject, status: 'pending' }], at)
  }
  if (tool === 'TaskUpdate') {
    const id = text(args.taskId)
    if (prev?.source !== 'tasks' || id === undefined) return prev
    if (args.status === 'deleted') return plan('tasks', prev.steps.filter(s => s.id !== id), at)
    const steps = prev.steps.map(s => {
      if (s.id !== id) return s
      const status =
        typeof args.status === 'string' && STEP_STATUSES.has(args.status)
          ? (args.status as PlanStep['status'])
          : s.status
      return { ...s, content: text(args.subject) ?? s.content, status }
    })
    return plan('tasks', steps, at)
  }

  const items = readSteps(args.items)
  if (items !== undefined) return plan('update_plan', items, at)
  if (prev === null || prev.source !== 'update_plan' || prev.isStopped) return prev
  const steps = prev.steps.map(s => ({ ...s }))
  if (args.advance === true) {
    const i = steps.findIndex(s => s.status === 'in_progress')
    const cur = i >= 0 ? steps[i] : undefined
    if (cur) cur.status = 'completed'
    const nextPending = steps.findIndex((s, j) => j > i && s.status === 'pending')
    const nxt = nextPending >= 0 ? steps[nextPending] : undefined
    if (nxt) nxt.status = 'in_progress'
  }
  if (Array.isArray(args.done)) {
    for (const n of args.done) {
      const s = typeof n === 'number' ? steps[n - 1] : undefined
      if (s) s.status = 'completed'
    }
  }
  if (typeof args.start === 'number') {
    const s = steps[args.start - 1]
    if (s) {
      for (const o of steps) if (o.status === 'in_progress') o.status = 'pending'
      s.status = 'in_progress'
    }
  }
  return plan('update_plan', steps, at)
}

/** The turn ended with a wrap-up: every step of its own list counts as done. */
export function finishPlan(prev: Plan | null, at: number): Plan | null {
  if (prev === null || prev.source !== 'update_plan' || prev.isStopped) return prev
  return { ...plan('update_plan', prev.steps.map(s => ({ ...s, status: 'completed' as const })), at) }
}

/**
 * The main loop's turn ended: a per-turn list left unfinished is stopped, so
 * the pane stops calling its step "Now" and a later turn's wrap-up leaves it
 * alone. A CLI task list outlives turns and stays as it is.
 */
export function stopPlan(prev: Plan | null, at: number): Plan | null {
  if (prev === null || prev.source === 'tasks' || prev.isFinished || prev.isStopped) return prev
  return { ...prev, isStopped: true, at }
}

// ----------------------------------------------------------- prompt texts

/** The skill this plugin ships, as Claude Code names a plugin's skill. */
export const SKILL = 'milestones:roadmap'

/**
 * The system-prompt section for a project that has the file: short, because it
 * rides on every request; the rules live in the skill, read when they apply.
 */
export function trackingSection(path: string, worktree?: string): string {
  const lines = [
    '# Roadmap tracking',
    '',
    `This project records the progress of its roadmap in \`${path}\`, which a pane beside the chat shows live and checks against git. Its plan document stays untouched; the file records progress only, and a status moves only on evidence (a merge for done).`,
    `Use the \`${SKILL}\` skill whenever you start, finish or block a ticket, when a merge or a scope change happens, or when the pane says the file is behind git.`,
    'A `note` says where its stage or ticket stands now, in one line: replace it when that changes, never append. The commits keep the history.',
    "Gates the user owns are theirs: ask early for what a stage needs from outside the code, never ask for a secret's value, and check the gates holding a stage before starting it.",
  ]
  // `worktree`: the session's root, when it runs in a git worktree and the file is the main checkout's.
  if (worktree !== undefined) {
    lines.push(
      `This session runs in a git worktree (\`${worktree}\`), so the progress file is the main checkout's, at the path above. Never create \`${FILE}\` in this worktree. If a coordinating session started you as a lane, do not edit the file at all: cite ticket ids in your commits and give statuses in your final report.`,
    )
  }
  return lines.join('\n')
}

/** Added to the commit reminder in a worktree, where the session may be a lane. */
const LANE_DEFERS = ' If a coordinating session started you as a lane, leave the file to it and give the status in your report.'

export function initPrompt(path: string): string {
  return [
    `Use the \`${SKILL}\` skill to adopt this project: find its plan document, leave it untouched, and write \`${path}\` with each ticket's status taken from git evidence.`,
    'Then tell me what you marked done or in review, and on what evidence.',
    'Then run setup (references/setup.md): record what the plan needs from me as gates, and ask me the open questions at the end.',
  ].join('\n')
}

/** Sent by `/milestones setup` and the pane's Set up and Answer questions buttons: fixed text, only the path interpolated. */
export function setupPrompt(path: string): string {
  return `Use the \`${SKILL}\` skill to run setup on \`${path}\` (references/setup.md). If the file does not exist yet, adopt the project first, or write a roadmap if it has no plan. Find what the stages not done need from me outside the code: decisions, accounts, sign-ins, secrets by name only, sign-offs, and the commands you will run. Skip what the repo already answers. Record each as a gate before asking, then ask me the open questions at once, in the order the stages need them, with choices. Never ask for a secret's value, do not create accounts or sign in for me, and do not change permission settings: give me the rule lines to add myself.`
}

/** Sent by the pane's Check readiness button. */
export function readinessPrompt(path: string): string {
  return `Use the \`${SKILL}\` skill to check whether the current stage of \`${path}\` and the next one are ready to start (references/setup.md, "Before a stage starts"): run each holding gate's quiet check as \`<check>${CHECK_WORDS}\` (the word it prints is the result), record what it shows, and tell me what is still mine to do. Print no secret values.`
}

/** Sent by `/milestones lanes`. */
export function lanesPrompt(path: string): string {
  return `Use the \`${SKILL}\` skill to propose finishing the current stage of \`${path}\` in parallel lanes (references/parallel.md): the lanes and their merge order, an estimate for one session and for N, where the work waits for me, the usage trade-off, and what is missing before the lanes can run without me. Start nothing and change nothing until I answer.`
}

/** The reminder after a session writes an untracked copy of the progress file inside a git worktree. */
export function strayNudge(copy: string, main: string): string {
  return `[roadmap] \`${copy}\` is a second copy of the progress file, inside this worktree; no other session reads it, and the pane reads \`${main}\`. Make the change in \`${main}\` (a lane puts it in its report instead). If you created the copy in this session, delete it; if it was already there, tell the user and let them decide.`
}

/**
 * The reminder after an edit that starts a stage some gate holds (it became
 * `current`, or its first ticket moved): check readiness before more work.
 * Once per stage per session. Ids reach the model only when safeId passes.
 */
export function readinessNudge(input: {
  before: MilestonesFile
  after: MilestonesFile
  seen: ReadonlySet<string>
}): Nudge | undefined {
  const { before, after, seen } = input
  for (const m of after.milestones) {
    const key = `ready:${m.id}`
    if (seen.has(key) || milestoneStatus(m) === 'done') continue
    const was = before.milestones.find(b => b.id === m.id)
    const isNowCurrent = after.current === m.id && before.current !== m.id
    const now = milestoneStatus(m)
    const hasStarted = was !== undefined && milestoneStatus(was) === 'todo' && (now === 'in_progress' || now === 'review')
    if (!isNowCurrent && !hasStarted) continue
    const holding = after.gates.filter(
      g => g.holds.includes(m.id) && (g.status === 'open' || (g.status === 'met' && isYours(after, g) && (g.check ?? []).length > 0)),
    )
    if (holding.length === 0) continue
    const named = holding.map(g => safeId(g.id)).filter((id): id is string => id !== undefined)
    const shown = named.slice(0, 4)
    const rest = holding.length - shown.length
    const list = shown.length > 0 ? `: ${shown.join(', ')}${rest > 0 ? `, and ${rest} more` : ''}` : ''
    const n = holding.length
    return {
      keys: [key],
      text: `[roadmap] ${safeId(m.id) ?? 'A stage'} is under way and ${n} gate${n === 1 ? ' holds' : 's hold'} it${list}. Before more work on it, check readiness with the ${SKILL} skill (references/setup.md, "Before a stage starts"): run each quiet check as \`<check>${CHECK_WORDS}\` (the word it prints is the result), record what it shows, and tell the user what is still theirs to do.`,
    }
  }
  return undefined
}

export function shortenPrompt(path: string, ids: string[]): string {
  return [
    `Use the \`${SKILL}\` skill to shorten the long notes in \`${path}\` (${ids.join(', ')}).`,
    `Rewrite each as one line, under ${NOTE_MAX} characters, saying where it stands now and what comes next. Drop the history, which the commits already record. For a ticket, a commit SHA its status rests on goes in its \`evidence\`; a stage has no \`evidence\`, so its note keeps at most the one SHA its current state names. Leave gate notes as they are. Change no status.`,
  ].join('\n')
}

/** The reminder after an edit leaves a note past one line; the model reads it. */
export function noteNudge(path: string, notes: { id: string; length: number; reason: 'length' | 'line break' }[]): string {
  const which = notes.map(n => `${n.id} (${longNoteText(n).replace(/^runs /, '')})`).join(', ')
  const isBreakOnly = notes.every(n => n.reason === 'line break')
  return [
    `[roadmap] In ${path}, the note of ${which} is now past one line.`,
    `A note says where its stage or ticket stands now, in one line under ${NOTE_MAX} characters with no line breaks: replace it rather than append to it, since the commits keep the history. ${isBreakOnly ? 'Make it one line' : `Shorten ${notes.length === 1 ? 'it' : 'them'}`} with the ${SKILL} skill; change no status.`,
  ].join('\n')
}

export function reconcilePrompt(path: string, since: number | null): string {
  const behind = since === null ? '' : ` It is ${since} commit${since === 1 ? '' : 's'} behind HEAD.`
  return `Use the \`${SKILL}\` skill to reconcile \`${path}\` with git.${behind} Move statuses only on evidence, set the new checkpoint, and tell me what changed.`
}
