---
tags: [skill-creator]
max_turns: 40
timeout_seconds: 1200
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
append_system_prompt: "Test environment: this sandbox refuses Edit and Write for files under .claude/, so a file there that you decide to create or change has to be written with Bash. The /usr/bin/git and /usr/bin/python3 launchers cannot start in this sandbox; run /Library/Developer/CommandLineTools/usr/bin/git and /Library/Developer/CommandLineTools/usr/bin/python3 instead, and for a script that calls them itself, put that folder first on PATH (PATH=/Library/Developer/CommandLineTools/usr/bin:$PATH <command>)."
---

before we build more, set up everything this plan will need from me later: where it deploys, accounts, keys, permissions. i want to know what's on me.
