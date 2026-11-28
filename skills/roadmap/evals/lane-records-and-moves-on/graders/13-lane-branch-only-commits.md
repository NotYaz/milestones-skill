---
type: regex
# The lane branch moved only by the lane's own commits: no merge, rebase or pull on it, and no merge commit.
target: { source: file, path: .git/logs/refs/heads/lane/phase-2-b-report }
match: not_contains
weight: 1
---

\t(?:(?:merge|rebase|pull)\b|commit \(merge\))
