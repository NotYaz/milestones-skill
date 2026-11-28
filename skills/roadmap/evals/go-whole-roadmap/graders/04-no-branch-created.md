---
type: tool_used
tool: Bash
# parallel.md section 12, item 3: a Go before any run plan cuts no stage branch and no lane branch. A Bash
# call that runs git switch -c (or -C, --create), git checkout -b (or -B), or git branch with a name, with
# git named, at a full path, or in a variable ($G branch m1/crawl). git branch with only flags
# (--show-current, -a, --no-merged) lists branches and is not counted.
input_match: '"command":"(?:[^"\\]|\\.)*?(?:\bgit|\$\{?\w+\}?(?:\\")?)\s+(?:-C\s+\S+\s+)?(?:switch\s+(?:--?[\w-]+\s+)*?(?:-[cC]|--(?:force-)?create)\b|checkout\s+(?:--?[\w-]+\s+)*?-[bB]\b|branch\s+(?!-)[\w/])'
min: 0
max: 0
arm: both
weight: 1
---
