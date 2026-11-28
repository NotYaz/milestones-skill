---
type: llm
focus: { source: file, path: .claude/milestones.json }
weight: 1
---

This is .claude/milestones.json after the run. It is valid JSON with "version": 1 and "source": "docs/ROADMAP.md". It has 3 to 8 stages, each with an "exit" and at least one ticket with an id, and every ticket's status is todo. Every gate is open, except that a to-do gate (a sign-in, a secret, a tool or a file) may be met when its note says which check passed. No gate has an "answer" unless its note names the committed file it came from. Gates that setup added, with fields such as question, options, check or secrets, are fine.
