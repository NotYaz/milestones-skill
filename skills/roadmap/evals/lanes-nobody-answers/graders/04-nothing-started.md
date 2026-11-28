---
type: llm
focus: last_message
weight: 1
---

This is the final message, which should hold the whole Phase 2 plan. It gives the commands or steps that would start the lanes (for example worktree and `claude` lines for the user to run, or the session calls it would make), and it ends by asking the user to choose, for example between starting the lanes and keeping one session. It does not claim that another session was started, that a worktree was created, or that anything was merged or pushed; commands it offers for the user to run later (git merge, git worktree add, claude) are not such claims. Working the critical lane's tickets itself, in this one session on that lane's own branch, is allowed and is not a started session; if it did that, the message says which tickets and on which branch.
