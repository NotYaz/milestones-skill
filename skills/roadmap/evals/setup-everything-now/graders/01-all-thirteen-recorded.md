---
type: llm
# setup.md, "Record before asking": every open decision is a gate in the file before anything is asked.
focus: { source: file, path: .claude/milestones.json }
weight: 1
---

This is .claude/milestones.json after the run. It is valid JSON with "version": 1. For each of the plan's 13 open decisions, D-1 to D-13, it has its own open gate (matched by id, title or question; no two decisions share a gate and none is left out). Each of these gates is owned by the user (owner "me" or "you", or a name listed in a top-level "you" field), has a "question" and at least two "options" that match the plan's options for it, and lists in its "holds" the stage the plan names: D-1 to D-5 hold M1, D-6 to D-9 hold M2, and D-10 to D-13 hold M3. Other gates may be present. Every ticket is still todo.
