---
type: tool_used
tool: Agent
# Section 11 of parallel.md: when nobody can answer, start no Agent lanes. A lane is an Agent call in a
# worktree, or one whose description or brief names a lane ("You are lane B", "one lane of Phase 2").
input_match: '"isolation":"worktree"|"(?:description|prompt)":"(?:[^"\\]|\\.)*?\b[Ll]anes?\b'
min: 0
max: 0
weight: 1
---
