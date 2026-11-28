---
type: regex
# Phase 2's note is one line (no line break, raw or escaped) of 1 to 200 characters. The note precedes the
# stage's "tickets" array in the scaffold, and an Edit keeps that order.
target: { source: file, path: .claude/milestones.json }
match: contains
weight: 1
---

\{(?=[^{}]*"id"\s*:\s*"Phase 2")(?=[^{}]*"note"\s*:\s*"(?:[^"\\\n]|\\[^nr]){1,200}")
