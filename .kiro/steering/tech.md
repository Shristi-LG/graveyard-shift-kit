---
inclusion: always
---
# Tech stack (do not add libraries without asking)

| Layer | Choice |
| --- | --- |
| Language | TypeScript everywhere, `strict: true` |
| Runtime | Node.js 24 LTS |
| Monorepo | npm workspaces (no Turborepo, no Nx, no pnpm) |
| Frontend | React 19 + Vite + React Router |
| Styling | Tailwind CSS v4, design tokens as CSS variables |
| Animation | Motion (formerly Framer Motion) |
| Data fetching | TanStack Query |
| Backend | Express 5 |
| Validation | Zod (requests AND AI output) |
| Live updates | Server-Sent Events (not WebSockets) |
| Database | MongoDB Atlas + Mongoose |
| Scheduling | GitHub Actions cron calling `POST /api/cron/run-due`; node-cron only for local dev |
| HTML parsing | cheerio |
| Text diff | diff (jsdiff) |
| Versions | semver |
| GitHub API | Octokit |
| AI | Amazon Bedrock or Google Gemini, only through the Oracle interface in `@gsk/core` |
| Notifications | Discord webhooks (plain `fetch`, no SDK) |
| Security | helmet, express-rate-limit, cors |
| Tests | Vitest, fast-check (property-based), Supertest, MSW, Playwright (smoke only) |
| Quality | ESLint + Prettier |
| Hosting | One web service per app (Express serves the built React client) + MongoDB Atlas |

## Technical rules
- Use the latest stable APIs of these libraries; check docs through the Context7 MCP server when unsure.
- Never call AI providers directly from an app: always use `ctx.oracle` / the Oracle module.
- Everything must work with `ORACLE_PROVIDER=none` (template-text fallback).
- Tests never call real external APIs: use MSW and fixtures in `test/fixtures/`.
- All secrets come from environment variables; never hard-code keys or URLs with tokens.
- Prefer simple, readable code over clever code.
