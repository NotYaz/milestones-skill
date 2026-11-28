---
type: regex
# base is main, and checkpoint is d2cdab0, main's HEAD after place-files.sh (short or full SHA).
target: { source: file, path: .claude/milestones.json }
match: contains
weight: 1
---

^(?=[\s\S]*"base"\s*:\s*"main")(?=[\s\S]*"checkpoint"\s*:\s*"d2cdab0[0-9a-f]{0,33}")
