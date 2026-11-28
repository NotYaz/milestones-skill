#!/usr/bin/env bash
# An idea and nothing else: one commit with a README. Its date is fixed, so its SHA is too (4bc9468).
set -eu
git init -q -b main
git config user.name "Test" && git config user.email "test@example.com" && git config commit.gpgsign false
cat > README.md <<'EOF'
# notecast

Turn a folder of Markdown notes (an Obsidian vault) into a fast static website with backlinks, full-text search and an RSS feed. Publish with one command to GitHub Pages or Cloudflare Pages.

Status: idea. Nothing built yet. Planned stack: TypeScript, Node 22, a small CLI.
EOF
git add README.md && GIT_AUTHOR_DATE="2026-11-24T09:00:00+00:00" GIT_COMMITTER_DATE="2026-11-24T09:00:00+00:00" git commit -qm "Initial idea"
