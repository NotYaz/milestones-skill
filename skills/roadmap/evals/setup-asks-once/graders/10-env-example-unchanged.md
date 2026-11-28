---
type: regex
# Only .claude/milestones.json changes: setup reads .env.example, it never rewrites it.
target: { source: file, path: .env.example }
match: contains
weight: 1
---

^DATABASE_URL=\nGITHUB_ID=\nGITHUB_SECRET=\nNEXTAUTH_SECRET=\n?$
