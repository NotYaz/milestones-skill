---
type: regex
# The progress file names the plan it mirrors and has a checkpoint: a commit SHA (4bc9468, the scaffold's
# only commit, unless the run committed the plan first).
target: { source: file, path: .claude/milestones.json }
match: contains
weight: 1
---

^(?=[\s\S]*"source"\s*:\s*"docs/ROADMAP\.md")(?=[\s\S]*"checkpoint"\s*:\s*"[0-9a-f]{7,40}")
