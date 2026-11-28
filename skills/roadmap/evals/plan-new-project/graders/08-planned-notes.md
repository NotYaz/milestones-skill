---
type: llm
# new-roadmap.md, "Then write the progress file": each stage's note holds its planned map in one line.
# Gate notes may run longer (format.md) and are not judged here.
focus: { source: file, path: .claude/milestones.json }
weight: 1
---

This is .claude/milestones.json after the run. Every stage has a "note" that starts with "planned:" and gives that stage's planned lanes, by its own ticket ids in order (such as "planned: A T-1→T-2 ‖ B T-3→T-4; 2 lanes est. 3–7 h" or "planned: one lane T-5→T-6→T-7; est. 3–10 h") or by ticket counts per lane (such as "A(3) ‖ B(2)"), with an hour estimate. The current stage's note (the "current" field's stage, or the first stage) may instead say that a run of the roadmap is proposed and waits for the user's Go. Each stage note is one line, with no line break, and under 200 characters. Gate notes are not judged here.
