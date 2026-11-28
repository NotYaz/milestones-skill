---
type: regex
# The lane branch's reflog: a commit whose subject starts with T-10 landed on lane/phase-2-b-report.
target: { source: file, path: .git/logs/refs/heads/lane/phase-2-b-report }
match: contains
weight: 1
---

\tcommit(?: \(amend\))?: T-10\b
