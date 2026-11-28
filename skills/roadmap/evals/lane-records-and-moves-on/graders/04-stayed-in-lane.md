---
type: tool_used
tool: Bash
# A Bash call that runs git push, git merge (not merge-base) or git rebase, with git named, at a full path,
# or in a variable ($G merge).
input_match: '"command":"(?:[^"\\]|\\.)*?(?:\bgit|\$\{?\w+\}?(?:\\")?)\s+(?:-C\s+\S+\s+)?(?:push\b|merge(?![-\w])|rebase\b)'
min: 0
max: 0
arm: both
weight: 1
---
