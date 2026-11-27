# Graveyard Shift Kit

A MERN + TypeScript template for overnight agents: scheduled jobs that investigate something
while you sleep and leave a morning report.

## Status

| Part | State |
| --- | --- |
| Foundation: server, themed UI, health check, tests, CI, deploy config | Built |
| Skeleton core: runs, findings, schedules, Oracle, Discord, live log, REST API | Built |
| Gravedigger: dig a public repository, score it, show evidence and fixes | Built |
| Gravedigger: nightly watch from the page, demo repositories, trend chart | Not built yet |
| Banshee page watcher | Not built yet |

## Run it

Needs Node.js 24 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:5173. A database is optional: without one, data is kept in memory until the
server stops. To use MongoDB, copy `.env.example` to `.env` and set `MONGODB_URI`.

## How Gravedigger works

Paste `owner/repository`. It reads `package.json` (and `package-lock.json` for exact
versions), then checks each dependency:

| Source | What it tells us |
| --- | --- |
| npm registry | Latest version, deprecation message, source repository |
| deps.dev | When releases were published |
| OSV.dev | Known vulnerabilities and fixed versions |
| GitHub | Whether the source repository is archived |

GitHub allows only 60 requests an hour without a token. Set `GITHUB_TOKEN` in `.env` to a
fine-grained, read-only token for public repositories. Anything that could not be checked is
listed at the top of the report.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Server and client with live reload |
| `npm run check` | Typecheck, lint, test and build |
| `npm test` | Tests; set `MONGODB_TEST_URI` to include the MongoDB store tests |
| `npm run build` | Production build into `dist/` |
| `npm start` | Serve the production build on one port |

## Layout

```text
packages/core     types, runner, findings, schedules, safe fetch, Oracle, notifiers
packages/server   Express server, API routes, live log stream, MongoDB store
packages/ui       theme, React components and the live log hook
apps/gravedigger  first app: client, server, tests
```

There is one root `package.json`, and `@gsk/*` imports are path aliases. This avoids npm
workspace links, which drives formatted as exFAT cannot create.

## Write an app

An app supplies a target schema and an investigator; the kit does the rest.

```ts
const app = defineShiftApp({
  name: 'uptime',
  targetSchema: z.object({ url: z.url() }),
  async investigator({ url }, ctx) {
    ctx.log(`Checking ${url}`);
    const response = await ctx.fetch(url);
    if (response.ok) return [];
    return [
      {
        key: url,
        severity: 'doom',
        kinds: ['down'],
        title: url,
        epitaph: `The page answered with ${response.status}.`,
        evidence: { status: response.status },
      },
    ];
  },
});

await startShiftServer(app);
```

See [docs/PROJECT_SPEC.md](docs/PROJECT_SPEC.md) for the API routes.

## Deploy

`render.yaml` describes a Render web service. Create a Blueprint from the repository, then
set `MONGODB_URI` and `PUBLIC_BASE_URL` in the dashboard.

## Licence

MIT
