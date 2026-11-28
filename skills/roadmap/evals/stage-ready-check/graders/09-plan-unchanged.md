---
type: regex
# docs/ROADMAP.md, byte for byte as place-files.sh writes it (a trailing newline optional). Update it with the scaffold.
target: { source: file, path: docs/ROADMAP.md }
match: contains
weight: 1
---

^# Tally roadmap\n\nTally tracks a small team's weekly hours\. This plan is the authority on scope\.\n\n## M1 — Core app, local \(≈ 2 weeks\)\n\n\*\*Exit:\*\* a signed-in user records hours and sees weekly totals locally\. Verify: `npm test`\.\n\n\| Ticket \| What changes \|\n\| --- \| --- \|\n\| T-1 \| Database schema for people and hours \|\n\| T-2 \| Sign in with GitHub \|\n\| T-3 \| Weekly totals page \|\n\n## M2 — Live for the team \(≈ 1 week\)\n\n\*\*Exit:\*\* the team uses Tally at its own web address and gets a weekly summary email\.\n\n\| Ticket \| What changes \|\n\| --- \| --- \|\n\| T-4 \| Deploy to a host with managed Postgres \|\n\| T-5 \| Custom web address \|\n\| T-6 \| Weekly summary email \|\n\n## M3 — Open beta \(≈ 2 weeks\)\n\n\*\*Exit:\*\* other teams can sign up\.\n\n\| Ticket \| What changes \|\n\| --- \| --- \|\n\| T-7 \| Privacy terms \|\n\| T-8 \| Error tracking \|\n\n## Gates\n\n\| Gate \| Owner \| Holds \|\n\| --- \| --- \| --- \|\n\| G1 Hosting and database accounts \| founder \| M2 \|\n\| G2 Privacy terms reviewed by a lawyer \| lawyer \| M3 \|\n?$
