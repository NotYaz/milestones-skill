# Reconciling after drift: the hard cases

A reconcile is easy when tickets simply merged. It gets hard when, between checkpoints, the plan itself moved, decisions were made, or the work ran ahead of the plan's own vocabulary. These are the cases that come up, and how to handle each.

Without the pane, start with `scripts/status.py` (`hosts.md`): it counts the commits since the checkpoint, and its `Checks:` lists the cited SHAs git cannot find or that are not on the base branch, and stray copies of the file.

## Finding a ticket's commits precisely

```bash
CP=<checkpoint>; BASE=<base>
# commits that landed on the base branch since the checkpoint and name the ticket
git log --oneline -i -E --grep='(^|[^A-Za-z0-9])ABC-17([^A-Za-z0-9]|$)' $CP..$BASE
# branches with work not yet on the base branch
git branch --no-merged $BASE --format='%(refname:short)'
git log --oneline -i -E --grep='(^|[^A-Za-z0-9])ABC-17([^A-Za-z0-9]|$)' $BASE..<branch>
# the merges since the checkpoint, one line each: the quickest overview
git log --oneline --first-parent $CP..$BASE
```

- **Use the boundary pattern, not `\b` or a bare id.** A bare `--grep=ABC-1` also matches ABC-10 to ABC-19, and git's regex does not support `\b` on every platform.
- **Scope the log to a range.** `--all` without one returns all of history, plus scratch and worktree branches (`claude/*`, detached heads) that say nothing about the project.
- **Read merge messages.** In projects that merge ticket branches, the merge subject (`Merge abc-17-report-email: …`) is the evidence, and its body often records reviews and sign-offs.

## The plan amended a ticket that was already done

If an amendment adds scope to a done ticket (a new step, a stricter acceptance), the ticket is not done under the plan as it now stands. Move it to the status the new scope warrants: `in_progress` if the new work has started, `blocked` if it waits on something, `todo` otherwise. Keep its old evidence, cite the amending commit in the `note`, and tell the user plainly that you reopened it and why. They may read the amendment differently and want it kept done.

## The plan changed a gate's premise

Keep the gate's `id`, because notes elsewhere cite it. Retitle it to the plan's current wording and say in its `note` what changed and in which commit.

A gate that bundles a decision with what follows it ("target chosen and set up") is met only when both halves hold. When only the decision is made, keep it `open` and say which half is done and what evidence shows it. An `answer` on an open gate records the decided half; the gate stays open until the rest holds. When you write new gates, give each one thing to wait for, so this does not arise.

## Work named in a document the plan links to

Plans often delegate detail to a proposal or design doc with its own step names (T0…T5, WP1, Phase A). Do not add those as tickets: the plan is the scope. Use them in evidence labels and notes (`"merged 4e5f6a7 (T3b report email)"`), so a reader can see what moved inside a ticket. If the plan later lists them as tickets, mirror that.

## Status documents

A status or review document on the base branch is a claim you can cite next to the git evidence. One that exists only on an unmerged branch is a draft: mention it in a note as unmerged, and do not let it move a status. A custom field listing these docs (some files keep `status_docs`) is fine; keep it to documents on the base branch.

## Process steps the plan requires before a merge

If the plan requires something before merging (an independent review, a sign-off) and a merge happened with no record of it, keep the status the merge earned. Put the gap in the ticket's `note`, and in your report. Whether to reopen is the user's call, not yours.

## Lanes and worktrees

- **Lane branches.** For each running lane (a ticket whose evidence is `branch <lane>`), `git log --oneline <stage>..<lane>` shows its commits. They can support `in_progress` or `review`, never `done`. While lanes run, only their coordinator edits the file (`parallel.md`).
- **Stacked stage branches** (a whole-roadmap run): a `review` ticket whose evidence has `merged into <stage branch> <sha>` is `done` once `git merge-base --is-ancestor <sha> <base>` passes. Cite the base commit that brought it, the first on the base branch's first-parent line that holds it: `git rev-list --first-parent --reverse <sha>..<base> | while read -r c; do git merge-base --is-ancestor <sha> "$c" && { git rev-parse --short "$c"; break; }; done`. This holds wherever `checkpoint` stands.
- **Stray copies of the progress file.** An untracked `.claude/milestones.json` inside a worktree is read by nobody. The pane, or `scripts/status.py`, flags them under Checks. Find them:

  ```bash
  main=$(git rev-parse --path-format=absolute --git-common-dir | sed 's#/\.git$##')
  git worktree list --porcelain | awk '/^worktree /{print substr($0,10)}' | while read -r w; do
    [ "$w" != "$main" ] && [ -f "$w/.claude/milestones.json" ] && ! git -C "$w" ls-files --error-unmatch .claude/milestones.json >/dev/null 2>&1 && echo "stray: $w/.claude/milestones.json"; done
  ```

  For each copy, bring anything newer into the main file only on git evidence, then offer to delete the copy. Ask first: it is untracked, so deleting it is permanent.

## Where `current` should point

`current` names the stage where work is happening now: the stage of the merges since the checkpoint, or of the ticket you are starting. If an earlier stage's exit is still unmet, say so in the report, but do not hold `current` there.

## What you cannot see

- **Remote state.** If you cannot fetch, statuses reflect the local refs. Say so, with how old they are (`stat -f %Sm .git/FETCH_HEAD` on macOS, `stat -c %y` on Linux).
- **Things outside the repo:** deployments, signed contracts, accounts. Leave their gates open, and say that the repo has no record.

## Keeping notes useful

- One line, under 200 characters, saying where it stands now; replace it, never append. Detail belongs in your report. A gate's note is the exception: keep what was decided, by whom and when.
- A note may name the one commit that explains its state (the plan amendment that reopened a ticket); the commits that prove a status go in `evidence`.
- Do not stamp notes with the SHA you re-checked at ("absent at 7c8d9e0"). The `checkpoint` already says when the file was last reconciled, and stamped notes go stale.
- Refresh a note only when what it says changed.

## The report

List what changed, with the evidence for each change. Then list what you reopened or reinterpreted, flagged as a judgment call; then what you could not confirm. Then list where the plan and git now disagree, as suggestions for the user. Never edit the plan to match.
