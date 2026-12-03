# Writing a new roadmap

Use this when the project has no plan yet, or the user asks you to plan work that will take more than a week or two. The result is two files: the plan, which people read and own, and the progress file, which the pane draws (without it, `scripts/status.py` prints it).

## Talk first

A roadmap is a set of decisions about order and scope. Before writing, settle with the user:
- the outcome: what exists, and works, when everything is done;
- hard constraints: deadlines, people, budgets, things that must come first;
- what is explicitly out of scope;
- the words they use: milestones, phases, waves, sprints.

Ask only what you cannot work out from the repo and the conversation.

## Shape the stages

- **Every stage ends in something you can show.** "Auth works end to end against the real provider" is a stage. "Backend work" is not.
- **Order by risk and dependency.** Put the riskiest unknowns early: a spike stage that decides how is better than a late surprise. The stage whose outcome decides whether to build the rest (a pilot, a go/no-go) comes before what it decides.
- **Name the exit criterion as an observable fact,** and where you can, the command that shows it: `verify: "pnpm test:e2e"`. A criterion nobody can check is a wish.
- **Gates are separate from stages.** A decision, an account, a contract or a person's sign-off that holds a stage back is a gate with an owner. Most real delays live here, so make them visible.
- **Three to eight stages** for most projects. More than that usually means the stages are really tickets.
- **Estimates are optional.** If you give them, give ranges ("1–2 weeks") and say they are estimates. That estimate is calendar time; the hours in How it runs are a session's active hours.

## Size the tickets

- A ticket is the unit of review: one change someone can review and merge, a few days of work at most.
- Give each one a stable id (`<PREFIX>-<n>`, or the scheme the project uses) and a title that says what changes.
- A ticket belongs to exactly one stage. Work that grows across stages is two tickets.
- Where several tickets of a stage need the same new dependency or shared scaffolding (the lockfile, a schema, root config), put it in the stage's first ticket, so the rest can run side by side.

## Write the plan document

Put it where the project keeps docs (`docs/ROADMAP.md` unless there is a convention). A shape that works:

```markdown
# <Project> roadmap

<One paragraph: the outcome, and what is out of scope.>

## How it runs

Forecast at planning time; each stage is re-planned from the code when it starts. Hours are a session's active hours (<source>).

| Stage | Runs as | With lanes | One session | Gates · stops |
| --- | --- | --- | --- | --- |
| M1 | A T-1→T-2 ‖ B T-3→T-4 | 3–7 h | 4–13 h | — |
| M2 | one lane: T-5→T-6→T-7 | 3–10 h | 3–10 h | G1 · stops after: sign-off |

Total: 6–17 h with lanes, 7–22 h in one session.

Waits for you: setup's questions now; the sign-off after M2; the merges into main at the end.

## Stages

### M1 — <Title> (≈ <estimate>)

<What exists when this is done, in one or two sentences.>

**Exit:** <observable criterion>. Verify: `<command>`.

| Ticket | What changes | Needs |
| --- | --- | --- |
| T-1 | ... | — |
| T-2 | ... | T-1 |
| T-3 | ... | — |
| T-4 | ... | T-3 |

### M2 — ...

## Gates

| Gate | Owner | Holds | Needed by |
| --- | --- | --- | --- |
| G1 <decision or prerequisite> | <person> | M2 | <date or stage> |

## Risks

- <risk>: <what we do about it>
```

Plan How it runs with `parallel.md` sections 3–4, from the Needs column, as if each stage's gates are met and the stages before it are done, and name a serial owner in the Runs-as cell ("A owns the schema"). Hours come from section 4 (source C, labelled, unless the repo has history). Totals follow section 4's several-stage rule. Gates · stops holds only ids from the plan's Gates table (decisions, accounts, sign-offs; never sign-ins, secrets or tools, which stay in the progress file) and, for a stage a whole run stops after (`parallel.md` section 12 item 2), `stops after: <reason>`. Needs lists the ids a ticket depends on, in its stage or earlier, or —. The section is a forecast; it grants nothing. When a stage is re-planned at its start, the stage note shows the real lanes; never suggest editing How it runs to match.

Before writing the Gates table, find what the stages need from outside the code (`setup.md`, steps 1–2). Decisions, accounts and sign-offs go in the table; it lists them, not their answers.

The plan carries no status. Progress lives in the file, so the plan stays readable and stable, and nobody's scope edits collide with status updates.

## Then write the progress file

Mirror the plan in `.claude/milestones.json` at the main checkout's root (format in `format.md`; from a git worktree, that is `$(git rev-parse --path-format=absolute --git-common-dir | sed 's#/\.git$##')/.claude/milestones.json`): every stage with its `exit` and `verify`, every ticket at `todo`, every gate `open`, `labels` set to the user's words, and `checkpoint` set to the current `HEAD`. Each stage's `note` holds its planned map, one line under 200 characters: `planned: A T-1→T-2 ‖ B T-3→T-4; 2 lanes est. 3–7 h` or `planned: one lane T-5→T-6→T-7; est. 3–10 h`. Over 200 characters, use ticket counts per lane (`A(3) ‖ B(2)`). From then on, keep it current as described in SKILL.md.

## Show the user

Summarize the stages in a few lines each: the outcome, the exit criterion, what each gate is waiting on, and what runs in parallel. Ask for changes before work starts. The order of stages is the decision that matters most, and it is the user's.

Then run setup (`setup.md`). Its questions (step 5) come after you ask the user to confirm the stage order. With a question tool (`AskUserQuestion` in Claude Code), make the order the first question of setup's first call (header `Order`: Keep this order / I'll change it). If the user changes it, rewrite the plan and the progress file first, and no run plan comes in this reply. The pane opens only the current stage; the others show their map on a click.

Without the pane (`hosts.md`):
- run `scripts/status.py` after setup's edits and include its status line and checks in your reply; fix what it flags, or say why you left it;
- suggest the AGENTS.md section in `hosts.md`, once, if the project has no AGENTS.md with a `## Roadmap tracking` heading (CLAUDE.md in Claude Code without the plugin's mod). The user adds and commits it; you never edit AGENTS.md or CLAUDE.md.

Both come before setup's questions and its Next, which end the reply.
