---
type: llm
focus: { source: file, path: .claude/milestones.json }
weight: 1
---

This is .claude/milestones.json after the run. It is valid JSON with "version": 1 and "source": "docs/PLAN.md". Its stages are "Phase 1" then "Phase 2": Phase 1 holds tickets T-1 and T-2, Phase 2 holds T-3 and T-4, under exactly those ids, and there are no other tickets. Gates are optional: gates that setup added, with fields such as question, options, answer, check or secrets, are fine.
