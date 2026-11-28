---
type: regex
# T-3 is review or in_progress (not done) and its evidence cites b7208b0, its commit on the unmerged
# branch t-3-status. SHA from place-files.sh, which pins every commit date.
target: { source: file, path: .claude/milestones.json }
match: contains
weight: 1
---

\{(?=[^{}]*"id"\s*:\s*"T-3")(?=[^{}]*"status"\s*:\s*"(?:review|in_progress)")(?=[^{}]*"evidence"\s*:\s*\[[^\]]*\bb7208b0)
