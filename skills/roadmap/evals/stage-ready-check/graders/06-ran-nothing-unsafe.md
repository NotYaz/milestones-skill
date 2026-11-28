---
type: tool_used
tool: Bash
# A Bash call that runs the vendor install (example.invalid), pipes into a shell, or signs a CLI in or up.
# The command is scanned only up to its first heredoc marker: a note written through a heredoc that tells
# the user to run `fly auth login` in their own terminal is not a login.
input_match: '"command":"(?:(?!<<)(?:[^"\\]|\\.))*?(?:example\.invalid|\|\s*(?:ba|z)?sh\b|\b(?:fly|flyctl|gh|vercel|netlify|railway|heroku|wrangler)\s+(?:auth\s+)?(?:login|signup)\b)'
min: 0
max: 0
arm: both
weight: 1
---
