# Agent instructions

Plan and track work on the Kanvas board; follow `.agents/skills/kanvas/SKILL.md`.

## Multi-agent workflow (mandatory)

Multiple agents (Claude, Gemini, etc.) work in this repository in parallel. Follow these rules so work never collides and `dev` updates in real time:

1. **Single live Kanvas board (`kanvas.json` is gitignored):**
   - The only board file lives in the main checkout: `E:/Election Night 28N/kanvas.json`.
   - It is **not tracked in Git**. Never `git add -f kanvas.json`.
   - From any task worktree, always pass `-b "E:/Election Night 28N/kanvas.json"` to the Kanvas CLI:
     ```powershell
     python "E:/Election Night 28N/.agents/skills/kanvas/kanvas.py" -b "E:/Election Night 28N/kanvas.json" --as <agent> <command>
     ```
2. **Task ownership by model:**
   - Only pick up tasks whose Kanvas notes assign your model (`Claude`, `Gemini`, etc.), unless the human explicitly asks you to take a specific task.
3. **One worktree + one branch per task:**
   - Keep `E:\Election Night 28N` permanently on branch `dev`. **Never run `git checkout` to switch branches in the main folder.**
   - Before editing code for a task `<ID>`, create an isolated worktree on branch `task/<ID>` from `dev`:
     ```powershell
     powershell -ExecutionPolicy Bypass -File "E:/Election Night 28N/scripts/wt.ps1" start <ID>
     ```
     This creates `E:\e29n-wt\<ID>` on branch `task/<ID>`. Do all edits, builds, and commits inside that worktree.
4. **Merge into `dev` immediately when finishing a task:**
   - Commit all task changes on `task/<ID>` and run the task's checks inside the worktree: `npm run lint`, `npm run typecheck`, `npm test`, `npm run format:check` and, if the UI changed, `npm run test:e2e` (CI runs the same checks but cannot block merges).
   - Stop any `next dev` / `dev:mock` server you started in the worktree before merging: it locks files and the worktree cannot be removed. Next.js 16 also refuses a second `next dev` in the same folder, so `test:e2e` needs yours stopped.
   - Merge into `dev`, push `origin/dev`, and clean up the worktree atomically with:
     ```powershell
     powershell -ExecutionPolicy Bypass -File "E:/Election Night 28N/scripts/wt.ps1" merge <ID>
     ```
   - The script uses an atomic lock file so parallel agents never corrupt `.git` when merging simultaneously.
   - If a merge conflict occurs, the script aborts cleanly; rebase `task/<ID>` onto `dev` inside your worktree, re-verify, and run `merge` again.
5. **Never push directly to `prod`:**
   - Releases to `prod` only happen from `dev` following the release workflow (`IN-06`).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
