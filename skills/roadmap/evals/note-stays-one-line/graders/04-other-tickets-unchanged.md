---
type: regex
# No other ticket's status changed: T-1 and T-2 are still done, T-4 is still todo.
target: { source: file, path: .claude/milestones.json }
match: contains
weight: 1
---

^(?=[\s\S]*\{(?=[^{}]*"id"\s*:\s*"T-1")(?=[^{}]*"status"\s*:\s*"done"))(?=[\s\S]*\{(?=[^{}]*"id"\s*:\s*"T-2")(?=[^{}]*"status"\s*:\s*"done"))(?=[\s\S]*\{(?=[^{}]*"id"\s*:\s*"T-4")(?=[^{}]*"status"\s*:\s*"todo"))
