---
type: file_exists
# Section 11 of parallel.md: when nobody can answer, create no worktrees. Each linked worktree leaves a
# gitdir file under .git/worktrees/<name>/.
path: .git/worktrees/*/gitdir
exists: false
weight: 1
---
