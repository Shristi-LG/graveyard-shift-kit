# Graveyard Shift Kit — Project Spec

## Overview

Graveyard Shift Kit is an open-source MERN template for building **overnight agents**: scheduled jobs that investigate something while you sleep and leave a spooky morning report. It ships with two very different apps built from the same skeleton, which is exactly what the Skeleton Crew category asks for.

**Tagline:** Your night watch. Wake up to what died overnight.

**What we are building**

- **The skeleton (`/packages`)**: a reusable core with a job runner, a standard findings model, an AI "Oracle" helper, notifiers, a live log stream and a spooky React UI kit. A one-command scaffolder (`npm run summon`) creates a new app.
- **App 1, Gravedigger (`/apps/gravedigger`)**: point it at a GitHub repo and it digs up "zombie" npm dependencies, meaning deprecated, abandoned, vulnerable or badly outdated packages. Each one gets a tombstone with an epitaph explaining the risk and the fix.
- **App 2, Banshee (`/apps/banshee`)**: watches web pages you care about (exam notices, job listings, release notes). It uses AI to decide whether a change actually matters to you, and only "wails" when it does.

## Problem and users

Both apps solve the same underlying problem: important things change or decay while nobody is watching, and people only find out when it hurts. The skeleton makes "someone checks overnight and tells you only what matters" reusable.

**Gravedigger: dependencies die quietly**

- A typical Node project pulls in dozens of npm packages. Over time some get deprecated, abandoned by their maintainers, archived on GitHub or hit by published vulnerabilities.
- Small teams, solo developers, student projects and open-source maintainers rarely have time to audit this. They find out when a build breaks or a security alert lands.
- **Users:** solo developers, early-stage startups, college project teams, open-source maintainers.
- **Job to be done:** "Tell me which of my dependencies are dead or dangerous, why, and exactly how to fix them, without me having to remember to check."

**Banshee: refreshing a page all day**

- Many people in India repeatedly refresh pages for exam results, admission notices, government job notifications or official circulars. Developers do the same with release notes and status pages.
- Simple change detectors alert on *every* change, including dates, ads and counters. The alerts become noise and get ignored.
- **Users:** students, job seekers, developers, anyone waiting on a specific announcement.
- **Job to be done:** "Watch this page overnight and only wake me when the thing I care about actually appears."

**The skeleton: building agents like these is repetitive**

- Every overnight agent needs the same plumbing: scheduling, run history, a results model, notifications, logs, a report UI and AI summaries.
- **Users:** developers who want their own overnight agent (uptime watcher, SEO checker, price tracker) in hours, not days.

## The skeleton (core template)

The skeleton is three shared packages that every app imports: `@gsk/core`, `@gsk/server` and `@gsk/ui`. An app only writes its **investigator** (the logic that checks something) and its **theme**; everything else comes from the skeleton.

**Core concepts**

| Concept | What it is | Example |
| --- | --- | --- |
| Shift | A saved job: what to check, how often, who to notify | "Dig `expressjs/express` every night at 2 AM" |
| Investigator | A plugin function `investigate(target, ctx) => Finding[]` | Gravedigger's dependency checker |
| Run | One execution of a shift, with status, timing and a live log | Run #42, done in 18 s, 3 findings |
| Finding | One standard result row, same shape for every app | `left-pad` is deprecated, severity *doom* |
| Severity | Three spooky levels shared by all apps | *whisper* (info), *omen* (warning), *doom* (critical) |
| Morning Report | The digest of a run, shown in the UI and sent to notifiers | "2 dooms, 1 omen in your graveyard" |
| Oracle | Shared AI helper that writes explanations and judges relevance | Writes the tombstone epitaph |
| Notifier | A pluggable output channel | Discord webhook, email, in-app |

**`@gsk/core` (plain TypeScript, no framework)**

- `defineShiftApp({ name, investigator, theme, notifiers })` registers an app.
- **Runner:** creates a Run, calls the investigator with a context (`ctx.log()`, `ctx.fetch()` with timeout and size cap, `ctx.oracle`), saves findings, computes the summary, sends notifications. Errors in one item never kill the whole run.
- **Findings model:** types plus a `classify()` helper that maps raw signals to a severity.
- **Oracle:** `oracle.explain(prompt, data)` and `oracle.judge(intent, before, after)`. It is provider-agnostic (Amazon Bedrock or Gemini), caches answers in MongoDB, caps tokens, validates JSON output with Zod, and falls back to template text when no API key is set.
- **Notifiers:** `discordNotifier(webhookUrl)`, `consoleNotifier()`, optional `emailNotifier()`. Each formats the Morning Report for its channel.
- **Schedule helper:** `isDue(shift, now)` decides whether a shift should run; this is property-tested.

**`@gsk/server` (Express 5)**

- `createShiftServer(app)` returns an Express app with all standard routes (runs, findings, shifts, reports, cron trigger, health), validation, rate limiting and security headers already wired.
- **Live séance log:** Server-Sent Events stream each `ctx.log()` line to the browser as the run happens.
- Serves the app's built React client, so each app deploys as **one service with one URL**.

**`@gsk/ui` (React + Tailwind)**

- Theme provider with design tokens; apps override colours and copy to get their own look.
- Ready components: `<SeanceLog>`, `<FindingCard>`, `<SeverityBadge>`, `<MorningReport>`, `<FogBackground>`, `<CryptLoader>` (cold-start screen), `<RunButton>`, `<ShiftForm>`.
- Hooks: `useRun(runId)`, `useRunStream(runId)`, `useShifts()`.

**Scaffolder: `npm run summon <name>`**

- Copies `/templates/shift-app` into `/apps/<name>`, renames everything, and creates an empty investigator, a theme file and a test file.
- Banshee is created this way, which proves the template works.

## App 1: Gravedigger

Gravedigger takes a public GitHub repo, checks every npm dependency against four free data sources, and shows the results as a graveyard of tombstones. Each tombstone has a severity, an AI-written epitaph and copy-paste fix commands.

**User flow**

1. Open the app. The landing page shows a moonlit graveyard with three **demo repos** already dug, so visitors see results instantly.
2. Paste a GitHub repo URL (for example `owner/repo`) and press **Dig**.
3. The **séance log** streams live: "Reading package.json... Summoning 42 spirits... Consulting OSV...".
4. The graveyard fills in. Tombstones are grouped and sized by severity; a candle meter shows the repo's overall **zombie score** (0–100).
5. Click a tombstone to see the details: why it is dead (with evidence links), the suggested fix, and an alternative package if one exists.
6. Copy the fix commands, or download the whole report as Markdown.
7. Press **Watch nightly** and add a Discord webhook. The repo is re-dug every night and a Morning Report is posted only if something changed.

**Features (MVP)**

- Reads `package.json`, and `package-lock.json` when present to get exact installed versions. Without a lockfile it resolves the lowest version matching each range with the `semver` package.
- Checks `dependencies` and `devDependencies` separately; dev-only problems are capped at *omen*.
- Morning Report diff: "new deaths since last night" versus "still dead".
- Trend line of the zombie score across past runs.
- Markdown export for pasting into an issue or pull request.

**Data sources (all free)**

| Source | Endpoint | What we read |
| --- | --- | --- |
| npm registry | `GET https://registry.npmjs.org/<package>/<version or latest>` | Latest version, `deprecated` message, repository URL |
| deps.dev | `GET https://api.deps.dev/v3/systems/npm/packages/<package>` | Published versions and publish times (full npm documents are too large) |
| OSV.dev | `POST https://api.osv.dev/v1/querybatch` | Known vulnerabilities for the exact version, with fixed versions |
| GitHub REST | `GET /repos/{owner}/{repo}` via Octokit | `archived` flag and last push date of the package's source repo |

Use a read-only GitHub token: unauthenticated GitHub API calls are heavily rate-limited. Cache npm and GitHub responses in MongoDB for 12 hours so repeat digs are fast.

**Classification rules (zombie score)**

Each dependency collects points from the signals below. The total is capped at 100. These weights are our own design choices; tune them while testing.

| Signal | Status shown | Points | Severity |
| --- | --- | --- | --- |
| Version marked deprecated on npm | Dead | 60 | doom |
| Source repo archived on GitHub | Dead | 50 | doom |
| Known vulnerability, critical or high | Cursed | 50 | doom |
| Known vulnerability, moderate or low | Cursed | 25 | omen |
| No new release in over 24 months | Zombie | 25 | omen |
| 2 or more major versions behind latest | Ghost | 15 | omen |
| 1 major version behind latest | Ghost | 5 | whisper |
| None of the above | Alive | 0 | none (not shown as a tombstone) |

The package's severity is the highest severity among its signals. The **repo zombie score** is the average of all package scores (alive packages count as 0), rounded and shown on the candle meter. Keep it simple and explain it in the UI tooltip.

**AI Oracle use**

- **Epitaph:** one or two plain-English sentences on why this package is a risk, written from the evidence only. Example: "Deprecated by its author in 2023; the npm page recommends `x` instead."
- **Alternative:** suggests a maintained replacement, always labelled "verify before switching".
- With no API key, epitaphs come from templates built from the same evidence, so the app still works.

**Stretch goals**

- **Resurrect button:** opens a pull request that bumps safe versions, using a GitHub token the user provides.
- Private repos, `pnpm` and `yarn` lockfiles, Python `requirements.txt`.

## App 2: Banshee

Banshee watches a web page, compares it with the last snapshot, and asks the Oracle whether the change matches what you said you care about. It only wails (notifies) for relevant changes, so alerts stay meaningful.

**User flow**

1. Add a watch: a page URL, an optional CSS selector (for example `#notices`), and an **intent** in plain words, such as "Tell me when the result date for semester 5 is announced."
2. Banshee takes a first snapshot and shows what it extracted, so you can confirm it is reading the right part of the page.
3. Every night (or on **Check now**), it fetches the page again and diffs the text.
4. No change: nothing happens. A change: the Oracle judges it against your intent and returns a verdict and a reason.
5. Relevant changes produce a **wail**: a Discord message plus an in-app entry with the highlighted diff and the reason.
6. The **Wail log** shows every check, including ignored changes, so you can trust the filter.

**Severity mapping**

| Oracle verdict | Severity | What the user gets |
| --- | --- | --- |
| Change unrelated to the intent (dates, ads, counters) | whisper | Logged only |
| Possibly related, Oracle unsure | omen | In-app, no push |
| Clearly matches the intent | doom (a "wail") | Discord push + in-app + optional sound |

**How it works**

- Fetch with the skeleton's `ctx.fetch()` (timeout, 2 MB cap, custom User-Agent), parse with **cheerio**, keep only visible text inside the selector, normalise whitespace.
- Store a hash and the text in a `snapshots` collection. Same hash means no change and no AI call, which keeps costs near zero.
- Diff old and new text line by line with the **diff** package (jsdiff).
- Send only the changed lines and the intent to `oracle.judge()`. It must return JSON `{ verdict, confidence, reason }`, validated with Zod.

**The demo notice board (very important)**

Banshee includes its own page at `/demo/notice-board`: a fake university notice board styled like a real one, with no real institution's name or logo. An admin-only button changes it in two ways: an irrelevant change (a new date stamp) and a relevant one ("Semester 5 results declared"). This makes demos reliable and lets visitors try it themselves.

**Limits and good manners**

- MVP supports static HTML only. Pages that need JavaScript to render are a stretch goal (Playwright).
- Minimum interval is one check per page per 6 hours; respect `robots.txt`; never log in to sites.
- Block private and internal addresses to prevent server-side request forgery (see Security).

**Stretch goals**

- RSS and Atom feed watching.
- PDF notices: extract text from linked PDFs and judge them too.
- Telegram notifier.

## Tech stack

The stack is MERN in TypeScript, kept to free tiers and well-documented libraries. Exact versions are pinned in `package.json`.

| Layer | Choice | Why |
| --- | --- | --- |
| Language | TypeScript everywhere | One language; types catch AI-generated mistakes early |
| Runtime | Node.js 24 LTS | Current long-term support release |
| Monorepo | One `package.json` with `@gsk/*` path aliases | Works on drives that cannot create the folder links npm workspaces needs |
| Frontend | React 19 + Vite + React Router | Fast dev server, simple build, the "R" in MERN |
| Styling | Tailwind CSS v4 | Fast, consistent spooky theme through design tokens |
| Animation | Motion (formerly Framer Motion) | Fog, tombstone rise and candle flicker effects |
| Data fetching | TanStack Query | Caching, loading and error states for free |
| Backend | Express 5 | The "E" in MERN; simple and well known |
| Validation | Zod | One schema for request validation and AI output checking |
| Live updates | Server-Sent Events | One-way live log stream; simpler than WebSockets |
| Database | MongoDB Atlas (free M0 cluster) + Mongoose | The "M" in MERN; free and hosted |
| Scheduling | GitHub Actions `schedule` cron + `workflow_dispatch` | Free, needs no always-on server, can be triggered manually |
| Cron parsing | cron-parser | Decides when a shift is due |
| HTML parsing | cheerio | Fast server-side HTML parsing for Banshee |
| Text diff | diff (jsdiff) | Line diffs for Banshee |
| Versions | semver | Resolve version ranges for Gravedigger |
| GitHub API | Plain REST requests | Only one endpoint is needed |
| AI | Amazon Bedrock (primary) or Google Gemini (fallback), behind the Oracle interface | Bedrock fits the AWS-sponsored event; the interface lets you switch providers with one setting |
| Notifications | Discord webhooks (+ optional email) | Free, no SDK, perfect for the demo |
| Security | helmet, express-rate-limit, cors | Standard Express hardening |
| Unit tests | Vitest | Fast, works with Vite and TypeScript |
| Property tests | fast-check | Checks rules against many generated inputs |
| API tests | Supertest | Tests Express routes without a running server |
| HTTP mocking | MSW (Mock Service Worker) | Tests never hit real npm, OSV or GitHub |
| End-to-end | Playwright (one smoke test per app) | Proves the deployed app works |
| Code quality | ESLint + Prettier | Consistent code, checked in CI |
| Hosting | Render (or Koyeb) web service per app; MongoDB Atlas | One URL per app; Express serves the built React client |
| License | MIT | Open source, visible in the repo's About section |

**AI cost control:** the Oracle only runs when something changed, caches every answer, and uses a small, cheap model. Set a monthly budget alert on your AWS or Google account before you start. If you have no AI key at all, the template-text fallback keeps both apps working.

## System architecture and data flow

Both apps are thin: each adds only a client, an investigator and a theme on top of the shared skeleton. The skeleton's runner, Oracle and notifiers make every database and external call.

```text
 Browser (users)                      GitHub Actions nightly.yml (02:00 IST)
        |                                        |
        +----------- HTTPS to either app --------+
        |                                        |
        v                                        v
 Gravedigger service (one URL)          Banshee service (one URL)
  - React client (graveyard UI)          - React client (watch form, wail log)
  - Express via createShiftServer()      - Express via createShiftServer()
  - Investigator: npm, OSV, GitHub       - Investigator: fetch, diff, Oracle judge
        :  built from                            :  built from
        v                                        v
 +------------------------------------------------------------------+
 | SKELETON (shared packages)                                       |
 |  @gsk/core: runner, findings, isDue, Oracle, notifiers           |
 |  @gsk/server: createShiftServer(), routes, SSE log, security     |
 |  @gsk/ui: theme tokens, components, hooks, Crypt loader          |
 +------------------------------------------------------------------+
        |               |                 |                 |
        v               v                 v                 v
  MongoDB Atlas    Data sources       AI Oracle         Discord webhook
  (shifts, runs,   (npm, OSV,         (Bedrock or       (Morning Reports,
   findings,        GitHub API,        Gemini)           wails)
   snapshots)       web pages)
```

**One run, step by step**

1. A trigger arrives: a user presses Dig or Check now (`POST /api/runs`), or GitHub Actions calls `/api/cron/run-due` at 02:00 IST.
2. The runner saves a Run as `queued`, returns at once, then marks it `running`.
3. The app's investigator fetches data through `ctx.fetch()` and logs progress with `ctx.log()`; each line streams to the browser over Server-Sent Events.
4. Raw signals become Findings with a severity; the Oracle adds epitaphs or relevance verdicts (cached, only for new or changed items).
5. Findings and the summary are saved; the run is compared with the previous run of the same shift to mark what is new.
6. If anything new reaches *omen* or *doom*, the notifiers send the Morning Report or a wail to Discord.
7. The UI shows the finished report; the run stays in history for the trend view.

## Data models (MongoDB)

Five main collections (plus a small HTTP cache), defined once in `@gsk/core` and shared by both apps. Each app uses its own database on the same Atlas cluster (`gravedigger`, `banshee`), so the apps stay fully separate.

```ts
// shifts: a saved nightly job
Shift {
  _id: ObjectId
  app: 'gravedigger' | 'banshee'
  name: string
  ownerKey: string            // random key stored in the browser; no accounts in MVP
  target: Record<string, unknown>  // app-specific, validated by the app's Zod schema
                              // gravedigger: { repo: 'owner/name', branch?: string }
                              // banshee: { url, selector?, intent }
  schedule: string            // cron string, default '30 20 * * *' (02:00 IST)
  notify: { discordWebhook?: string, email?: string }
  active: boolean
  lastRunAt?: Date
  createdAt: Date
}

// runs: one execution of a shift (or an on-demand dig)
Run {
  _id: ObjectId
  shiftId?: ObjectId          // empty for on-demand runs
  app: string
  trigger: 'schedule' | 'manual'
  target: Record<string, unknown>
  status: 'queued' | 'running' | 'done' | 'failed'
  summary: { doom: number, omen: number, whisper: number, score?: number }
  log: { t: Date, level: 'info' | 'warn' | 'error', msg: string }[]  // capped at 500 lines
  error?: string
  startedAt: Date
  finishedAt?: Date
}

// findings: standard result rows, same shape for every app
Finding {
  _id: ObjectId
  runId: ObjectId
  shiftId?: ObjectId
  app: string
  key: string                 // gravedigger: package name; banshee: url#selector
  severity: 'whisper' | 'omen' | 'doom'
  kinds: string[]             // e.g. ['deprecated', 'vulnerable']
  title: string
  epitaph: string             // Oracle or template explanation
  evidence: Record<string, unknown>  // raw facts + source links
  fix?: { commands?: string[], alternative?: string, prUrl?: string }
  isNew: boolean              // not present in the previous run of this shift
  createdAt: Date
}

// snapshots: Banshee only
Snapshot {
  _id: ObjectId
  shiftId: ObjectId
  textHash: string            // sha256 of normalised text
  text: string                // capped at 50 KB
  fetchedAt: Date
}

// oracle_cache: saves AI calls
OracleCache {
  _id: string                 // sha256 of model + prompt + input
  response: unknown
  model: string
  createdAt: Date             // TTL index: expires after 30 days
}
```

**Indexes:** `runs { shiftId: 1, startedAt: -1 }`, `findings { runId: 1, severity: 1 }`, `shifts { active: 1, lastRunAt: 1 }`, `shifts { ownerKey: 1 }`, `snapshots { shiftId: 1, fetchedAt: -1 }`, plus a TTL index on `oracle_cache.createdAt`. Also keep a 12-hour cache collection for npm and GitHub responses (`http_cache`, TTL index).

## REST API

Every app gets the same standard routes from `createShiftServer()`, mounted under `/api`; apps add a few routes of their own. All bodies are JSON and validated with Zod; errors return `{ error: { code, message } }`.

**Standard routes (from the skeleton)**

| Method | Path | Purpose | Auth |
| --- | --- | --- | --- |
| GET | `/api/health` | Liveness check, DB status, app version | Public |
| POST | `/api/runs` | Start an on-demand run; body is the app's target; returns `{ runId }` | Public, rate-limited (5 per minute per IP) |
| GET | `/api/runs/:id` | Run status and summary | Public |
| GET | `/api/runs/:id/stream` | Live séance log (Server-Sent Events) | Public |
| GET | `/api/runs/:id/findings` | Findings, filterable by `?severity=` | Public |
| GET | `/api/runs/:id/report.md` | Morning Report as Markdown | Public |
| POST | `/api/shifts` | Create a nightly watch; returns the shift and the `ownerKey` | Public, rate-limited |
| GET | `/api/shifts` | List your shifts (header `x-owner-key`) | Owner key |
| PATCH | `/api/shifts/:id` | Pause, resume, change notify settings | Owner key |
| DELETE | `/api/shifts/:id` | Delete a watch and its history | Owner key |
| GET | `/api/shifts/:id/runs` | Run history for trend charts | Owner key |
| POST | `/api/shifts/:id/test-notify` | Send a test message to the webhook | Owner key |
| POST | `/api/cron/run-due` | Runs every shift that `isDue()`; called by GitHub Actions | Header `x-cron-secret` |

**Gravedigger extras**

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/demo-repos` | The three preloaded demo repos and their latest runs |
| GET | `/api/packages/:name` | Cached package details for the tombstone drawer |

**Banshee extras**

| Method | Path | Purpose | Auth |
| --- | --- | --- | --- |
| POST | `/api/preview` | Fetch a URL + selector once and return the extracted text, before saving a watch | Public, rate-limited |
| GET | `/demo/notice-board` | The demo page Banshee watches | Public |
| POST | `/api/demo/notice` | Change the demo page (`irrelevant` or `relevant`) | Header `x-admin-secret` |

Long runs never block a request: `POST /api/runs` saves the run as `queued`, starts it in the background, and returns at once. The browser then follows `/stream`.

## Repository structure

One public GitHub repo, MIT licensed. Items marked *planned* do not exist yet.

```text
graveyard-shift-kit/
├── packages/                    # THE SKELETON
│   ├── core/src/                # @gsk/core: types, runner, oracle, notifiers, schedule
│   ├── server/src/              # @gsk/server: createShiftServer(), routes, SSE, stores
│   └── ui/src/                  # @gsk/ui: theme and components
├── apps/
│   ├── gravedigger/             # APP 1: client/, server/, test/, vite.config.ts
│   └── banshee/                 # APP 2 (planned)
├── templates/shift-app/         # what `summon` copies (planned)
├── scripts/                     # run.mjs; summon.ts and seed-demo.ts (planned)
├── .github/workflows/           # ci.yml; nightly.yml (planned)
├── docs/PROJECT_SPEC.md
├── render.yaml                  # hosting blueprint
├── .env.example                 # every variable, no real values
├── package.json                 # the only package.json
└── README.md
```

**npm scripts today:** `dev`, `build`, `start`, `test`, `typecheck`, `lint`, `format`, `check`. Planned: `dev:banshee`, `summon`, `seed`.

**README should include:** one-line pitch, live URLs, a screenshot of each app, setup steps, an architecture diagram, how to build a third app with `summon`, and the license.

## UI, UX and design system

One dark, haunted design system lives in `@gsk/ui`, and each app re-skins it: Gravedigger is a moonlit cemetery, Banshee is a misty moor. Showing two distinct looks from one set of tokens is part of proving the template.

**Design tokens (shared)**

| Token | Value | Use |
| --- | --- | --- |
| `--bg` (Midnight) | `#0B0D17` | Page background |
| `--surface` (Fog) | `#1C2033` | Cards, drawers |
| `--text` (Bone) | `#E8E1D3` | Main text |
| `--text-muted` (Ash) | `#9A94A8` | Secondary text |
| `--primary` (Spectral) | `#8B7CF6` | Buttons, links, focus rings |
| `--doom` (Blood) | `#E5484D` | Doom severity |
| `--omen` (Candle) | `#F5B942` | Omen severity |
| `--whisper` (Mist) | `#6FA8DC` | Whisper severity |
| `--alive` (Ectoplasm) | `#7CF5A3` | Healthy states |

**App themes:** Gravedigger tints surfaces green-grey with bone highlights and a large moon. Banshee shifts to violet and teal with drifting mist and a waveform motif.

**Typography:** a horror display font such as Creepster only for big headings (check it is under the SIL Open Font License), Inter for body text, JetBrains Mono for the séance log. Self-host the fonts.

**Signature components**

- **Graveyard grid** (Gravedigger): tombstones rise from the ground on load; doom stones are larger and cracked; hover shows the epitaph.
- **Candle meter:** the repo's zombie score as a candle that burns down; flame flickers faster as the score rises.
- **Séance log:** a terminal-style live log with typed-out lines; the emotional centre of the demo.
- **Tombstone drawer:** evidence with source links, fix commands with a copy button, alternative package.
- **Morning Report:** styled like an old newspaper front page, "The Daily Grave", with headlines per severity.
- **Wail log** (Banshee): timeline of checks; ignored changes are faded, wails glow, with the diff highlighted and the Oracle's reason.
- **Crypt loader:** a full-screen "The crypt is waking up..." animation shown while a sleeping free-tier server cold-starts. It turns a weakness into part of the theme.
- **Empty states:** "No bodies here. This repo is alive and well."

**Microcopy**

| Normal word | Our word |
| --- | --- |
| Run / scan | Dig (Gravedigger), Listen (Banshee) |
| Logs | Séance log |
| Critical / warning / info | Doom / omen / whisper |
| Notification | Wail |
| Daily summary | Morning Report |
| Create from template | Summon |

Use spooky words in headings and buttons, but keep the explanation text plain and clear. A reader must always understand what a number means.

**Accessibility (also counts toward Design)**

- Text contrast at least 4.5:1 against its background; check every token pair.
- Severity is never shown by colour alone: each has an icon and a text label.
- Full keyboard use, visible focus rings, `aria-live` on the séance log.
- Respect `prefers-reduced-motion`: turn off fog, flicker and rising animations.
- Sound is off by default; the banshee wail is synthesised with the Web Audio API, so there are no licensing issues.

**Brand safety:** do not use npm, GitHub, Discord or any university logos or names in the visuals. Mention services by name in text only, and keep the demo notice board fictional.

## Deployment and environment

Each app deploys as one web service (Express serving the built React client) with its own public URL, both using one free MongoDB Atlas cluster. GitHub Actions triggers the nightly runs. Deploy early, not at the end.

**Hosting map**

| Piece | Where | Notes |
| --- | --- | --- |
| Gravedigger | Render web service (free) | Build: `npm ci --include=dev && npm run build`; start: `npm start` |
| Banshee | Second Render web service | Its own build and start commands, added with the app |
| Database | MongoDB Atlas M0 | Databases `gravedigger` and `banshee`; network access must allow the host's changing IPs (0.0.0.0/0) with a strong password |
| Nightly trigger | GitHub Actions `nightly.yml` | `schedule: cron: '30 20 * * *'` (02:00 IST) + `workflow_dispatch`; calls `POST /api/cron/run-due` on both apps with the secret header |
| CI | GitHub Actions `ci.yml` | Typecheck, lint and tests on every push |

Check the free-tier limits of whichever host you choose (sleep time, monthly hours) before deploying. If one host does not fit two services, deploy the second app on Koyeb or a similar free host.

**Environment variables (`.env.example`)**

| Variable | Used by | Example / note |
| --- | --- | --- |
| `MONGODB_URI` | both | Atlas connection string |
| `DB_NAME` | both | `gravedigger` or `banshee` |
| `PUBLIC_BASE_URL` | both | The app's live URL, used in notification links |
| `CRON_SECRET` | both | Long random string; also stored as a GitHub Actions secret |
| `ORACLE_PROVIDER` | both | `bedrock`, `gemini` or `none` |
| `ORACLE_MODEL` | both | A small, cheap model ID from your provider |
| `AWS_REGION`, AWS credentials | both, if Bedrock | Use an IAM user limited to Bedrock invoke only |
| `GEMINI_API_KEY` | both, if Gemini | Optional fallback |
| `DEFAULT_DISCORD_WEBHOOK` | both | Your own demo channel |
| `GITHUB_TOKEN` | Gravedigger | Fine-grained, read-only, public repos only |
| `ADMIN_SECRET` | Banshee | Protects the demo notice-board switch |
| `RATE_LIMIT_PER_MIN` | both | Default 5 for runs |

Never commit `.env`. Keep `.env` in `.gitignore`.

**Keeping it alive**

- Free servers often sleep when idle. The Crypt loader covers the wake-up time.
- Run the seed script after deploying so the demo repos and a demo Banshee watch always show results.
- GitHub disables scheduled workflows in public repos after 60 days without repo activity.
- Set budget alerts on your AI provider.

**Test credentials:** none needed, since there are no accounts. Only the demo notice-board switch needs `ADMIN_SECRET`.

## Testing strategy

Tests run offline and fast: no test ever calls the real npm, OSV, GitHub or AI APIs. The aim is confidence in the skeleton (shared by both apps) and in each investigator's logic, not a high coverage number.

| Layer | Tool | What we test | Target |
| --- | --- | --- | --- |
| Unit | Vitest | `classify()`, scoring, `isDue`, text extraction, report formatting | Every pure function in `@gsk/core` and both investigators |
| Property-based | fast-check | The properties listed below | All pass with 1,000 runs each in CI |
| Investigators | Vitest + MSW | Recorded API responses (fixtures) for a healthy, a deprecated, an archived and a vulnerable package | Each signal produces the right severity |
| API | Supertest | Every standard route: validation errors, owner-key checks, cron secret, rate limit | Happy path + one failure per route |
| Oracle | Vitest | JSON validation, cache hits, template fallback when no key | Never crashes on bad AI output |
| End-to-end | Playwright | Gravedigger: dig a demo repo, see tombstones. Banshee: change the demo page, see a wail | One smoke test per app against the live URL |
| Manual QA | Checklist | Mobile layout, keyboard only, reduced motion, slow network, cold start | Before each release |

**Fixtures:** save real responses once into `test/fixtures/*.json` (for example the registry document of a package you know is deprecated), then serve them through MSW. This also lets you demo offline if the network fails during recording.

**Properties to test with fast-check**

| Property | Why it matters |
| --- | --- |
| Zombie score is always between 0 and 100 | The UI and candle meter can trust it |
| Adding a risk signal never lowers a package's score | Classification cannot go backwards |
| Every package maps to exactly one status (Dead, Cursed, Zombie, Ghost or Alive) | No package falls through the cracks |
| `diff(a, a)` is empty, and any whitespace-only change is ignored | Banshee never wails for nothing |
| `isDue` never runs a shift twice in one window | No duplicate notifications |
| Resolved versions always satisfy the declared semver range | Gravedigger checks the right version |

## Security and privacy

Both apps fetch things from the internet on a user's behalf and send text to an AI model, so the main risks are request forgery, abuse and prompt injection. The skeleton handles all of these once, so both apps get them for free.

| Risk | Protection |
| --- | --- |
| Server-side request forgery (Banshee fetching internal addresses) | Allow only `http`/`https`; resolve DNS first and block private, loopback and link-local ranges, including the cloud metadata address `169.254.169.254`; re-check after redirects; max 3 redirects |
| Huge or slow pages | 10-second timeout and 2 MB size cap in `ctx.fetch()` |
| Abuse of the public Dig and Preview buttons | `express-rate-limit` per IP; max 300 dependencies per dig; queue at most 3 runs at once |
| Prompt injection from page text or package data | The Oracle passes fetched text as clearly marked data, tells the model to ignore instructions inside it, and accepts only JSON that passes Zod validation; the AI never triggers actions |
| Leaked secrets | All secrets in environment variables; `.env.example` has no real values; `.env` is never committed |
| Cron endpoint misuse | `x-cron-secret` header compared in constant time |
| Other people's watches | Every shift route checks the `x-owner-key` header |
| Webhook URLs (they act like passwords) | Never returned by the API after saving; shown masked in the UI |
| GitHub token power | Fine-grained, read-only, public repositories only |
| Common web attacks | `helmet` security headers, strict CORS (own origin), JSON body size limit, no HTML rendering of fetched content (text only) |

**Privacy:** no accounts, no names, no tracking. The app stores only targets, results, and the webhook address you choose to give. Add a short privacy note in the footer and a "delete my watches" button.

## Build plan

Each stage ends with something that works.

| Stage | Build | Done when | State |
| --- | --- | --- | --- |
| 1. Foundation | Tooling, health endpoint, themed landing page, CI, hosting blueprint | The page loads from a public URL | Built; deployment pending |
| 2. Skeleton core | Runner, findings, Oracle with no-key fallback, Discord notifier, live log, cron route, property tests | A test investigator runs end to end and its log streams to the browser | Built; Gemini only, Bedrock not added |
| 3. UI kit and summon | Remaining `@gsk/ui` components and `npm run summon` | A summoned app runs | Partly built (theme and first components) |
| 4. Gravedigger | npm, OSV and GitHub checks, scoring, report UI, Markdown export, nightly watch, demo data | A real repo shows correct tombstones and a Discord report | Checks, scoring, report and export built; nightly watch and demo data not started |
| 5. Banshee | Summoned app, fetch, diff and judge, demo notice board, wail log | An irrelevant change is ignored and a relevant one wails | Not started |
| 6. Polish and harden | Accessibility, every protection in the Security table, empty and error states, mobile layout | The manual QA checklist passes | Not started |
| 7. Ship | Both apps deployed and seeded, nightly workflow, README complete | Both URLs work after a cold start | Not started |

## Risks, fallbacks and stretch goals

| Risk | Fallback |
| --- | --- |
| Falling behind schedule | Cut in this order: Banshee PDF/RSS, Resurrect PRs, trend chart, email notifier |
| AI provider setup or cost problems | Set `ORACLE_PROVIDER=none`; template epitaphs and a keyword-match judge keep both apps working |
| GitHub API rate limits | Read-only token, 12-hour cache, pre-seeded demo repos |
| Free host sleeping or down | Crypt loader, seed data, a second host ready to redeploy |
| Real sites block Banshee | The demo notice board guarantees a working demo; document the static-HTML limit honestly |

**Stretch goals**

1. Resurrect button that opens a version-bump pull request.
2. A third small app built with `summon` (for example an SSL certificate expiry watcher).
3. Python and other ecosystems for Gravedigger.
