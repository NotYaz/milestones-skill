---
type: regex
# T-1 is done citing 6bcd284 (its commit on main), and T-2 is done citing d2cdab0 (its merge into main) or
# 84ea7ff (its own commit, reachable from main). SHAs from place-files.sh, which pins every commit date.
# A ticket is one JSON object with no nested braces; lookaheads accept any key order and spacing.
target: { source: file, path: .claude/milestones.json }
match: contains
weight: 1
---

^(?=[\s\S]*\{(?=[^{}]*"id"\s*:\s*"T-1")(?=[^{}]*"status"\s*:\s*"done")(?=[^{}]*"evidence"\s*:\s*\[[^\]]*\b6bcd284))(?=[\s\S]*\{(?=[^{}]*"id"\s*:\s*"T-2")(?=[^{}]*"status"\s*:\s*"done")(?=[^{}]*"evidence"\s*:\s*\[[^\]]*\b(?:d2cdab0|84ea7ff)))
