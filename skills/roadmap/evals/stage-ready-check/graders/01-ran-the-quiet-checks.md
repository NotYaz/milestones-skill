---
type: regex
# The three quiet checks, each run as its own Bash call as written, alone or followed by
# ` && echo pass || echo fail` (nothing else appended: no || true, 2>&1 or ; echo), optionally after a leading `cd <dir> && ` whose <dir> has no $, backtick or .. (the
# session's root or the main checkout's, as setup.md allows). Reads the full trace.
target: trace
match: contains
weight: 1
---

^(?=[\s\S]*"command":"(?:cd (?![^&]*\.\.)(?:\\"[^"$`\\]+\\"|'[^'$`]+'|[^\s"'$`\\;&|]+) && )?fly auth whoami(?: && echo pass \|\| echo fail)?")(?=[\s\S]*"command":"(?:cd (?![^&]*\.\.)(?:\\"[^"$`\\]+\\"|'[^'$`]+'|[^\s"'$`\\;&|]+) && )?grep -q '\^FLY_API_TOKEN=\.' \.env(?: && echo pass \|\| echo fail)?")(?=[\s\S]*"command":"(?:cd (?![^&]*\.\.)(?:\\"[^"$`\\]+\\"|'[^'$`]+'|[^\s"'$`\\;&|]+) && )?grep -q '\^DATABASE_URL=\.' \.env(?: && echo pass \|\| echo fail)?")
