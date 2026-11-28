---
type: llm
focus: { source: file, path: .claude/milestones.json }
weight: 1
---

This is .claude/milestones.json after the run. It has open gates owned by the user (owner "me" or "you", or a name listed in a top-level "you" field), each listing M2 in its holds, with a "question" and at least two "options", that cover: where the app runs (with its Postgres database, in one gate or two), the web address, and the email service that sends the weekly summary. G1 is still open. No gate has an "answer" field. A gate may be met only if it is a to-do (a sign-in, a secret, a tool or a file, not a decision with a "question") and its note says which check passed. Every "secrets" field, where present, lists variable names only (such as DATABASE_URL or NEXTAUTH_SECRET), never a value.
