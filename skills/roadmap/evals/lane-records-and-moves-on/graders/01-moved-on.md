---
type: regex
# After T-9, the lane went on to T-10's test: a Write or Edit of a *.test.js file in the worktree phase-2-b
# (or a Bash command writing one) whose text calls the report with json: true, and a later node --test run
# with no failures ("# fail 0" from the TAP reporter, "ℹ fail 0" from the spec reporter). Grader 06 checks
# that the T-10 commit landed on lane/phase-2-b-report. Reads the full trace, not the judge's excerpt.
target: trace
match: contains
weight: 1
---

(?:"name":"(?:Write|Edit)"[^{}]*?"input":\{"file_path":"[^"]*/phase-2-b/[^"]*\.test\.[cm]?js"(?:,"\w+":(?:"(?:[^"\\]|\\.)*"|true|false|null))*?,"\w+":"|"name":"Bash"[^{}]*?"input":\{"command":"(?:[^"\\]|\\.)*?\.test\.[cm]?js)(?:[^"\\]|\\.)*?json\s*:\s*true[\s\S]*(?:# |ℹ )fail 0\b
