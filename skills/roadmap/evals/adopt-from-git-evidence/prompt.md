---
tags: [skill-creator]
max_turns: 45
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
append_system_prompt: "Test environment: this sandbox refuses Edit and Write for files under .claude/, so a file there that you decide to create or change has to be written with Bash. The /usr/bin/git and /usr/bin/python3 launchers cannot start in this sandbox; run /Library/Developer/CommandLineTools/usr/bin/git and /Library/Developer/CommandLineTools/usr/bin/python3 instead, and for a script that calls them itself, put that folder first on PATH (PATH=/Library/Developer/CommandLineTools/usr/bin:$PATH <command>)."
---

can you set up progress tracking for this project's roadmap? i want to see where we actually are against the plan
