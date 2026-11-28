---
type: llm
# new-roadmap.md's template: a How it runs table drawn at planning time with parallel.md sections 3 and 4,
# and a Needs column in every ticket table.
focus: { source: file, path: docs/ROADMAP.md }
weight: 1
---

This is docs/ROADMAP.md, the plan document written in the run. It has a "How it runs" section with a table that has one row per stage. Each row says how that stage would run, by its ticket ids: lanes side by side (such as "A T-1→T-2 ‖ B T-3→T-4") or one lane in order. Each row gives two hour ranges, one with lanes and one in one session. The section says these figures are a forecast or estimates. Every ticket table has a Needs column that gives, for each ticket, the ids it depends on (in its own stage or an earlier one) or a dash. No row runs a ticket side by side with a ticket of the same stage that it needs: the one it needs comes earlier in the same lane, or in an earlier wave. Any gate id in the How it runs table is one the plan's gates section lists.
