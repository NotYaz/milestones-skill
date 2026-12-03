#!/usr/bin/env python3
"""Print what the milestones pane shows, as text, checked against git.

    python3 status.py [--repo DIR] [--file PATH] [--all]

Reads .claude/milestones.json (by default the main checkout's, so it works
from a git worktree too) and asks git about the commits it cites. It writes
nothing and runs only read-only git commands. Exit status: 0 when it ran
(problems included), 2 when the file is missing or does not parse, 1 for a
usage error or when the directory is not in a git repository.
"""

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import textwrap

FILE = os.path.join('.claude', 'milestones.json')
WIDTH = 100
NOTE_MAX = 200
STALE_AFTER = 5
ACTIVE_SHOWN = 3
HIDDEN = '[hidden]'
GIT_TIMEOUT = 10

STATUS_ALIASES = {
    'todo': 'todo', 'to do': 'todo', 'pending': 'todo', 'not started': 'todo', 'planned': 'todo',
    'in_progress': 'in_progress', 'in progress': 'in_progress', 'in-progress': 'in_progress',
    'inprogress': 'in_progress', 'wip': 'in_progress', 'doing': 'in_progress', 'started': 'in_progress',
    'review': 'review', 'in review': 'review', 'in_review': 'review', 'awaiting review': 'review',
    'ready for review': 'review',
    'done': 'done', 'complete': 'done', 'completed': 'done', 'merged': 'done', 'shipped': 'done',
    'blocked': 'blocked', 'on hold': 'blocked',
}
GLYPH = {'done': '✓', 'review': '◉', 'in_progress': '◐', 'blocked': '⊘', 'todo': '○'}

# ------------------------------------------------------------ text safety

# C0 and C1 control characters except tab and line feed: a cloned repo's file
# cannot move the cursor or recolour the terminal through this output.
CONTROL = re.compile('[\x00-\x08\x0b-\x1f\x7f-\x9f]')

SECRET_SHAPES = [re.compile(p, re.A | f) for p, f in [
    (r'\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}', 0),
    (r'\bgithub_pat_\w{20,}', 0),
    (r'\b(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]{10,}', 0),
    (r'(?<![\w/-])sk-(?=[\w-]*\d)[\w-]{20,}', 0),
    (r'\bre_(?=\w*\d)\w{16,}', 0),
    (r'\bnpm_[A-Za-z0-9]{30,}', 0),
    (r'\bglpat-[\w-]{20,}', 0),
    (r'\bxox[abposr]-[A-Za-z0-9-]{10,}', 0),
    (r'\bAKIA[0-9A-Z]{16}\b', 0),
    (r'-----BEGIN [A-Z ]*PRIVATE KEY-----', 0),
    (r'\beyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{10,}', 0),
    (r'\bFlyV1 \S{20,}', 0),
    # NAME=value: a value with a digit and no spaces, not a word like "generated".
    (r'\b[A-Z][A-Z0-9_]*(?:KEY|TOKEN|SECRET|PASSWORD|PASSWD|PWD)\s*[=:]\s*(?=[^\s,;]*\d)[^\s,;]{8,}', 0),
    (r'\bpass(?:word|wd)\s*[=:]\s*\S{6,}', re.I),
    (r'\b[a-z][a-z0-9+.-]*://[^\s/:@]+:[^\s/@]+@', 0),
]]


def strip_control(s):
    return CONTROL.sub('', s)


def looks_secret(s):
    return any(r.search(s) for r in SECRET_SHAPES)


def is_secret_name(s):
    return re.fullmatch(r'[A-Z][A-Z0-9_]{0,63}', s) is not None and not looks_secret(s)


def shown(s, keep_lines=False):
    """Text from the file as it may be printed: no control characters, no secret values."""
    s = strip_control(s)
    if looks_secret(s):
        return HIDDEN
    return s.strip() if keep_lines else ' '.join(s.split())


def js_string(v):
    """A JSON value as a warning quotes it."""
    return v if isinstance(v, str) else json.dumps(v, ensure_ascii=False)


# ------------------------------------------------------- reading the file

class Unreadable(Exception):
    pass


def text(v):
    return v.strip() if isinstance(v, str) and v.strip() != '' else None


def strings(v):
    return [t for t in (text(x) for x in (v if isinstance(v, list) else [v])) if t is not None]


def to_status(v):
    return STATUS_ALIASES.get(v.strip().lower()) if isinstance(v, str) else None


def gate_text(v):
    t = text(v)
    if t is None:
        return None
    s = strip_control(t).strip()
    return s or None


def normalize(raw):
    """The file as the pane reads it: lenient where it can be, with warnings."""
    if not isinstance(raw, dict):
        raise Unreadable('the file is not a JSON object')
    rows = raw.get('milestones') if isinstance(raw.get('milestones'), list) else raw.get('stages')
    if not isinstance(rows, list):
        raise Unreadable('"milestones" is missing or not a list')
    warnings = []

    def secret_field(owner, field, value):
        if value is not None and looks_secret(strip_control(value)):
            warnings.append('%s: %s looks like a secret value and is hidden; remove it from the file '
                            'and rotate it' % (shown(owner), field))

    stages = []
    for i, m in enumerate(rows):
        if not isinstance(m, dict):
            warnings.append('milestone #%d is not an object' % (i + 1))
            continue
        sid = text(m.get('id'))
        if sid is None:
            warnings.append('milestone #%d has no id' % (i + 1))
            sid = 'M?%d' % (i + 1)
        tickets = []
        for j, t in enumerate(m.get('tickets') if isinstance(m.get('tickets'), list) else []):
            if not isinstance(t, dict):
                warnings.append('%s: ticket #%d is not an object' % (shown(sid), j + 1))
                continue
            tid = text(t.get('id')) or '#%d' % (j + 1)
            status = to_status(t.get('status'))
            if status is None and 'status' in t:
                warnings.append('%s: unknown status "%s", read as todo' % (shown(tid), shown(js_string(t['status']))))
            ticket = {'id': tid, 'title': text(t.get('title')) or '', 'status': status or 'todo',
                      'evidence': strings(t.get('evidence')), 'note': text(t.get('note'))}
            for field in ('title', 'note'):
                secret_field(tid, field, ticket[field])
            tickets.append(ticket)
        stage = {'id': sid, 'title': text(m.get('title')) or '', 'status': to_status(m.get('status')),
                 'tickets': tickets}
        if stage['status'] is None and 'status' in m:
            warnings.append('%s: unknown status "%s", derived from tickets' % (shown(sid), shown(js_string(m['status']))))
        for field in ('branch', 'exit', 'verify', 'estimate', 'note'):
            stage[field] = text(m.get(field))
        for field in ('title', 'note', 'branch', 'exit', 'verify', 'estimate'):
            secret_field(sid, field, stage[field])
        stages.append(stage)

    labels = raw.get('labels') if isinstance(raw.get('labels'), dict) else {}
    data = {'labels': {'stage': shown(text(labels.get('stage')) or 'Milestone'),
                       'item': shown(text(labels.get('item')) or 'Ticket')},
            'milestones': stages, 'gates': []}
    ids = set(m['id'] for m in stages)
    for i, g in enumerate(raw.get('gates') if isinstance(raw.get('gates'), list) else []):
        if not isinstance(g, dict):
            continue
        gid = gate_text(g.get('id')) or 'G%d' % (i + 1)

        def clean(v, field):
            s = gate_text(v)
            if s is None or not looks_secret(s):
                return s
            warnings.append('gate %s: %s looks like a secret value and is hidden; remove it from the file '
                            'and rotate it' % (shown(gid), field))
            return HIDDEN

        st = g['status'].strip().lower() if isinstance(g.get('status'), str) else 'open'
        status = 'met' if st in ('met', 'done') else 'waived' if st == 'waived' else 'open'
        holds = strings(g.get('holds'))
        for h in holds:
            if h not in ids:
                warnings.append('gate %s holds %s, which is not in the list' % (shown(gid), shown(h)))
        gate = {'id': gid, 'title': clean(g.get('title'), 'title') or gid, 'status': status, 'holds': holds,
                'owner': clean(g.get('owner'), 'owner'), 'note': clean(g.get('note'), 'note'),
                'question': clean(g.get('question'), 'question'), 'answer': clean(g.get('answer'), 'answer')}
        checks = [strip_control(c) for c in strings(g.get('check'))]
        gate['check'] = [c for c in checks if len(c) <= 200 and not looks_secret(c)]
        if len(gate['check']) < len(checks):
            warnings.append('gate %s: a check was ignored' % shown(gid))
        names = strings(g.get('secrets'))
        dropped = len([n for n in names if not is_secret_name(n)])
        # The warning never repeats the entry: it may be the value itself.
        if dropped:
            warnings.append('gate %s: %d secrets %s not a variable name and %s ignored' % (
                shown(gid), dropped, 'entry is' if dropped == 1 else 'entries are', 'was' if dropped == 1 else 'were'))
        if status == 'met' and gate['question'] is not None and gate['answer'] is None and gate['note'] is None:
            warnings.append('gate %s is met with no answer' % shown(gid))
        data['gates'].append(gate)

    data['you'] = [y for y in (strip_control(y) for y in strings(raw.get('you'))) if y.strip()]
    for field in ('base', 'checkpoint', 'source', 'updated'):
        data[field] = text(raw.get(field))
    current = text(raw.get('current'))
    data['current'] = current if current in ids else None
    if current is not None and current not in ids:
        warnings.append('"current" names %s, which is not in the list' % shown(current))
    return data, warnings


# ------------------------------------------------------ what the file says

def counts(tickets):
    c = {'done': 0, 'review': 0, 'in_progress': 0, 'blocked': 0, 'todo': 0, 'total': len(tickets)}
    for t in tickets:
        c[t['status']] += 1
    return c


def stage_status(m, own=True):
    """The stage's own status, else what its tickets say."""
    if own and m['status'] is not None:
        return m['status']
    c = counts(m['tickets'])
    if c['total'] == 0:
        return 'todo'
    if c['done'] == c['total']:
        return 'done'
    # Blocked: everything not finished or waiting on review is stuck.
    if c['blocked'] > 0 and c['done'] + c['review'] + c['blocked'] == c['total']:
        return 'blocked'
    if c['done'] + c['review'] == c['total']:
        return 'review'
    if c['total'] > c['todo']:
        return 'in_progress'
    return 'todo'


def current_stage(data):
    for m in data['milestones']:
        if m['id'] == data['current']:
            return m
    return next((m for m in data['milestones'] if stage_status(m) != 'done'), None)


def active_stages(data, cur):
    """Stages other than the current one with a ticket in progress or in review, or marked so."""
    out = []
    for m in data['milestones']:
        if m is cur:
            continue
        if m['status'] is not None:
            moving = m['status'] in ('in_progress', 'review')
        else:
            c = counts(m['tickets'])
            moving = c['in_progress'] + c['review'] > 0
        if moving:
            out.append(m)
    return out


def is_yours(data, g):
    owner = (g['owner'] or '').strip().lower()
    if owner == '':
        return False
    return owner in ('you', 'me') or any(y.strip().lower() == owner for y in data['you'])


def is_question(g):
    return g['status'] == 'open' and g['question'] is not None and g['answer'] is None


def stage_order(data):
    return dict((m['id'], i) for i, m in enumerate(data['milestones']))


def for_you(data):
    """The user's open gates: by the earliest stage held, then questions, then the rest."""
    order = stage_order(data)
    big = len(order) + 1
    mine = [(i, g) for i, g in enumerate(data['gates']) if is_yours(data, g) and g['status'] == 'open']
    mine.sort(key=lambda p: (min([order.get(h, big) for h in p[1]['holds']] + [big]),
                             0 if is_question(p[1]) else 2, p[0]))
    return [g for _, g in mine]


def next_for_you(data):
    mine = for_you(data)
    if not mine:
        return None
    order = stage_order(data)

    def earliest(g):
        held = sorted((h for h in g['holds'] if h in order), key=lambda h: order[h])
        return held[0] if held else None

    first = mine[0]
    stage = earliest(first)
    if is_question(first):
        k = len([g for g in mine if is_question(g) and earliest(g) == stage])
        item = 'Answer %d question%s' % (k, '' if k == 1 else 's')
    else:
        item = shown(first['title'])
    return item, stage, len(mine)


def plural(noun):
    n = noun.lower()
    if re.search(r'(?:s|x|z|ch|sh)$', n):
        return n + 'es'
    if re.search(r'[^aeiou]y$', n):
        return n[:-1] + 'ies'
    return n + 's'


# ---------------------------------------------- evidence, checked by git

SHA = re.compile(r'\b[0-9a-f]{7,40}\b', re.I | re.A)


def shas_in(texts):
    found = []
    for s in texts:
        for m in SHA.finditer(s):
            sha = m.group(0).lower()
            if re.search(r'\d', sha) and sha not in found:
                found.append(sha)
    return found


def evidence_shas(t):
    """Hex SHAs in `evidence`; a note's only when `evidence` names none (older files kept them there)."""
    return shas_in(t['evidence']) or shas_in([t['note'] or ''])


def check_ticket(t, ev):
    """verified, not-landed, unknown-sha, no-evidence, or None (not done, or nothing git could say)."""
    if t['status'] != 'done':
        return None
    shas = evidence_shas(t)
    if not shas:
        return None if t['evidence'] else 'no-evidence'
    if ev['base'] is None:
        return None
    places = [ev['places'][s] for s in shas if s in ev['places']]
    if not places:
        return None
    if 'base' in places:
        return 'verified'
    return 'not-landed' if 'other' in places else 'unknown-sha'


def long_note(note):
    """Why a note is past one line: ('length', n), ('line break', n), or None."""
    if note is None:
        return None
    s = note.strip()
    if len(s) > NOTE_MAX:
        return 'length', len(s)
    return ('line break', len(s)) if '\n' in s else None


# The shapes of a quiet check: one command that prints no secret and changes nothing.
# No argument may start with `-`: `dig +short -f.env` reads .env as a batch file.
PATH_ARG = r'[\w./][\w./-]*'
VAR_NAME = r'[A-Z][A-Z0-9_]{0,63}'
IDENTITY = {'gh auth status', 'glab auth status', 'fly auth whoami', 'flyctl auth whoami', 'vercel whoami',
            'wrangler whoami', 'netlify status', 'railway whoami', 'heroku auth:whoami', 'doctl account get'}
QUIET = [re.compile(p, re.A) for p in [
    r'^command -v [\w.][\w.-]*$',
    r"^docker info --format '\{\{\.ServerVersion\}\}'$",
    r'^test -[defs] ' + PATH_ARG + '$',
    r'^git check-ignore -q ' + PATH_ARG + '$',
    r"^grep -q '\^" + VAR_NAME + r"=\.' " + PATH_ARG + '$',
    r'^(?:gh (?:secret|variable) list|fly(?:ctl)? secrets list|wrangler secret list|vercel env ls)'
    r'(?: (?:-a|--app|-e|--env|-R|--repo) ' + PATH_ARG + r'| production| preview| development)* \| grep -qw '
    + VAR_NAME + '$',
    # dig exits 0 for a name that does not resolve: the grep makes an empty answer fail.
    r'^dig \+short [a-z0-9][a-z0-9.-]*\.[a-z0-9.-]*[a-z0-9] \| grep -q \.$',
]]
LOUD = [(re.compile(p, re.A | f), why) for p, f, why in [
    (r'\b(?:curl|wget|nc|ncat|ssh|scp|rsync|ftp)\b', 0, 'sends data out'),
    (r'\|\s*(?:sh|bash|zsh|node|python3?)\b|\b(?:npx|bunx|uvx|dlx|eval|source|exec)\b'
     r'|^(?:sh|bash|zsh|node|python3?|perl|ruby)\b|(?:^|\s)\./', 0, 'runs other code'),
    (r'\b(?:cat|head|tail|less|more|printenv|env|echo|printf|base64|strings)\b|token|--show|reveal|\bpull\b',
     re.I, 'may print a secret'),
    (r'\b(?:login|logout|signup|set|create|delete|destroy|deploy|push|apply|rm|mv|chmod|sudo|install)\b|>',
     0, 'changes something'),
]]


def check_problem(command):
    """None when the command is a quiet check an agent may run unasked; otherwise why not."""
    c = re.sub(r'\s+', ' ', command.strip())
    one_line = re.search(r'[^\x20-\x7e]', command.strip()) is None
    if one_line and len(c) <= 200 and (c in IDENTITY or any(r.search(c) for r in QUIET)):
        return None
    return next((why for r, why in LOUD if r.search(c)), 'not a quiet shape')


# ------------------------------------------------------------------- git

# A name from the file passed to git: never an option, no spaces.
REF_SAFE = re.compile(r'[\w][\w./@{}^~-]{0,199}', re.A)


class Git(object):
    def __init__(self, repo):
        self.repo = repo
        self.env = dict(os.environ, GIT_TERMINAL_PROMPT='0', GIT_OPTIONAL_LOCKS='0', GIT_PAGER='cat')
        for k in ('GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR'):
            self.env.pop(k, None)

    def run(self, args, cwd=None, stdin=None):
        cmd = ['git', '-C', cwd or self.repo, '-c', 'core.pager=cat', '-c', 'core.fsmonitor=false'] + args
        try:
            return subprocess.run(cmd, input=stdin, stdin=None if stdin is not None else subprocess.DEVNULL,
                                  stdout=subprocess.PIPE, stderr=subprocess.PIPE, env=self.env,
                                  timeout=GIT_TIMEOUT, universal_newlines=True, encoding='utf-8',
                                  errors='replace')
        except (OSError, subprocess.SubprocessError):
            return None

    def ok(self, args, cwd=None):
        r = self.run(args, cwd)
        return None if r is None else r.returncode == 0

    def out(self, args, cwd=None, stdin=None):
        r = self.run(args, cwd, stdin)
        return r.stdout if r is not None and r.returncode == 0 else None

    def commit(self, name):
        if not REF_SAFE.fullmatch(name):
            return None
        out = self.out(['rev-parse', '--verify', '--quiet', name + '^{commit}'])
        return out.strip() if out else None


def find_roots(git):
    """(main checkout, this checkout's top level), or None when the repo is not a git repository."""
    out = git.out(['rev-parse', '--git-common-dir'])
    if out is None:
        return None
    common = os.path.normpath(os.path.join(os.path.abspath(git.repo), out.strip()))
    top = (git.out(['rev-parse', '--show-toplevel']) or '').strip() or None
    main = os.path.dirname(common) if os.path.basename(common) == '.git' else top
    return main, top


def find_base(git, named):
    """The branch work lands on: the file's `base`, origin's default branch, then main or master."""
    candidates = [named] if named else []
    remote = (git.out(['rev-parse', '--abbrev-ref', 'refs/remotes/origin/HEAD']) or '').strip()
    if remote.startswith('origin/'):
        candidates += [remote[len('origin/'):], remote]
    candidates += ['main', 'master']
    for c in candidates:
        head = git.commit(c)
        if head:
            return c, head
    return None, None


def evidence(git, data):
    ev = {'base': None, 'places': {}, 'since': None, 'checkpoint_known': True, 'on_base': []}
    ev['base'], base_head = find_base(git, data['base'])
    wanted = []
    for m in data['milestones']:
        for t in m['tickets']:
            if t['status'] == 'done':
                wanted += [s for s in evidence_shas(t) if s not in wanted]
    if wanted:
        # One process resolves them all: "<full sha> commit", or "<name> missing".
        out = git.out(['cat-file', '--batch-check=%(objectname) %(objecttype)'],
                      stdin=''.join(s + '^{commit}\n' for s in wanted)) or ''
        lines = out.split('\n')
        for i, sha in enumerate(wanted):
            m = re.match(r'([0-9a-f]{40}|[0-9a-f]{64}) commit$', lines[i] if i < len(lines) else '')
            if m is None:
                ev['places'][sha] = 'missing'
            elif base_head and git.ok(['merge-base', '--is-ancestor', m.group(1), base_head]):
                ev['places'][sha] = 'base'
            else:
                ev['places'][sha] = 'other'
    cp = data['checkpoint']
    if cp is not None:
        n = None
        if REF_SAFE.fullmatch(cp):
            n = git.out(['rev-list', '--count', '%s..HEAD' % cp])  # like the pane: reconcile sets checkpoint from HEAD
        if n is not None and n.strip().isdigit():
            ev['since'] = int(n.strip())
        else:
            ev['checkpoint_known'] = False
    # Stage branches whose own work is all on the base branch. A branch just cut is
    # "on" base too, so only one whose reflog records a commit made on it counts.
    for m in data['milestones']:
        b = m['branch']
        tip = git.commit(b) if b and base_head else None
        if not tip or not git.ok(['merge-base', '--is-ancestor', tip, base_head]):
            continue
        log = git.out(['reflog', 'show', '--format=%gs', 'refs/heads/' + b, '--']) or ''
        if any(re.match(r'(?:commit|cherry-pick|revert|am)\b', l.strip()) for l in log.split('\n')):
            ev['on_base'].append(b)
    return ev


def stray_copies(git, main, read):
    """Untracked copies of the file in worktrees other than the main checkout: nobody reads them."""
    out = git.out(['worktree', 'list', '--porcelain']) or ''
    found = []
    for line in out.split('\n'):
        if not line.startswith('worktree '):
            continue
        root = line[len('worktree '):]
        path = os.path.join(root, FILE)
        if main and os.path.realpath(root) == os.path.realpath(main):
            continue
        if not os.path.isfile(path) or os.path.realpath(path) == os.path.realpath(read):
            continue
        # Unknown (git failed) reads as tracked, as the pane reads it.
        if git.ok(['ls-files', '--error-unmatch', '--', FILE.replace(os.sep, '/')], cwd=root) is False:
            found.append(path)
    return found


# ---------------------------------------------------------------- output

def wrap(s, indent='', hang=None):
    hang = indent if hang is None else hang
    return textwrap.wrap(s, WIDTH, initial_indent=indent, subsequent_indent=hang,
                         break_long_words=False, break_on_hyphens=False) or [indent.rstrip()]


def wrap_lines(s, indent):
    out = []
    for line in s.split('\n'):
        out += wrap(line, indent)
    return out


def status_line(data, ev, checks):
    """`◐ M2 3/9 · 2 review ⊘1 · ⟳12 · ⧗4 for you · M3 active`, as the pane's status line."""
    parts = []
    cur = current_stage(data)
    if cur is not None:
        c = counts(cur['tickets'])
        blocked = ' ⊘%d' % c['blocked'] if c['blocked'] else ''
        head = '%s %s%s' % (GLYPH[stage_status(cur)], shown(cur['id']),
                            ' %d/%d' % (c['done'], c['total']) if c['total'] else '')
        parts += [head, '%d review%s' % (c['review'], blocked)] if c['review'] else [head + blocked]
    elif data['milestones']:
        # The pane's line is empty here; text says why.
        parts.append('✓ all %d %s done' % (len(data['milestones']), plural(data['labels']['stage'])))
    not_landed = len(checks['not-landed'])
    if not_landed:
        parts.append('%d done not on %s' % (not_landed, ev['base'] or 'base'))
    if ev['since'] is not None and ev['since'] >= STALE_AFTER:
        parts.append('⟳%d' % ev['since'])

    def fits(extra):
        return len(' · '.join(parts + [extra])) <= WIDTH

    mine = len(for_you(data))
    if mine:
        full = '⧗%d for you' % mine
        parts += [full] if fits(full) else ['⧗%d' % mine] if fits('⧗%d' % mine) else []
    active = active_stages(data, cur)
    if active:
        ids = [shown(m['id']) for m in active[:ACTIVE_SHOWN]]
        more = ' +%d' % (len(active) - ACTIVE_SHOWN) if len(active) > ACTIVE_SHOWN else ''
        named = '%s%s active' % ((', ' if any(' ' in i for i in ids) else ' ').join(ids), more)
        counted = '+%d active' % len(active)
        parts += [named] if fits(named) else [counted] if fits(counted) else []
    return ' · '.join(parts)


def file_checks(data, ev):
    out = {'verified': [], 'not-landed': [], 'unknown-sha': [], 'no-evidence': [], 'blocked': [], 'notes': []}
    for m in data['milestones']:
        for owner in [m] + m['tickets']:
            why = long_note(owner['note'])
            if why:
                out['notes'].append((owner['id'], why))
        for t in m['tickets']:
            c = check_ticket(t, ev)
            if c:
                out[c].append(t)
            if t['status'] == 'blocked' and t['note'] is None and not t['evidence']:
                out['blocked'].append(t)
    return out


def render(data, warnings, ev, strays, shown_path, show_all):
    checks = file_checks(data, ev)
    base = ev['base'] or 'the base branch'
    labels = data['labels']
    cur = current_stage(data)
    lines = [status_line(data, ev, checks) or 'No %s listed.' % plural(labels['stage'])]
    tickets = [t for m in data['milestones'] for t in m['tickets']]
    c = counts(tickets)
    done_stages = len([m for m in data['milestones'] if stage_status(m) == 'done'])
    lines.append('%d/%d %s · %d/%d %s done%s%s' % (
        done_stages, len(data['milestones']), plural(labels['stage']), c['done'], c['total'], plural(labels['item']),
        ' · %d in review' % c['review'] if c['review'] else '', ' · %d blocked' % c['blocked'] if c['blocked'] else ''))

    why_text = {'no-evidence': 'no evidence', 'not-landed': 'not on ' + base, 'unknown-sha': 'commit not in this repo'}
    expanded = set(id(m) for m in active_stages(data, cur) + ([cur] if cur is not None else []))
    lines.append('')
    for m in data['milestones']:
        status = stage_status(m)
        mc = counts(m['tickets'])
        held = [g for g in data['gates'] if g['status'] == 'open' and m['id'] in g['holds']]
        right = '%d/%d' % (mc['done'], mc['total']) if mc['total'] else status.replace('_', ' ')
        right += ' ⊘%d' % mc['blocked'] if mc['blocked'] and status != 'blocked' else ''
        right += ' ⧗%d' % len(held) if held else ''
        title = shown(m['title'])
        lines += wrap('%s %s%s · %s%s' % (GLYPH[status], shown(m['id']), ' ' + title if title else '', right,
                                          ' · current' if m is cur else ''), '', '  ')
        if m['note'] is not None:
            lines += wrap_lines(shown(m['note'], keep_lines=True), '  ')
        if not (show_all or id(m) in expanded):
            continue
        for t in m['tickets']:
            check = check_ticket(t, ev)
            mark = '✓!' if check == 'not-landed' else '✓?' if check in ('no-evidence', 'unknown-sha') \
                else GLYPH[t['status']]
            row = '%s %s %s' % (mark, shown(t['id']), shown(t['title']))
            row += ' (%s)' % why_text[check] if check in why_text else ''
            row += ' (%s)' % t['status'] if t['status'] in ('review', 'blocked') else ''
            row += ' · ' + shown(t['note'], keep_lines=True).replace('\n', ' ') if t['note'] is not None else ''
            lines += wrap(row, '  ', ' ' * (3 + len(mark)))
        if not m['tickets']:
            lines.append('  No %s listed.' % plural(labels['item']))
        if m['status'] is not None and mc['total'] and m['status'] != stage_status(m, own=False):
            lines.append('  Marked %s' % m['status'].replace('_', ' '))
        if m['branch'] is not None:
            lines += wrap('⎇ %s%s' % (shown(m['branch']), ' · on ' + base if m['branch'] in ev['on_base'] else ''), '  ')
        for label, field in (('Exit', 'exit'), ('Exit check', 'verify'), ('Estimate', 'estimate')):
            if m[field] is not None:
                lines += wrap('%s: %s' % (label, shown(m[field])), '  ', '    ')

    # What waits on whom: split once the file says who the user is.
    open_gates = [g for g in data['gates'] if g['status'] == 'open']
    is_split = bool(data['you']) or any(is_yours(data, g) for g in data['gates'])
    mine = for_you(data)
    others = [g for g in open_gates if not is_yours(data, g)] if is_split else open_gates

    def gate_row(g, mark):
        row = '%s %s: %s' % (mark, shown(g['id']), shown(g['title']))
        row += ' — ' + shown(g['owner']) if g['owner'] else ''
        row += ' · decided: ' + shown(g['answer']) if g['answer'] else ''
        row += ' · holds ' + ', '.join(shown(h) for h in g['holds']) if g['holds'] else ''
        return wrap(row, '  ', '    ')

    gate_lines = []
    if mine:
        gate_lines.append('Waiting on you')
        for g in mine:
            gate_lines += gate_row(g, '?' if is_question(g) else '⧗')
    if others:
        gate_lines.append('Waiting on others' if is_split else 'Waiting on')
        for g in others:
            gate_lines += gate_row(g, '⧗')
        if not is_split:
            gate_lines.append('  Setup asks which of these are yours.')
    nx = next_for_you(data)
    if nx is not None:
        item, stage, left = nx
        gate_lines += wrap('Next for you: %s%s%s' % (item, ' · ' + shown(stage) if stage else '',
                                                    ' · %d left' % left if left > 1 else ''), '', '  ')
    elif data['you']:
        gate_lines.append('Nothing waits on you')
    order = stage_order(data)
    answered = sorted([(min([order.get(h, len(order)) for h in g['holds']] + [len(order)]), i, g['answer'])
                       for i, g in enumerate(data['gates']) if g['answer'] is not None])
    if answered:
        gate_lines += wrap('Decided: ' + ' · '.join(shown(a) for _, _, a in answered), '', '  ')
    if gate_lines:
        lines += [''] + gate_lines

    problems = []
    for t in checks['not-landed']:
        problems.append('✓! %s done, but not on %s: %s' % (shown(t['id']), base, ', '.join(evidence_shas(t))))
    for t in checks['unknown-sha']:
        problems.append('✓? %s cites commits git cannot find: %s' % (shown(t['id']), ', '.join(evidence_shas(t))))
    for t in checks['no-evidence']:
        problems.append('✓? %s done with no evidence' % shown(t['id']))
    for t in checks['blocked']:
        problems.append('⊘ %s blocked with no reason' % shown(t['id']))
    if ev['base'] is None and any(t['status'] == 'done' for t in tickets):
        problems.append('⚠ no base branch found (the file\'s base, origin\'s default, main, master): '
                        'done claims not checked')
    if not ev['checkpoint_known']:
        problems.append('⟳ checkpoint %s is not a commit git knows' % shown(data['checkpoint']))
    elif ev['since'] is not None and ev['since'] >= STALE_AFTER:
        problems.append('⟳ %d commits since checkpoint %s' % (ev['since'], shown(data['checkpoint'])))
    for oid, (reason, n) in checks['notes']:
        problems.append("✎ %s's note %s" % (shown(oid), 'has a line break' if reason == 'line break'
                                            else 'runs %d characters, past one line' % n))
    for g in data['gates']:
        why = next((p for p in (check_problem(c) for c in g['check']) if p is not None), None)
        if why is not None:
            problems.append("⚠ %s's check is not a quiet shape%s" % (
                shown(g['id']), '' if why == 'not a quiet shape' else ': ' + why))
    for path in strays:
        problems.append("⚠ a worktree's untracked copy of the progress file is not read: %s" % shown(path))
    for m in data['milestones']:
        moving = [t for t in m['tickets'] if t['status'] == 'in_progress']
        if m['branch'] in ev['on_base'] and moving:
            problems.append('⎇ %s · on %s, yet %s still in_progress' % (
                shown(m['branch']), base, ', '.join(shown(t['id']) for t in moving)))
    problems += ['⚠ ' + w for w in warnings]
    lines.append('')
    if problems:
        lines.append('Checks:')
        for p in problems:
            lines += wrap(p, '  ', '    ')
    else:
        lines.append('Checks: none')

    lines.append('')
    if checks['verified']:
        n = len(checks['verified'])
        lines.append('%d done %s checked against %s' % (n, 'claim' if n == 1 else 'claims', base))
    if data['checkpoint'] is None:
        lines.append('No checkpoint yet: reconcile once to start counting commits since.')
    elif ev['since'] is not None and ev['since'] < STALE_AFTER:
        lines.append('%d commit%s since checkpoint %s' % (
            ev['since'], '' if ev['since'] == 1 else 's', shown(data['checkpoint'])))
    foot = [shown(shown_path)]
    if data['updated']:
        updated = 'updated ' + shown(data['updated'])
        foot = [foot[0] + ' · ' + updated] if len(foot[0] + updated) + 3 <= WIDTH else foot + [updated]
    lines += foot
    if data['source']:
        lines += wrap('plan: ' + shown(data['source']))
    return '\n'.join(lines)


class Parser(argparse.ArgumentParser):
    def error(self, message):
        self.print_usage(sys.stderr)
        sys.stderr.write('%s: error: %s\n' % (self.prog, message))
        sys.exit(1)


def main(argv):
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding='utf-8', errors='replace')
        except (AttributeError, ValueError):
            pass
    parser = Parser(prog='status.py', description='Print the roadmap in .claude/milestones.json as the pane '
                    'shows it, checked against git. Writes nothing.')
    parser.add_argument('--repo', default='.', metavar='DIR',
                        help='a directory in the git repository (default: the current one)')
    parser.add_argument('--file', metavar='PATH',
                        help="the progress file (default: the main checkout's .claude/milestones.json)")
    parser.add_argument('--all', action='store_true', help='show the tickets of every stage')
    args = parser.parse_args(argv)

    if shutil.which('git') is None:
        sys.stderr.write('status.py: git is not installed\n')
        return 1
    git = Git(os.path.abspath(args.repo))
    roots = find_roots(git)
    if roots is None or (roots[0] is None and args.file is None):
        sys.stderr.write('status.py: not a git repository: %s\n' % args.repo)
        return 1
    main_root, top = roots
    path = os.path.abspath(args.file) if args.file else os.path.join(main_root, FILE)
    try:
        with open(path, 'rb') as f:
            content = f.read()
    except OSError as e:
        print('milestones.json: %s at %s' % ('not found' if isinstance(e, FileNotFoundError)
                                              else e.strerror or 'cannot be read', path))
        return 2
    try:
        data, warnings = normalize(json.loads(content.decode('utf-8')))
    except UnicodeDecodeError as e:
        line = content.count(b'\n', 0, e.start) + 1
        col = e.start - (content.rfind(b'\n', 0, e.start) + 1) + 1
        print('milestones.json: not UTF-8 at line %d column %d' % (line, col))
        return 2
    except json.JSONDecodeError as e:
        print('milestones.json: %s at line %d column %d' % (e.msg, e.lineno, e.colno))
        return 2
    except (Unreadable, RecursionError) as e:
        print('milestones.json: %s' % (e if isinstance(e, Unreadable) else 'nested too deeply'))
        return 2

    ev = evidence(git, data)
    strays = stray_copies(git, main_root, path)
    shown_path = FILE if args.file is None and top and os.path.realpath(top) == os.path.realpath(main_root) else path
    print(render(data, warnings, ev, strays, shown_path, args.all))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
