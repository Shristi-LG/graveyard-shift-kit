# Graveyard Shift Kit

A MERN + TypeScript template for overnight agents: scheduled jobs that investigate something
while you sleep and leave a morning report.

## Status

| Part | State |
| --- | --- |
| Foundation: server, themed UI, health check, tests, CI, deploy config | Built |
| Skeleton core (runs, findings, schedules, notifiers, live log) | Not built yet |
| Gravedigger dependency checks | Not built yet (the page shows sample data) |
| Banshee page watcher | Not built yet |

## Run it

Needs Node.js 24 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:5173. A database is optional for now; to use one, copy `.env.example`
to `.env` and set `MONGODB_URI`.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Server and client with live reload |
| `npm run check` | Typecheck, lint, test and build |
| `npm run build` | Production build into `dist/` |
| `npm start` | Serve the production build on one port |

## Layout

```text
packages/core     shared types
packages/server   Express server factory
packages/ui       theme and React components
apps/gravedigger  first app: client, server, tests
```

There is one root `package.json`, and `@gsk/*` imports are path aliases. This avoids npm
workspace links, which drives formatted as exFAT cannot create.

## Deploy

`render.yaml` describes a Render web service. Create a Blueprint from the repository, then
set `MONGODB_URI` and `PUBLIC_BASE_URL` in the dashboard.

## Licence

MIT
