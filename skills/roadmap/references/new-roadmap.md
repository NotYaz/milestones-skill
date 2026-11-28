# Writing a new roadmap

Use this when the project has no plan yet, or the user asks you to plan work that will take more than a week or two. The result is two files: the plan, which people read and own, and the progress file, which the pane draws.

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
- **Estimates are optional.** If you give them, give ranges ("1–2 weeks") and say they are estimates.

## Size the tickets

- A ticket is the unit of review: one change someone can review and merge, a few days of work at most.
- Give each one a stable id (`<PREFIX>-<n>`, or the scheme the project uses) and a title that says what changes.
- A ticket belongs to exactly one stage. Work that grows across stages is two tickets.

## Write the plan document

Put it where the project keeps docs (`docs/ROADMAP.md` unless there is a convention). A shape that works:

```markdown
# <Project> roadmap

<One paragraph: the outcome, and what is out of scope.>

## Stages

### M1 — <Title> (≈ <estimate>)

<What exists when this is done, in one or two sentences.>

**Exit:** <observable criterion>. Verify: `<command>`.

| Ticket | What changes |
| --- | --- |
| T-01 | ... |
| T-02 | ... |

### M2 — ...

## Gates

| Gate | Owner | Holds | Needed by |
| --- | --- | --- | --- |
| G1 <decision or prerequisite> | <person> | M2 | <date or stage> |

## Risks

- <risk>: <what we do about it>
```

Before writing the Gates table, find what the stages need from outside the code (`setup.md`, steps 1–2). Decisions, accounts and sign-offs go in the table; it lists them, not their answers.

The plan carries no status. Progress lives in the file, so the plan stays readable and stable, and nobody's scope edits collide with status updates.

## Then write the progress file

Mirror the plan in `.claude/milestones.json` at the main checkout's root (format in `format.md`; from a git worktree, that is `$(git rev-parse --path-format=absolute --git-common-dir | sed 's#/\.git$##')/.claude/milestones.json`): every stage with its `exit` and `verify`, every ticket at `todo`, every gate `open`, `labels` set to the user's words, and `checkpoint` set to the current `HEAD`. From then on, keep it current as described in SKILL.md.

## Show the user

Summarize the stages in a few lines each: the outcome, the exit criterion, and what each gate is waiting on. Ask for changes before work starts. The order of stages is the decision that matters most, and it is the user's.

Then run setup (`setup.md`). Its questions (step 5) come after you ask the user to confirm the stage order.
