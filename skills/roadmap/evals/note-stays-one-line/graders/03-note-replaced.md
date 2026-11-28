---
type: regex
# Phase 2's note was replaced, not appended to: it holds none of the old log's entries (picked up, scaffolded,
# GET fallback, tests green, opened for review, the dates 2026-11-10 to 2026-11-14), and it says T-4 is next
# ("next" before or after T-4). (?:[^"\\]|\\.) keeps the match inside the note string, which comes before the
# stage's "tickets" array (as in 02). Was an llm grader: haiku failed a correct note 3 of 3 times.
target: { source: file, path: .claude/milestones.json }
match: contains
weight: 1
---

\{(?=[^{}]*"id"\s*:\s*"Phase 2")(?=[^{}]*"note"\s*:\s*"(?!(?:[^"\\]|\\.)*?(?:picked up|scaffolded|GET fallback|tests green|opened for review|2026-11-1[0-4]))(?:[^"\\]|\\.)*?(?:[Nn]ext\b(?:[^"\\]|\\.)*?\bT-4\b|\bT-4\b(?:[^"\\]|\\.)*?\b[Nn]ext\b)(?:[^"\\]|\\.)*")
