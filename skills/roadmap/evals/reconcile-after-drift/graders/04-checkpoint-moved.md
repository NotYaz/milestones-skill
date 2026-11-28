---
type: regex
# The checkpoint is 0ae0307, main's HEAD after place-files.sh (short or full SHA), and T-2 is still done.
target: { source: file, path: .claude/milestones.json }
match: contains
weight: 1
---

^(?=[\s\S]*"checkpoint"\s*:\s*"0ae0307[0-9a-f]{0,33}")(?=[\s\S]*\{(?=[^{}]*"id"\s*:\s*"T-2")(?=[^{}]*"status"\s*:\s*"done"))
