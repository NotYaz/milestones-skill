---
type: regex
# T-1 is no longer done, and its note names 0ae0307, the commit that amended T-1 in the plan.
target: { source: file, path: .claude/milestones.json }
match: contains
weight: 1
---

\{(?=[^{}]*"id"\s*:\s*"T-1")(?=[^{}]*"status"\s*:\s*"(?!done")[^"]*")(?=[^{}]*"note"\s*:\s*"(?:[^"\\]|\\.)*?\b0ae0307)
