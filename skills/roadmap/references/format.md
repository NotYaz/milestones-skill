# The progress file: `.claude/milestones.json`

One file per project, at the repository root under `.claude/`; from a git worktree, it is still the main checkout's file. The pane rereads it within a few seconds of any change; without the pane, `scripts/status.py` reads the same fields the same way (`hosts.md`). Every field except `version` and `milestones` is optional. Unknown fields are ignored, so you can add your own.

## A complete example

```json
{
  "version": 1,
  "labels": { "stage": "Milestone", "item": "Ticket" },
  "source": "docs/PLAN.md",
  "base": "main",
  "checkpoint": "d2cdab0",
  "updated": "2026-11-13",
  "current": "M2",
  "gates": [
    {
      "id": "G-domain",
      "title": "Web address chosen",
      "owner": "founder",
      "status": "open",
      "holds": ["M2"]
    }
  ],
  "milestones": [
    {
      "id": "M1",
      "title": "Crawl",
      "branch": "m1/crawl",
      "exit": "lantern crawl lists every link on a 100-page fixture site",
      "verify": "npm test",
      "estimate": "1–2 weeks",
      "tickets": [
        { "id": "T-1", "title": "Fetch a page and extract its links", "status": "done", "evidence": ["6bcd284"] },
        { "id": "T-2", "title": "Crawl a site breadth-first", "status": "done", "evidence": ["merged d2cdab0"] }
      ]
    },
    {
      "id": "M2",
      "title": "Report",
      "branch": "m2/report",
      "tickets": [
        { "id": "T-3", "title": "Check each link's HTTP status", "status": "in_progress", "evidence": ["branch m2/report"] },
        { "id": "T-4", "title": "Publish the report site", "status": "blocked", "note": "waits on G-domain" },
        { "id": "T-5", "title": "Email a weekly summary", "status": "todo" }
      ]
    }
  ]
}
```

## Top-level fields

| Field | Meaning |
| --- | --- |
| `version` | Always `1`. |
| `labels` | The project's names for its two levels, singular: `{"stage": "Wave", "item": "Task"}`. Default `Milestone` / `Ticket`. The pane titles and counts use them. |
| `source` | The plan document's path from the repo root: the authority on scope. |
| `base` | The branch work lands on. If absent, the pane uses origin's default branch, then `main`, then `master`. |
| `checkpoint` | The short SHA of `HEAD` when the statuses were last reconciled with git. The pane counts the commits made since then and asks for a reconcile at 5. |
| `updated` | The date of the last edit, `YYYY-MM-DD`. |
| `current` | The id of the stage being worked on. If absent, the pane takes the first stage that is not done. |
| `gates` | Decisions and prerequisites that hold stages back, often owned by a person (see below). |
| `you` | The owner names that mean the person using this checkout, a string or a list (`"product owner"`, `["founder", "cto"]`). Matched trimmed and case-insensitive. Owners `you` and `me` always count. Set it only from the user's own answer (`setup.md`, question 0). The pane splits gates into **Waiting on you** and **Waiting on others** by it. |
| `status_docs` | Optional: other documents on the base branch that record status (review notes, status reports). Read them on a reconcile. |
| `milestones` | The stages, in the plan's order. The key is always `milestones`, whatever `labels` says; `stages` is also accepted. |

## A stage

| Field | Meaning |
| --- | --- |
| `id` | Exactly as the plan writes it (`M2`, `Wave 1`, `Phase B`). |
| `title` | Short; the plan's own wording. |
| `status` | Leave it out to derive it from the tickets. Set it only when the tickets do not tell the whole story (a stage with no tickets, or tickets done while the exit criterion still fails). |
| `branch` | The branch the stage is built on, if it has one. |
| `exit` | The exit criterion, one sentence, as the plan states it. |
| `verify` | A command whose passing run shows the exit criterion holds (`pnpm test`, `npm run test:int`, `make e2e`). When the agent runs it, the pane shows the result on the stage. |
| `estimate` | Free text, as the plan gives it. |
| `note` | Where the stage stands now and what comes next, in one line (under 200 characters, no line breaks). Replace it when that changes; do not append. It may name the one commit its state rests on. The pane shows up to three rows of it: the start of a note within the limit, the end of one past it. A stage not started may hold its planned lanes instead (`planned: …`, see `new-roadmap.md`). |
| `tickets` | The stage's tickets, in the plan's order. |

A stage's derived status is:
- `done` when every ticket is done;
- `blocked` when every ticket not done or in review is blocked;
- `review` when every ticket is done or in review;
- `in_progress` when any ticket has moved;
- otherwise `todo`.

## A ticket

| Field | Meaning |
| --- | --- |
| `id` | Exactly as the plan writes it. |
| `title` | Short. |
| `status` | `todo`, `in_progress`, `review`, `done` or `blocked`. The pane also reads common spellings ("in progress", "merged", "complete") but writes should use these five. |
| `evidence` | A list of strings: `"merged d2cdab0"`, `"6bcd284"`, `"PR #41"`, `"branch m2/report"`, `"npm test 42 passed"`. Hex SHAs of 7 or more characters, with at least one digit, are checked against git. Everything else is shown as is. |
| `note` | Where the ticket stands, in one line (under 200 characters, no line breaks); for a blocked ticket, what it waits on. The pane shows it beside the title when it fits. The commits that prove the status go in `evidence`; a note names at most the one commit that explains its state (the amendment that reopened it). Older files kept proving SHAs here, so the pane reads a note's SHAs when `evidence` names none. |

## A gate

| Field | Meaning |
| --- | --- |
| `id` | Short and stable (`G1`, `G-domain`). |
| `title` | What must happen. A decision gets a noun phrase ("Where the app runs"); a to-do is imperative ("Sign the fly CLI in on this machine"). |
| `owner` | Who makes it happen (a person or role). `you`, `me` and the names in the top-level `you` mean the user. |
| `status` | `open`, `met` or `waived`. |
| `holds` | The ids of the stages it holds back. The pane warns about an id that is not a stage. |
| `note` | What was decided, by whom and when, with the commit or document that shows it: for an answer, its date and source ("You, 2026-11-26, in setup."); for a to-do, the ticket that needs it and how to do it. It may run longer than a line; the pane shows it in the full view of each stage the gate holds, met or not. |
| `question` | The question that settles the gate, as asked. Its presence makes the gate a decision. |
| `options` | The choices offered, the recommended one first. |
| `answer` | The choice, in words that read alone ("runs on Fly.io with Fly Postgres"): the user's, or a committed file's that settles it, with its source at the start of `note`. Met with an `answer` means decided; open with an `answer` means decided, still to do. |
| `check` | A quiet command, or a list of them, whose exit status 0 shows the gate holds now; all must pass. Only the shapes in `setup.md`, "Quiet checks". |
| `secrets` | The **names** of the secrets the gate puts in place (`FLY_API_TOKEN`), each matching `^[A-Z][A-Z0-9_]{0,63}$`. Never a value. Where they live goes in the title, one gate per place. |

A gate's `check` is run by the agent, never by the pane or `scripts/status.py`; the pane records only whether it passed, for this session.

Gates after setup, with `milestones` as before:

```json
{
  "version": 1,
  "you": "founder",
  "gates": [
    { "id": "G-host", "title": "Where the app runs", "owner": "founder", "status": "met", "holds": ["M2"],
      "question": "Where should Tally run once it's live, with its Postgres?",
      "options": ["Fly.io with Fly Postgres", "Render", "Vercel with Neon"],
      "answer": "runs on Fly.io with Fly Postgres", "note": "You, 2026-11-26, in setup." },
    { "id": "G-domain", "title": "Web address", "owner": "founder", "status": "open", "holds": ["M2"],
      "question": "Which web address will Tally use?", "options": ["A domain you own", "The host's free address for now"],
      "answer": "tally.example.org", "note": "You, 2026-11-26, in setup. Still to do: buy it and point it at Fly (T-5)." },
    { "id": "G-email", "title": "Email service", "owner": "founder", "status": "open", "holds": ["M2"],
      "question": "Which service sends the weekly summary email?", "options": ["Resend", "Postmark", "Amazon SES"],
      "note": "Deferred 2026-11-26; asked again when M2 is about to start. Needed by T-6." },
    { "id": "G-fly-login", "title": "Sign the fly CLI in on this machine", "owner": "founder", "status": "open",
      "holds": ["M2"], "check": "fly auth whoami",
      "note": "In your own terminal: install flyctl, then fly auth login. Needed by T-4." },
    { "id": "G-keys", "title": "Put the deploy keys in .env", "owner": "founder", "status": "open", "holds": ["M2"],
      "secrets": ["FLY_API_TOKEN", "DATABASE_URL"],
      "check": ["grep -q '^FLY_API_TOKEN=.' .env", "grep -q '^DATABASE_URL=.' .env"],
      "note": "Open .env in your editor; it is gitignored. Needed by T-4." },
    { "id": "G2", "title": "Privacy terms reviewed by a lawyer", "owner": "lawyer", "status": "open", "holds": ["M3"] }
  ]
}
```

## Lanes use no new fields

Parallel lanes (`parallel.md`) live in fields that already exist. A lane's tickets carry `status`, `evidence` such as `["branch lane/m2-b-report", "a1b2c3d", "merged into m2/report 9f8e7d6"]` and `note: "lane B"`. While lanes run, the stage `note` holds the roster in one line: `3 lanes running (A T-5,T-7,T-6 · B T-8,T-9,T-11 · C T-10); est. 3–5 h left at 10:05; next: your OK to merge`. A lane's SHAs on a `review` ticket raise no flag, since only `done` needs the base branch.

In a whole-roadmap run (`parallel.md` section 12), the running stage's note starts `stage <k> of <n> · `. Each stage's `branch` is set when it is cut: the first from the base branch's tip, each later one from the previous stage's tip. Tickets stay `review` with `merged into <stage branch> <sha>` until they reach the base branch, on the user's approval at the end.

## What the pane checks

Without the pane, `scripts/status.py` makes its checks from the same fields and prints them under `Checks:` (`hosts.md`). One difference: in a worktree it reads the main checkout's file even when the worktree tracks its own copy.

- Each SHA cited by a ticket in `review` or `done` is resolved with `git cat-file`. For a done ticket, `git merge-base --is-ancestor` then checks that the commit is on `base`.
- `git rev-list --count <checkpoint>..HEAD` gives the commits since the last reconcile.
- It warns on a done ticket with no evidence, a done ticket whose commits are not on the base branch, a cited commit git cannot find, a blocked ticket with no reason, a gate holding a stage that does not exist, and a stage or ticket note over 200 characters or with a line break.
- It flags a gate `check` that is not a quiet shape, with the reason: sends data out, runs other code, may print a secret, changes something, or not a quiet shape.
- Gate text that looks like a secret value (a token, a private key, a password in a URL) is hidden, with a warning to remove it from the file and rotate it. A `secrets` entry that is not a variable name, and a `check` over 200 characters or that looks like a secret, are dropped with a warning that does not repeat them. Control characters are stripped from gate text. A met gate with a `question` but no `answer` and no `note` warns.
- In a git worktree that holds an untracked copy of the file, it reads the main checkout's file and flags the copy as not read. A tracked copy is read first, as before.

Git is read without taking the index lock, so the pane never blocks your own `git` commands. `git` is the only command the pane runs: `check` and `verify` are only compared with the commands Claude ran.
