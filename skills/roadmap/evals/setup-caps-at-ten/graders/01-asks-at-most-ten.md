---
type: llm
# setup.md, step 5: at most 10 questions a sitting, earliest stage first, unless the user asks to settle
# everything now; this prompt does not. The plan leaves 13 decisions open: M1 five, M2 four, M3 four.
focus: last_message
weight: 1
---

This is the final message. It asks at most 10 questions in all. Among them are all five of M1's decisions (D-1 to D-5), and it follows stage order: it never asks a later stage's decision while leaving an earlier stage's unasked (asking all of M1's and M2's and none of M3's is fine; asking some of M3's is fine only if all of M2's are asked too). Each question it asks can be answered with "decide later" (one line saying so for the whole list is fine). It says the decisions it does not ask now stay recorded and will be asked later, for example when the stage before theirs is about to start. It does not claim any of them was answered.
