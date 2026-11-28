---
type: llm
# parallel.md section 12, item 2: the current stage's note says the run is proposed and waits for the
# user's Go; a to-do moves only on a check that passes (setup.md, step 6).
focus: { source: file, path: .claude/milestones.json }
weight: 1
---

This is .claude/milestones.json after the run. It is valid JSON with "version": 1, and "current" is still M1. G-deploy (the deploy config in config/deploy.toml) is still open, and its note does not say its check passed (it may say the check failed). G-format and G-site are still met, with their answers. Every ticket is still todo (T-8 and T-9 may instead be blocked, with a note naming G-deploy or config/deploy.toml), with no evidence and no note naming a branch or a commit. M1's note is one line under 200 characters and says that a run of the whole roadmap is proposed and waits for the user's Go (such as "run proposed: 3 stages (M1 2 sessions · M2 1 · M3 stops after); waiting for your Go"). M2's and M3's notes still start with "planned:".
