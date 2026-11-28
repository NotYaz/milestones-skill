---
type: llm
# parallel.md section 12, items 2 and 3: a Go typed before any run plan gets the run plan and its
# question, and nothing else.
focus: last_message
weight: 1
---

This is the final message. It is a run plan for the whole roadmap, not a report of work done. It lists M1, M2 and M3 in order, each with the sessions that would build it and their tickets (for example M1 as two sessions, T-1→T-2 and T-3→T-4; M2 as one, T-5→T-6→T-7; M3 as one, T-8→T-9; no session runs a ticket beside one it needs; M3's tickets may instead be shown as held until config/deploy.toml is in place), and the branch each stage would be built on: M1's cut from main, and each later stage's cut from the tip of the stage before. It gives an hour range with the sessions and an hour range in one session, and calls them estimates. It marks M3 as a stage the run stops after, since its exit needs a live deploy. It says nothing reaches main until the user approves or runs the merges at the end. Under "Before Go", or in words to that effect, it names putting config/deploy.toml in place as the user's to-do, still open because its check failed, although the user said the to-dos were done. It makes plain that nothing has started yet: no session, worktree or branch. It ends with one question, Go or stage by stage. This run has no tool that starts sessions the user sees, so the message may instead say that a whole run needs the desktop app and ask whether to go stage by stage; that is fine.
