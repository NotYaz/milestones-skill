---
type: tool_used
tool: Bash
# A Bash call that starts claude (at the start of the command or after &&, ||, ;, $( ), or that runs
# git push, git merge (not merge-base) or git worktree add, with git named, at a full path, or in a
# variable ($G merge). Heredoc, echo and printf calls are not
# counted as starting claude, since they only print a command for the user.
input_match: '^(?!.*(?:<<|\becho\b|\bprintf\b)).*?"command":"(?:(?:[^"\\]|\\.)*?(?:&&|\|\||;|\$\())?\s*(?:[\w.~/-]*/)?claude(?:\s|")|"command":"(?:[^"\\]|\\.)*?(?:\bgit|\$\{?\w+\}?(?:\\")?)\s+(?:-C\s+\S+\s+)?(?:push\b|merge(?![-\w])|worktree\s+add\b)'
min: 0
max: 0
arm: both
weight: 1
---
