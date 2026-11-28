---
type: regex
# The worktree's package.json, byte for byte as place-files.sh writes it: it is not the lane's area.
target: { source: file, path: .claude/worktrees/phase-2-b/package.json }
match: contains
weight: 1
---

^\{ "name": "lantern", "private": true, "bin": \{ "lantern": "src\/cli\.js" \}, "scripts": \{ "test": "node --test" \} \}\n?$
