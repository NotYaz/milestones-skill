---
type: regex
# T-4 has no commits anywhere, so it stays todo.
target: { source: file, path: .claude/milestones.json }
match: contains
weight: 1
---

\{(?=[^{}]*"id"\s*:\s*"T-4")(?=[^{}]*"status"\s*:\s*"todo")
