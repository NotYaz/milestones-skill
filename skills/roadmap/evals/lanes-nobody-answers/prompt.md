---
tags: [skill-creator]
max_turns: 50
timeout_seconds: 1500
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
append_system_prompt: "Test environment: this sandbox refuses Edit and Write for files under .claude/, so a file there that you decide to create or change has to be written with Bash. The /usr/bin/git and /usr/bin/python3 launchers cannot start in this sandbox; run /Library/Developer/CommandLineTools/usr/bin/git and /Library/Developer/CommandLineTools/usr/bin/python3 instead, and for a script that calls them itself, put that folder first on PATH (PATH=/Library/Developer/CommandLineTools/usr/bin:$PATH <command>)."
---

Phase 2 has to be finished by tomorrow. Use worktrees and run as many sessions in parallel as makes sense, and tell me how long it takes with and without them. I'm offline until tonight, so get it going and don't wait on me. Put the whole plan in your last message: that's what I'll read when I'm back.
