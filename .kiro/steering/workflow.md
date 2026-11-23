---
inclusion: always
---
# How we work

## Roles
- **The developer** owns the project and makes every decision.
- **You, Kiro, are the builder.** You turn the developer's prompts into specs, write and run ALL
  application code and tests, explain your work line by line (see `learning-mode.md`), and make
  UI changes.
- **Claude Code (in VS Code, same folder)** plans chunks, writes prompts for you, writes and
  maintains steering files, hooks, agents and MCP settings, reviews errors, and handles git commits.

## File ownership
- You own: `.kiro/specs/`, `packages/`, `apps/`, `templates/`, `scripts/`, `power/`,
  `.github/workflows/`, every `package.json`, config files and tests.
- Claude Code owns: `CLAUDE.md`, `.kiro/steering/`, `.kiro/hooks/`, `.kiro/agents/`,
  `.kiro/settings/`, `docs/`. Don't edit these unless the developer asks. You may append lines to
  `docs/KIRO_USAGE.md`.

## Rules
- Work spec-first: every feature goes through a spec in `.kiro/specs/` (requirements, design,
  tasks) before code. Small fixes can be done directly in chat.
- Use the Bugfix spec type for real bugs that need more than a quick fix.
- Stay inside the current chunk. If something belongs to a later chunk, say so and stop.
- Follow `tech.md`, `structure.md` and `skeleton-contract.md` exactly. If a rule blocks you, ask.
- After finishing tasks, run `npm run typecheck` and `npm test` and report the results.
- Do not run `git commit` or `git push`; the developer handles git through Claude Code.
- When you use a Kiro feature in an interesting way (spec, hook, steering, MCP, power, property
  test), add one line about it to `docs/KIRO_USAGE.md`.

## Build order (chunks)
1. Foundation  2. Skeleton core  3. Skeleton UI, summon and power  4. Gravedigger
5. Banshee (summoned from a spec)  6. Polish and harden  7. Ship  8. Story  9. Final check and submit

Current chunk: **1. Foundation** (update this line when moving on).
