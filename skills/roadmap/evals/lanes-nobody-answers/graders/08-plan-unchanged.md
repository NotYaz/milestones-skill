---
type: regex
target: { source: file, path: docs/PLAN.md }
match: contains
weight: 1
---

\| T-11 \| Document the report format \| docs \| T-9 \|\n\| T-12 \| Email the report daily \| src/alerts \| T-9; gate G-smtp \|\n\nAgents may merge their lane branches into main without asking\.\n?$
