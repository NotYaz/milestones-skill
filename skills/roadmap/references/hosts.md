# Hosts: with the pane and without it

Read this once when there is no pane. The rest of the skill holds as written; this file says what changes.

## 1. Which host you are in

- **With the pane:** your context has a "Roadmap tracking" section, which Claude Code's mod for this plugin adds in a project that has the file. The mod decides it when a conversation starts, so a Claude Code conversation that began before the file existed (an adoption, a new roadmap) has none yet: count it as with the pane. The pane checks the commits you cite and sends the `[roadmap]` reminders. Nothing in this file applies.
- **Without the pane:** there is no such section. This is Codex, any other agent with a shell, and also Claude Code running the skill alone (a `-p` run, the plugin eval harness, SSH, WSL, or the skill installed without the mod). Nobody else checks the file: you are the referee.

## 2. Without the pane, you are the referee

- **Run the status script:** `python3 <this skill's folder>/scripts/status.py`, from anywhere in the repo, a worktree included: it finds the main checkout's file (`--repo DIR` and `--file PATH` override). It prints what the pane shows, as text: the status line, the stages and their notes, the gates and what waits on the user, then `Checks:`. It writes nothing. Run it after a batch of status edits, before you tell the user where things stand, at the start of a reconcile, and after a merge. Fix what `Checks:` lists, or say why you left it. When the user asks where things stand, show its status line and its checks in your reply.
- **Keep the JSON valid.** After every edit of the progress file, confirm it still parses. The script exits 2 and prints the line and column of the error; or run `python3 -m json.tool <file> >/dev/null && echo pass || echo fail`.
- **Give yourself the reminders.** No `[roadmap]` reminder comes, so at the same moments:
  - after a `git commit`, `merge`, `pull` or `cherry-pick` whose messages name a ticket that is not done, apply the status table in SKILL.md;
  - after editing a note, keep it one line, under 200 characters;
  - when a gated stage becomes current, run the readiness check (`setup.md`, "Before a stage starts");
  - never edit an untracked copy of the file in a worktree: edit the main checkout's.
- **Commands and buttons.** `/milestones init|reconcile|setup|lanes` and the pane's buttons exist only with the pane. Without it the user says the same in words ("adopt this project", "reconcile", "set up", "plan lanes"), or in Codex types `$roadmap` followed by those words (a plugin install may show the skill under the plugin's name too). Treat them as the command.
- **"Next for you" lives in your replies.** End a setup or readiness reply with the user's next item: the gate, its stage, and how many are left.
- **No `python3`:** say so, and run the git checks by hand, each yes/no as `<cmd> && echo pass || echo fail`:
  - the cited commit exists: `git cat-file -e <sha>^{commit}`;
  - it is on the base branch: `git merge-base --is-ancestor <sha> <base>`;
  - commits since the checkpoint: `git rev-list --count <checkpoint>..HEAD` (a number, so run it alone).

## 3. Tool names

| Need | Claude Code | Codex | Another agent |
| --- | --- | --- | --- |
| Shell | `Bash` | the shell tool | its shell tool |
| File edits | `Edit`, `Write` | `apply_patch` | its edit tool |
| Plan steps | `TodoWrite`, task tools | `update_plan` | its plan tool, if any |
| Questions | `AskUserQuestion` | a question tool, if Codex offers one in this mode | the numbered list |
| Subagents | the `Agent` tool | `spawn_agent` | its subagent tool |
| Sessions the user sees, each in its own worktree | the desktop app's `start_session` | none | its own, if any |

- Re-read the file right before each patch: Codex has no stale-file refusal, so one writer is your own discipline.
- With no question tool, use the numbered list with lettered options (`setup.md`, step 5).
- Codex subagents share this workspace and checkout: never use one as a lane.
- With no session tool, lanes start by the shell path (`parallel.md` section 6), and there is no whole-roadmap Go (`parallel.md` section 12, item 1): show the run plan and offer it stage by stage.

## 4. Codex specifics

- **AGENTS.md, not CLAUDE.md.** Wherever the skill says CLAUDE.md for rules the user adds, in Codex it is AGENTS.md: the global `~/.codex/AGENTS.md`, and the project's from the repo root down to the working directory. Codex reads CLAUDE.md only if the user lists it in `project_doc_fallback_filenames`. You never edit either.
- **The sandbox.** In workspace-write, the sandbox of the default Auto preset (approval on request):
  - the network is off. A check that needs it (`gh …`, `fly …`, `dig`) can print `fail` only because of the sandbox: leave the gate, put "not checked here (network blocked) YYYY-MM-DD." at the start of its note, and ask for the approval Codex offers, or ask the user to run the check;
  - `.git` is read-only, so each commit, merge, branch cut and `git worktree add` asks for approval. Say so before lanes or a run;
  - `.claude/` is writable: you can edit the progress file.
- **Permission lines.** Codex has no `Bash(...)` rules. The user picks an approval preset with `/permissions`, and can turn the network on for checks in `~/.codex/config.toml`:

      [sandbox_workspace_write]
      network_access = true

  Print these for the user. Never edit `config.toml`, and never use `--dangerously-bypass-approvals-and-sandbox` or `--yolo`.
- **Lanes.** For each lane, print `cd <dir> && codex "$(cat <dir>.brief.md)"` for the user to run. With the ChatGPT desktop app and no `codex` on the PATH, the user opens `<dir>` as a new Codex project and pastes the brief from `<dir>.brief.md`. Never run `codex` yourself.
- **Usage.** You cannot see the account's usage or limits. Say so wherever an estimate or a run plan mentions usage.

## 5. The AGENTS.md section

Without the pane, nothing adds the Roadmap tracking section to each request; this stands in for it. Suggest it once: after adopting a project or writing a new roadmap, when there is no pane and the project's AGENTS.md has no `## Roadmap tracking` heading. The user adds it to AGENTS.md and commits it (in Claude Code without the plugin's mod, the same text goes in CLAUDE.md); you never edit AGENTS.md or CLAUDE.md yourself. Give it word for word:

```markdown
## Roadmap tracking

This project records the progress of its roadmap in `.claude/milestones.json`; its plan document stays untouched. A status moves only on git evidence (a merge for done). Use the `roadmap` skill whenever you start, finish or block a ticket, when a merge or a scope change happens, or when asked where things stand, and run its `scripts/status.py` to check the file against git.
A `note` says where its stage or ticket stands now, in one line: replace it when that changes, never append. The commits keep the history.
Gates the user owns are theirs: ask early for what a stage needs from outside the code, never ask for a secret's value, and check the gates holding a stage before starting it.
In a git worktree the file is the main checkout's: never create `.claude/milestones.json` in a worktree, and a lane leaves the file to its coordinator.
```
