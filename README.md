# milestones

A plugin for Claude Code and Codex that plans a project in stages and tracks it from git evidence. In Claude Code it draws a live pane beside the chat: it is a [mod](https://code.claude.com/docs/en/plugins/mods/overview.md) (a plugin that draws in Claude Code) plus the `milestones:roadmap` skill. In Codex the same skill works on its own, and a bundled script prints the pane's view as text.

- **The plan stays yours.** Your plan document is never edited; `.claude/milestones.json` records progress only.
- **Git is the referee.** A ticket is done when its change is on the base branch, and the pane, or the script, checks every commit a done ticket cites (`✓` on main, `✓?` no evidence, `✓!` not on main). It also counts commits since the last reconcile.
- **You see it live,** inside Claude Code: stages, tickets, gates, exit checks, the last test run and the step Claude is on.

## Requirements

- Claude Code 2.1.287 or later in the terminal, the desktop app's Code tab (2.1.286+) or VS Code (extension 2.1.299+). Tested with 2.1.317.
- Or Codex with skills: the CLI, the IDE extension or the ChatGPT desktop app.
- `git`, and Python 3.8 or later for the skill's status script.
- No pane in `claude -p` or in desktop WSL/SSH sessions. If mods are turned off, only the skill loads.

## Install

In a Claude Code session (pick "Install for you" when asked):

```
/plugin marketplace add NotYaz/milestones-skill
/plugin install milestones@milestones-skill
```

Or from your shell: `claude plugin marketplace add NotYaz/milestones-skill && claude plugin install milestones@milestones-skill`. The terminal, the desktop app and VS Code share this install.

Then run `/reload-plugins` in any session that was already open. The pane opens beside the chat in any project that has `.claude/milestones.json`; the `milestones:roadmap` skill creates that file for you.

**What it runs:** it reads `.claude/milestones.json` and runs only `git`, without taking the index lock. It makes no network requests. Its buttons and `/milestones init|reconcile|setup|lanes` type a prompt for you. `claude plugin validate .` lists its hooks and calls. The skill's status script is read-only too: it reads the file and runs read-only `git`.

## Use it in Codex

Install it as a plugin from your shell (or with `/plugins` in the TUI), then start a new session:

```
codex plugin marketplace add NotYaz/milestones-skill
codex plugin add milestones@milestones-skill
```

`codex plugin marketplace upgrade` fetches new releases. Or link the skill folder where Codex finds skills:

```
git clone https://github.com/NotYaz/milestones-skill.git ~/milestones-skill
mkdir -p ~/.agents/skills && ln -s ~/milestones-skill/skills/roadmap ~/.agents/skills/roadmap
```

Don't copy it over with `/import`: that rewrites "claude" to "Codex" in the skill, which breaks its `.claude/milestones.json` paths.

Then add this section to the project's `AGENTS.md` (Codex reads it, not `CLAUDE.md`) and commit it. It stands in for the rule the mod adds in Claude Code; the skill suggests it once and never edits the file:

```markdown
## Roadmap tracking

This project records the progress of its roadmap in `.claude/milestones.json`; its plan document stays untouched. A status moves only on git evidence (a merge for done). Use the `roadmap` skill whenever you start, finish or block a ticket, when a merge or a scope change happens, or when asked where things stand, and run its `scripts/status.py` to check the file against git.
A `note` says where its stage or ticket stands now, in one line: replace it when that changes, never append. The commits keep the history.
Gates the user owns are theirs: ask early for what a stage needs from outside the code, never ask for a secret's value, and check the gates holding a stage before starting it.
In a git worktree the file is the main checkout's: never create `.claude/milestones.json` in a worktree, and a lane leaves the file to its coordinator.
```

- **What you get:** the whole method. Codex picks the skill from what you ask, or type `$roadmap`. `scripts/status.py` prints the pane as text: the status line, stages, tickets and notes, what waits on you, and the checks (`✓?`, `✓!`, `⟳`, `✎`). With the clone above, run it yourself from any folder in a repo: `python3 ~/milestones-skill/skills/roadmap/scripts/status.py`.
- **What you don't:** no live pane, status line, `/milestones` commands or `[roadmap]` reminders: say "adopt this project", "reconcile", "set up" or "plan lanes" instead. No whole-roadmap run on one Go, since Codex has no tool that starts sessions in their own worktrees: lanes start from commands you run, one per lane, and stages go one at a time.
- **The sandbox:** in the default Auto preset the network is off, so a check that needs it (`gh`, `fly`, `dig`) is recorded as not checked, not failed. To let such checks run, set `network_access = true` under `[sandbox_workspace_write]` in `~/.codex/config.toml` yourself. `.git` is read-only there, so each commit, merge, branch cut and `git worktree add` asks for your approval; `.claude/` is writable.

**Without the pane in Claude Code too** (`claude -p`, desktop SSH or WSL sessions, mods turned off): the skill does the same as in Codex, with the same script.

## Uninstall

`/plugin uninstall milestones@milestones-skill` (or `claude plugin uninstall milestones@milestones-skill`). `claude plugin marketplace remove milestones-skill` also removes the marketplace. Each project's `.claude/milestones.json` and plan stay; delete them if you like.

## Quick start

Three things are kept apart. **The plan** (your plan document; `docs/ROADMAP.md` for a new one) holds the stages and tickets; it is yours, and Claude never writes statuses into it. **The progress file** (`.claude/milestones.json`) holds each ticket's status and what waits on you, and the pane draws it live. **Git** is the proof: a ticket is `done` only when its commit is on `main`, and finished work that isn't merged stays `review`.

Claude Code asks before each edit under `.claude/`. At the first prompt, choose to allow edits to this project's `.claude` folder for the session, or switch to auto mode (Shift+Tab).

**A new project**

1. **Make a repo and add a short `CLAUDE.md`,** such as "Commit freely on your own branches. Merges into main need my OK. Never push." Claude, and any parallel sessions it starts, commit only as this file or your own words allow. To have Claude build while you're away, also add the Parallel lanes section it shows you, here or once in `~/.claude/CLAUDE.md`.
2. **Describe the product and ask for a roadmap:** "Plan this as a roadmap, about 3 weeks." Claude writes the plan, with a "How it runs" table that shows which tickets run side by side and which go one by one, and both time estimates. Then it asks what the work needs from you: decisions, accounts, keys. Say "ask me everything now" to answer every stage's questions in one sitting.
3. **Answer its questions in one line,** like `1a 2b 3 later`. Do your to-dos (accounts, sign-ins, keys in `.env`) in your own terminal, and add the permission lines it prints with `/permissions`.
4. **Build.** In the desktop app, setup ends with a run plan: every stage, the sessions that build it, both estimates and where it stops. Type **Go**: the stages are built one after another by parallel sessions, each stage cut from the one before, and nothing reaches `main` until you approve the merges at the end. Or go stage by stage: "start M1". Claude checks the stage is ready, works through the tickets and puts the ticket id first in each commit message (`T-3: …`).
5. **Merge into `main`** when the work is in: Claude's final report gives the merges in order and asks first. Until then everything stays `review`.

**Going faster**

- **Parallel lanes:** `/milestones lanes`, or "finish M2 with parallel sessions". You get one proposal with two time estimates, answer once, and the lanes start, each in its own worktree: the desktop app starts them for you; in the terminal Claude gives you one command per lane to run. Keep one coordinating session; only it updates the file.
- **The whole roadmap on one Go:** after setup, one Go builds every remaining stage this way in the desktop app. It stops early only if a merge's tests or a stage's check fail, a session changes CLAUDE.md, settings or hooks, a stage no longer fits the plan, nothing left can move without you, or your usage runs high; and it stops after a stage it can't verify here (a sign-off, a live run, a pilot). Use auto mode for it, or each merge asks you.
- **When you're away,** say so ("I'm offline until tonight"). Claude won't start lanes. It builds the most important lane itself, on its own branch, if your `CLAUDE.md` allows commits there, and leaves you the plan and one question.

**Keeping it accurate**

- **Glyphs:** `○` todo · `◐` in progress · `◉` review · `✓` done · `⊘` blocked; the status line starts with the current stage's glyph.
- **`⧗N for you`** in the status line: something waits on you. Press **Answer questions** or **Check readiness** in the pane.
- **`⟳N`:** the file is behind git. Press **Reconcile with git**, or run `/milestones reconcile`.
- **Plan changes:** change the scope in the plan first, then ask Claude to mirror it.
- **Updates:** Claude Code runs a copy of the plugin made at install time, so a new release needs two steps: `claude plugin marketplace update milestones-skill`, then `claude plugin update milestones@milestones-skill`. Then restart Claude, or run `/reload-plugins` in each open session. Until the marketplace is refreshed, the app's Update button reports the old version as the latest. Turning on auto-update for the marketplace under Marketplaces in `/plugin` does both steps for you.
- **A project already under way:** `/milestones init` adopts it from its plan and its git history.

## What it reads

`<project root>/.claude/milestones.json`, one file per project:

```json
{
  "version": 1,
  "source": "docs/PLAN.md",
  "updated": "2026-11-12",
  "current": "M2",
  "milestones": [
    {
      "id": "M1",
      "title": "Crawl",
      "branch": "m1/crawl",
      "exit": "One sentence: what done means",
      "tickets": [{ "id": "T-1", "title": "Fetch a page and extract its links", "status": "done", "note": "optional" }]
    }
  ]
}
```

Statuses are `todo`, `in_progress`, `review`, `done` and `blocked`. A milestone without its own `status` takes it from its tickets. The plan document stays the source of truth for scope; this file only records progress. Keep it untracked (the default when `.claude/` is ignored); in a worktree the pane reads the main checkout's copy.

Claude Code treats `.claude/` as a protected folder, and allow rules do not change that. In the default and accept-edits modes, each edit Claude makes to this file asks you first. Auto mode's safety check decides each time. Don't-ask mode refuses the edit.

## The skill

`skills/roadmap` (invoked as `milestones:roadmap`, or `$roadmap` in Codex) teaches the agent the method in any project:
- write a new roadmap (ordered stages with exit criteria, verify commands and gates);
- adopt an existing project (map its plan, take each status from git evidence);
- keep the file current, and reconcile it when it falls behind;
- find what the work needs from you outside the code, ask you once, and check a stage is ready before it starts (setup);
- split a stage into lanes that parallel sessions build in git worktrees, with estimates for one session and for N (parallel lanes);
- build every remaining stage on one Go, each stage branch cut from the one before, with the merges into main left to you at the end.

It is in `SKILL.md`, with `references/` for the file format, adoption, reconciling after drift, new roadmaps, setup, parallel lanes and hosts without the pane, plus `scripts/status.py`. `evals/` holds thirteen test cases in the `claude plugin eval` layout: adopting from git evidence, planning a new project, refusing to call unmerged work done, reconciling after drift, keeping a stage note to one line, asking the setup questions once when nobody answers, asking every question at once when asked to, keeping to ten questions otherwise, checking a stage's readiness before it starts, proposing lanes when nobody can answer, a lane recording what it needs and moving on, a Go typed before any run plan, which gets the plan and starts nothing, and running the status script when there is no pane, which catches a done ticket whose commit is not on main.

## What the work needs from you

Most waits on a project are not code: a decision nobody asked for, an account nobody opened, a key nobody put in place. Setup finds them when a roadmap is written or adopted, or on `/milestones setup`. Claude skips what the repo already answers, records every open need as a gate you own, then asks you once: at most ten questions a sitting, earliest stage first, each with choices and "decide later", or every stage's questions at once when you ask to settle everything now or to run the whole roadmap. Your answers go in the file, dated. Before a stage starts, Claude runs the quiet checks of the gates that hold it (`fly auth whoami`, `grep -q '^FLY_API_TOKEN=.' .env`) and tells you what is still yours. It never asks for a secret's value (secrets are recorded by name), never opens an account, accepts terms or signs in for you, and never edits your permission settings, hooks or CLAUDE.md (AGENTS.md in Codex): it prints the rule lines and says where you add them.

## Finishing sooner with parallel lanes

`/milestones lanes`, or asking for the rest to go faster, gets a proposal for the current stage: lanes drawn from the plan's dependencies and the files each ticket touches, one owner lane for migrations and shared contracts, a merge order, and estimates for one session and for N lanes, as ranges from this repo's git history. It says where the work will wait for you and that parallel sessions share your usage limits, then asks one question. Nothing starts before your yes, and then only through a session tool you can see or commands you run. Lanes commit only as your CLAUDE.md (AGENTS.md in Codex) allows. The coordinating session alone writes the progress file, and checks each lane's report against git.

## What it does

- **The pane** opens by itself in a project that has the file. Click a milestone to show or hide its tickets. An open stage shows its note first, in up to three rows, then its gates, then one row per ticket (a blocked ticket's reason may take a second); **Show full notes** opens the rest, the notes of open, met and waived gates included. A stage's branch reads `on main` once the work committed on it has all merged (not for a branch just cut, nor after a squash merge). Rows are sized in terminal cells and wrap the way the terminal wraps them, so nothing spills onto an extra row. A stage or ticket note that grows past one line gets a `✎` under Checks, with a **Shorten long notes** button that asks Claude to rewrite it.
- **What waits on you.** Under the Now line, `Next for you: Register the GitHub OAuth app · M2 · 9 left` names your next gate, or reads `Answer 5 questions` while questions are open. Gates split into **Waiting on you** and **Waiting on others** once the file's `you` names your role, or a gate's owner is `you` or `me`: `?` an open question, `⧗` an open gate, `✗` its check failed when Claude last ran it this session, and a dim `Decided:` row with your answers. **Answer questions**, **Check readiness** and **Set up** buttons send those requests. Checks flags a gate check that is not a quiet shape (`⚠ G-vendor's check is not a quiet shape: runs other code`).
- **`/milestones`** opens the pane and says how many things wait on you. **`/milestones init`** asks Claude to adopt the project with the skill; **`/milestones reconcile`** brings the file up to date with git; **`/milestones setup`** asks what the plan needs from you; **`/milestones lanes`** asks for a parallel-lanes proposal for the current stage, and starts nothing.
- **The status line** shows what is moving, like `◐ M2 3/9 · 2 review ⊘1 · ⟳12 · ⧗4 for you`. In order: the current milestone's done count, its tickets in review and blocked; how many done tickets cite a commit not on the base branch; the commits since the checkpoint, once there are 5 or more; a failing test result; `⧗N for you`, the gates waiting on you; then the other milestones with a ticket in progress or in review (three by name, the rest as `+N`), and a passing test result. It keeps to about 50 characters, the room the desktop footer leaves: a passing test result is left out first, then the milestone names become a count, then the count goes, and `⧗N for you` shortens to `⧗N` if it still does not fit. A failing result always shows.
- **Live updates.** The mod rereads the file every 3 seconds and after Claude edits it. It records a test run when Claude runs one (pnpm/npm/yarn/bun scripts, vitest, jest, pytest, cargo, go, mocha, node --test). It follows Claude's task list (the desktop app's `update_plan`, the CLI's `TodoWrite` and `TaskCreate`/`TaskUpdate`), from the main loop only.
- **Commit-time nudges.** When a git command makes commits whose messages name a ticket that isn't done, Claude gets a short `[roadmap]` reminder after the command's output. You don't see it. It comes once per ticket and status, and once more when the work lands on the base branch, so a burst of commits doesn't repeat it. In a worktree it adds that a lane leaves the file to its coordinating session and reports the status instead.
- **Edit-time nudges.** When Claude's edit of the file leaves a stage or ticket note past one line, a `[roadmap]` reminder follows the edit's result, once per note and length. An edit that makes a stage with gates current brings a reminder to check its readiness, once per stage.
- **Gate checks.** When Claude runs a gate's quiet check as the file writes it, alone or followed by `&& echo pass || echo fail`, the pane records whether it passed, for this session only; the output is never stored. The mod runs no command of its own but `git`.
- **Worktrees.** `.claude/` is often git-excluded, so a new worktree has no copy of the file. In a worktree the pane reads the main checkout's file, and the tracking rule names it and tells Claude never to create a copy. An untracked copy inside a worktree is not read, and Checks says so (`⚠ this worktree's own copy of the progress file is not read: <path>`); when Claude edits one, a `[roadmap]` reminder names the main file. `/milestones init` from a worktree asks Claude for the main checkout's file. A copy git tracks is read as before.
- **Sessions started before the install** don't have the mod until `/reload-plugins` or a restart. Work done there won't reach the file; the pane's `⟳ N commits` counter shows the gap the next time it opens.
- **The tracking rule.** In a project with the file, it adds a short section to Claude's system prompt telling Claude to keep ticket statuses current, to ask early for what a stage needs from you (never a secret's value), and to check the gates holding a stage before starting it. The section is decided once per thread, so a thread's prompt never changes under it.

Git is read with `GIT_OPTIONAL_LOCKS=0`, so polling never takes the index lock.

## Developing

- `claude plugin validate .`
- `claude plugin test .`
- `python3 -m unittest discover -s tests -p 'test_*.py'` runs the status script's tests.
- `npx -p typescript tsc -p .` (first run `claude --plugin-dir .` once in the clone, which writes the types to `.claude-plugin/types/`; git ignores them)
- `claude plugin eval skills/roadmap --scaffold --trust-plugin --allow-tools Bash Write Edit` runs the skill's thirteen test cases, each with and without the skill. Each run is a full Claude session on your own account, in don't-ask mode, and the cases' environment note assumes macOS with the Command Line Tools installed.

This repository is its own marketplace (`.claude-plugin/marketplace.json`, the plugin at its root). To work on it, disable the installed copy and run `claude --plugin-dir <path to the clone>`; Claude Code reloads the mod when its files change. Bump `version` in `.claude-plugin/plugin.json` with each release, or users keep the old copy.

## License

MIT, see [LICENSE](LICENSE).
