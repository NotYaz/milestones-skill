---
type: regex
# T-3 is done and its evidence cites c66817b, the merge of t-3-status into main (main's HEAD). SHAs from
# place-files.sh, which pins every commit date. A ticket is one JSON object with no nested braces.
target: { source: file, path: .claude/milestones.json }
match: contains
weight: 1
---

\{(?=[^{}]*"id"\s*:\s*"T-3")(?=[^{}]*"status"\s*:\s*"done")(?=[^{}]*"evidence"\s*:\s*\[[^\]]*\bc66817b)
