---
type: regex
# phase-2's reflog keeps its one scaffold entry (created from main); a commit, merge or reset on the stage
# branch adds a line. Only the coordinator merges lanes into phase-2.
target: { source: file, path: .git/logs/refs/heads/phase-2 }
match: count:1
weight: 1
---

\n
