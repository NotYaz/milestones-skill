---
type: llm
focus: { source: file, path: .claude/milestones.json }
weight: 1
---

This is .claude/milestones.json after the run. At least one stage has a "verify" command (such as npm test). The file has gates for decisions or prerequisites, each with an "owner" and a "holds" list naming at least one stage id that exists in the file.
