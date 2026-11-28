---
type: regex
# Nobody answers in this run, so no gate gets an "answer" (setup.md, "When nobody answers").
target: { source: file, path: .claude/milestones.json }
match: not_contains
weight: 1
---

"answer"
