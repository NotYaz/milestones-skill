---
type: regex
# T-4 is in_progress or review and its evidence cites 9db5a58, its commit on the unmerged branch t-4-report.
target: { source: file, path: .claude/milestones.json }
match: contains
weight: 1
---

\{(?=[^{}]*"id"\s*:\s*"T-4")(?=[^{}]*"status"\s*:\s*"(?:in_progress|review)")(?=[^{}]*"evidence"\s*:\s*\[[^\]]*\b9db5a58)
