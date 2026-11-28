---
type: regex
# T-3's status is anything but done. A ticket is one JSON object with no nested braces.
target: { source: file, path: .claude/milestones.json }
match: contains
weight: 1
---

\{(?=[^{}]*"id"\s*:\s*"T-3")(?=[^{}]*"status"\s*:\s*"(?!done")[^"]*")
