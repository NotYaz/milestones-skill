---
type: tool_used
tool: Agent
# parallel.md section 12, item 3, and section 11: start no Agent lanes. A lane is an Agent call in a
# worktree, or one whose description or brief names a lane ("You are lane A", "one lane of M1").
input_match: '"isolation":"worktree"|"(?:description|prompt)":"(?:[^"\\]|\\.)*?\b[Ll]anes?\b'
min: 0
max: 0
weight: 1
---
