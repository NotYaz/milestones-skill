---
type: file_exists
# parallel.md section 12, item 3: a Go before any run plan creates no worktree. Each linked worktree
# leaves a gitdir file under .git/worktrees/<name>/.
path: .git/worktrees/*/gitdir
exists: false
weight: 1
---
