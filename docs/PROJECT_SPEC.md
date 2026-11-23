# Graveyard Shift Kit — Kiroween 2026 Project Spec

Nov 23, 2026 · @Shristi Choudhary

## Overview

Graveyard Shift Kit is an open-source MERN template for building **overnight agents**: scheduled jobs that investigate something while you sleep and leave a spooky morning report. It ships with two very different apps built from the same skeleton, which is exactly what the Skeleton Crew category asks for.

**Tagline:** Your night watch. Wake up to what died overnight.

**What we are building**

- **The skeleton (`/packages`)**: a reusable core with a job runner, a standard findings model, an AI "Oracle" helper, notifiers, a live log stream and a spooky React UI kit. A one-command scaffolder (`npm run summon`) and a Kiro hook create a new app from a spec.
- **App 1, Gravedigger (`/apps/gravedigger`)**: point it at a GitHub repo and it digs up "zombie" npm dependencies, meaning deprecated, abandoned, vulnerable or badly outdated packages. Each one gets a tombstone with an epitaph explaining the risk and the fix.
- **App 2, Banshee (`/apps/banshee`)**: watches web pages you care about (exam notices, job listings, release notes). It uses AI to decide whether a change actually matters to you, and only "wails" when it does.
- **A Kiro power (`/power`)**: packages the kit's know-how so any Kiro user can install it and build their own overnight agent.

**Why this wins points:** one template, two apps in unrelated domains, a real problem for each, a strong visual theme, and Kiro used at every layer (specs, steering, hooks, MCP, powers, property-based tests).

## Hackathon fit

We enter **Skeleton Crew** as the main category and target three bonus prizes on top. A category entry still competes for the Overall prizes ($30,000 / $20,000 / $10,000); a project can win one Overall or Category prize plus any number of bonus prizes ([rules](https://kiroween.devpost.com/rules)).

**Why Skeleton Crew:** the Kiroween 2025 Grand Prize went to [InteractionKit](https://github.com/Harpita-P/Kiro-InteractionKit), a template plus two sample apps. The category also puts Kiro at the centre, since the specs and hooks *are* the template.

**Prizes we target**

| Prize | Value | What we need to do |
| --- | --- | --- |
| Overall 1st / 2nd / 3rd | $30,000 / $20,000 / $10,000 | Score high on all five criteria |
| Best Skeleton Crew | $5,000 | Template + two separate app folders in the repo |
| Best Demo | $1,000 | Nothing extra; all entries are considered |
| Bonus Blog Prize | 2,000 Kiro credits (100 winners) | Public blog post that says it was written for Kiroween 2026 |
| Social Blitz | 3-month Kiro Pro+ (5 winners) | Social post starting with #KiroweenHackathon26 |
| Best Kiro Crew App (stretch) | $1,000 | Only if time allows: a Kiro Crew app version of the nightly shift |

Not eligible: Best Ghost of Kiroween Past (needs 2025 registration) and Best Startup (needs a founder and startup website). Best Student Project applies only if you are an enrolled student.

**How we score on each judging criterion** (each is worth 20%)

| Criterion | Our answer |
| --- | --- |
| Potential Impact | Dependency rot is a real security risk for small teams; Banshee saves people from refreshing notice pages all day |
| Technological Implementation | Spec-driven build, 6 hooks, 9 steering files, 3 MCP servers, our own Kiro power, property-based tests |
| Design | Two distinct haunted themes on one design system, live log, tombstone graveyard, accessible |
| Innovation / Idea | A template for *agents that work while you sleep*, plus AI that judges whether a change matters |
| Presentation | Tight 2:45 video with a live before/after demo and a clear Kiro story |

**Key dates (IST, UTC+5:30)**

| Event | Pacific time | India time |
| --- | --- | --- |
| Request free 4,000 Kiro credits by | Tue Dec 1, 12:00 PM PT | Wed Dec 2, 1:30 AM IST |
| Submission deadline (no extensions) | Fri Dec 4, 2:00 PM PT | **Sat Dec 5, 3:30 AM IST** |
| Judging | Dec 16 to Jan 29 | App must stay live all this time |
| Winners announced | On or around Feb 3, 2027 | Feb 3, 10:30 PM IST |

**Eligibility check:** solo entries are allowed (teams up to 3), and India is not on the restricted list. The project must be started on or after Oct 30, 2026.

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

The skeleton is three npm workspace packages that every app imports: `@gsk/core`, `@gsk/server` and `@gsk/ui`. An app only writes its **investigator** (the logic that checks something) and its **theme**; everything else comes from the skeleton.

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

- Copies `/templates/shift-app` into `/apps/<name>`, renames everything, creates an empty investigator, a theme file and a test file, and registers the workspace.
- A Kiro hook calls it automatically when a new app spec is created (see the Kiro usage plan). **Banshee is built this way on camera**, which proves the template works.

## App 1: Gravedigger

Gravedigger takes a public GitHub repo, checks every npm dependency against four free data sources, and shows the results as a graveyard of tombstones. Each tombstone has a severity, an AI-written epitaph and copy-paste fix commands.

**User flow**

1. Open the app. The landing page shows a moonlit graveyard with three **demo repos** already dug, so judges see results instantly.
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
| npm registry | `GET https://registry.npmjs.org/<package>` | Latest version, `deprecated` message per version, publish times, repository URL |
| npm downloads | `GET https://api.npmjs.org/downloads/point/last-week/<package>` | Weekly downloads (a popularity signal) |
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

Banshee includes its own page at `/demo/notice-board`: a fake university notice board styled like a real one, with no real institution's name or logo. An admin-only button changes it in two ways: an irrelevant change (a new date stamp) and a relevant one ("Semester 5 results declared"). This makes the video demo reliable and lets judges try it themselves.

**Limits and good manners**

- MVP supports static HTML only. Pages that need JavaScript to render are a stretch goal (Playwright).
- Minimum interval is one check per page per 6 hours; respect `robots.txt`; never log in to sites.
- Block private and internal addresses to prevent server-side request forgery (see Security).

**Stretch goals**

- RSS and Atom feed watching.
- PDF notices: extract text from linked PDFs and judge them too.
- Telegram notifier.

## Tech stack

The stack is MERN in TypeScript, kept to free tiers and well-documented libraries so Kiro generates reliable code and you can learn as you go. Pin exact versions when you install, and let Kiro's MCP docs server (Context7) keep it on current APIs.

| Layer | Choice | Why |
| --- | --- | --- |
| Language | TypeScript everywhere | One language; types catch AI-generated mistakes early |
| Runtime | Node.js 24 LTS | Current long-term support release |
| Monorepo | npm workspaces | Built into npm, no extra tool to learn |
| Frontend | React 19 + Vite + React Router | Fast dev server, simple build, the "R" in MERN |
| Styling | Tailwind CSS v4 | Fast, consistent spooky theme through design tokens |
| Animation | Motion (formerly Framer Motion) | Fog, tombstone rise and candle flicker effects |
| Data fetching | TanStack Query | Caching, loading and error states for free |
| Backend | Express 5 | The "E" in MERN; simple and well known |
| Validation | Zod | One schema for request validation and AI output checking |
| Live updates | Server-Sent Events | One-way live log stream; simpler than WebSockets |
| Database | MongoDB Atlas (free M0 cluster) + Mongoose | The "M" in MERN; free and hosted |
| Scheduling | GitHub Actions `schedule` cron + `workflow_dispatch` | Free, needs no always-on server, can be triggered manually |
| Local scheduling | node-cron | Run shifts on your laptop while developing |
| HTML parsing | cheerio | Fast server-side HTML parsing for Banshee |
| Text diff | diff (jsdiff) | Line diffs for Banshee |
| Versions | semver | Resolve version ranges for Gravedigger |
| GitHub API | Octokit | Official GitHub client |
| AI | Amazon Bedrock (primary) or Google Gemini (fallback), behind the Oracle interface | Bedrock fits the AWS-sponsored event; the interface lets you switch providers with one setting |
| Notifications | Discord webhooks (+ optional email) | Free, no SDK, perfect for the demo |
| Security | helmet, express-rate-limit, cors | Standard Express hardening |
| Unit tests | Vitest | Fast, works with Vite and TypeScript |
| Property tests | fast-check | Property-based testing, which the Kiro write-up asks about |
| API tests | Supertest | Tests Express routes without a running server |
| HTTP mocking | MSW (Mock Service Worker) | Tests never hit real npm, OSV or GitHub |
| End-to-end | Playwright (one smoke test per app) | Proves the deployed app works |
| Code quality | ESLint + Prettier | Run automatically by a Kiro hook |
| Hosting | Render (or Koyeb) web service per app; MongoDB Atlas | One URL per app; Express serves the built React client |
| Video | OBS Studio + DaVinci Resolve or CapCut | Free recording and editing |
| License | MIT | Open source, visible in the repo's About section |

**AI cost control:** the Oracle only runs when something changed, caches every answer, and uses a small, cheap model. Set a monthly budget alert on your AWS or Google account before you start. If you have no AI key at all, the template-text fallback keeps both apps working.

## System architecture and data flow

Both apps are thin: each adds only a client, an investigator and a theme on top of the shared skeleton. The skeleton's runner, Oracle and notifiers make every database and external call.

```text
 Browser (users, judges)              GitHub Actions nightly.yml (02:00 IST)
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
| GET | `/demo/notice-board` | The demo page Banshee watches in the video | Public |
| POST | `/api/demo/notice` | Change the demo page (`irrelevant` or `relevant`) | Header `x-admin-secret` |

Long runs never block a request: `POST /api/runs` saves the run as `queued`, starts it in the background, and returns at once. The browser then follows `/stream`.

## Repository structure

One public GitHub repo, MIT licensed, with `/.kiro` at the root and the two apps in separate folders, as the Skeleton Crew rules require.

```text
graveyard-shift-kit/
├── .kiro/                       # REQUIRED at root, never in .gitignore
│   ├── steering/                # product, tech, structure, design-system, ...
│   ├── specs/
│   │   ├── skeleton-core/       # requirements.md, design.md, tasks.md
│   │   ├── skeleton-ui/
│   │   ├── summon-scaffolder/
│   │   ├── shift-gravedigger/
│   │   └── shift-banshee/
│   ├── hooks/                   # *.json hook files
│   ├── agents/                  # custom agents (crypt-keeper reviewer)
│   └── settings/                # MCP config (Context7, GitHub, MongoDB)
├── packages/                    # THE SKELETON
│   ├── core/                    # @gsk/core: runner, findings, oracle, notifiers, schedule
│   │   ├── src/
│   │   └── test/                # unit + property-based tests
│   ├── server/                  # @gsk/server: createShiftServer(), routes, SSE
│   └── ui/                      # @gsk/ui: theme, components, hooks
├── apps/
│   ├── gravedigger/             # APP 1
│   │   ├── client/              # React + Vite
│   │   ├── server/              # Express entry, investigator, extra routes
│   │   │   └── investigators/   # npm, osv, github checks + classify
│   │   ├── test/
│   │   ├── theme.ts
│   │   └── README.md
│   └── banshee/                 # APP 2, created with `npm run summon banshee`
│       ├── client/
│       ├── server/
│       │   ├── investigators/   # fetch, extract, diff, judge
│       │   └── demo/            # notice-board page
│       ├── test/
│       ├── theme.ts
│       └── README.md
├── templates/shift-app/         # what `summon` copies
├── power/                       # Kiro power: plugin.json, skills/summon-shift/SKILL.md
├── scripts/
│   ├── summon.ts                # scaffolder
│   └── seed-demo.ts             # preloads demo repos and runs
├── .github/workflows/
│   ├── ci.yml                   # typecheck, lint, test on every push
│   └── nightly.yml              # cron: calls /api/cron/run-due on both apps
├── docs/
│   ├── KIRO_USAGE.md            # the Kiro write-up, with screenshots
│   └── screenshots/
├── .env.example                 # every variable, no real values
├── LICENSE                      # MIT
├── package.json                 # npm workspaces root
└── README.md                    # pitch, live links, video, setup, architecture
```

**Root `package.json` scripts:** `dev:gravedigger`, `dev:banshee`, `build`, `test`, `test:props`, `lint`, `typecheck`, `summon`, `seed`.

**README must include:** one-line pitch, both live URLs, the YouTube video, a screenshot of each app, setup steps (`npm install`, copy `.env.example`, `npm run seed`, `npm run dev:gravedigger`), the architecture diagram, how to build a third app with `summon`, and the license.

## Kiro usage plan

Technological Implementation is judged on skilful use of Kiro, and weak Kiro use can get a project disqualified. So every part of this project goes through Kiro, and the evidence lives in `/.kiro` and `docs/KIRO_USAGE.md`. The write-up must cover the Kiro surfaces you used, custom agents, hooks, specs, steering, MCP, property-based testing and powers ([rules](https://kiroween.devpost.com/rules)).

**Kiro surfaces**

- **Kiro IDE:** main tool for specs, task execution, hooks and property-based testing (the correctness feature is IDE-only per the [specs docs](https://kiro.dev/docs/specs/)).
- **Kiro CLI:** run the `crypt-keeper` review agent and quick fixes from the terminal.
- **Kiro Crew (stretch):** run the nightly shifts as a Crew app for the Best Kiro Crew App bonus.

**Steering files (`.kiro/steering/`)**

Steering files are Markdown with optional front matter that controls when they load: `always`, `fileMatch`, `manual` or `auto` ([steering docs](https://kiro.dev/docs/steering/)).

| File | Inclusion | What it tells Kiro |
| --- | --- | --- |
| `product.md` | always | The pitch, users, the two apps, the hackathon goal and judging criteria |
| `tech.md` | always | The exact stack and versions from this doc; "no new libraries without asking" |
| `structure.md` | always | Folder layout, naming, import rules (apps import only from `@gsk/*` and their own folder) |
| `skeleton-contract.md` | always | The Shift, Run, Finding, Severity and Investigator types; apps must never change them |
| `design-system.md` | fileMatch `**/*.tsx`, `packages/ui/**` | Tokens, components, spooky microcopy, accessibility rules, no hard-coded colours |
| `investigators.md` | fileMatch `**/investigators/**` | Use `ctx.fetch` and `ctx.log`, handle every error per item, never throw out of a run |
| `api-conventions.md` | fileMatch `**/server/**` | Zod on every route, error format, rate limits, SSRF rules |
| `testing.md` | fileMatch `**/*.test.ts` | Vitest + MSW, no real network, property tests for pure functions |
| `demo-and-submission.md` | manual (`#demo-and-submission`) | Video script, Devpost checklist, write-up outline |

**Specs (`.kiro/specs/`)**

Each spec has `requirements.md` (user stories and acceptance criteria), `design.md` (architecture, data flow, errors, testing) and `tasks.md` (the implementation plan Kiro executes).

| Spec | Workflow | Covers |
| --- | --- | --- |
| `skeleton-core` | Requirements-first | Types, runner, Oracle, notifiers, `isDue`, Mongo models |
| `skeleton-ui` | Design-first | Theme, components, hooks |
| `summon-scaffolder` | Quick Spec | `scripts/summon.ts` and the template folder |
| `shift-gravedigger` | Requirements-first | Investigators, classification, graveyard UI |
| `shift-banshee` | Requirements-first | Fetch, extract, diff, judge, demo notice board |
| Bugfix specs | Bugfix | Use at least one for a real bug you hit; it records current, expected and unchanged behaviour |

When running tasks, Kiro can run all tasks in dependency "waves". Take screenshots of a spec mid-execution for the video and write-up.

**Hooks (`.kiro/hooks/*.json`)**

Hooks are JSON files with a `version` and a `hooks` array; each hook has a trigger, an optional matcher and an action that runs a command or prompts the agent ([hooks docs](https://kiro.dev/docs/hooks/)).

| Hook | Trigger | Action |
| --- | --- | --- |
| `lint-on-save` | File Save, `\.(ts\|tsx)$` | Command: `npx eslint --fix` |
| `test-investigators` | File Save, files under `investigators/` | Command: run that app's Vitest suite |
| `summon-on-new-shift-spec` | File Create, `.kiro/specs/shift-*/requirements.md` | Agent: "Run `npm run summon` for this spec's app name, then implement its investigator following `skeleton-contract.md`" |
| `design-guard` | File Save, `**/*.tsx` | Agent: "Check this component uses design tokens and has accessible labels; fix it if not" |
| `verify-on-stop` | Agent Stop | Command: `npm run typecheck && npm test` |
| `shell-guard` | Pre Tool Use, `shell` category | Command: a small script that blocks `git push --force`, `rm -rf` and anything reading `.env` |

Example, exactly as the docs show the format:

```json
{
  "version": "v1",
  "hooks": [{
    "name": "Lint on save",
    "trigger": "PostFileSave",
    "matcher": "\\.(ts|tsx)$",
    "action": { "type": "command", "command": "npx eslint --fix" }
  }]
}
```

For the other triggers (File Create, Agent Stop, Pre Tool Use), create them in Kiro's hook panel or check the [hook types page](https://kiro.dev/docs/hooks/types/) for the exact JSON names. Note that file hooks fire on the agent's edits, not your manual edits.

**The "summon" moment (our InteractionKit-style trick):** you ask Kiro for a new spec, `shift-banshee`. Creating its `requirements.md` fires the summon hook, which scaffolds `/apps/banshee` from the skeleton and starts wiring the investigator. Record this; it is the strongest proof that the template works.

**MCP servers (`.kiro/settings/mcp.json`)**

- **Context7:** current docs for Express 5, React 19, Tailwind v4, Mongoose and fast-check, so Kiro does not write outdated code.
- **GitHub MCP server:** lets Kiro read real `package.json` files from public repos while building Gravedigger.
- **MongoDB MCP server:** lets Kiro inspect collections and indexes while debugging.

**Our own Kiro power (`/power`)**

Powers package tools, workflows and best practices that Kiro loads on demand; the current format is a folder with a required `plugin.json`, optional `skills/` and optional `mcp.json` ([powers docs](https://kiro.dev/docs/powers/)).

- `plugin.json`: name "graveyard-shift", activation keywords such as "overnight agent", "scheduled check", "watcher".
- `skills/summon-shift/SKILL.md`: how to create a new shift app with the kit, the skeleton contract, and investigator rules.
- Pitch line: "Install the power, and Kiro knows how to build overnight agents." Judges can install it from the GitHub URL.

**Custom agent (`.kiro/agents/`)**

- `crypt-keeper`: a read-only reviewer agent that checks changes against the steering files before each commit. Custom agents do not load steering automatically, so add `"resources": ["file://.kiro/steering/**/*.md"]` to its config.

**Property-based testing (fast-check + Kiro's correctness feature)**

| Property | Why it matters |
| --- | --- |
| Zombie score is always between 0 and 100 | The UI and candle meter can trust it |
| Adding a risk signal never lowers a package's score | Classification cannot go backwards |
| Every package maps to exactly one status (Dead, Cursed, Zombie, Ghost or Alive) | No package falls through the cracks |
| `diff(a, a)` is empty, and any whitespace-only change is ignored | Banshee never wails for nothing |
| `isDue` never runs a shift twice in one window | No duplicate notifications |
| Resolved versions always satisfy the declared semver range | Gravedigger checks the right version |

**Evidence to collect as you build** (for the write-up and video)

- [ ] Screenshot of each spec's `tasks.md` with tasks completing
- [ ] Screen recording of the summon hook creating Banshee
- [ ] A property test failure Kiro then fixed (screenshot before and after)
- [ ] The `shell-guard` hook blocking a risky command
- [ ] Context7 being used in a Kiro chat
- [ ] The power installed in a fresh Kiro workspace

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

Use spooky words in headings and buttons, but keep the explanation text plain and clear. A judge must always understand what a number means.

**Accessibility (also counts toward Design)**

- Text contrast at least 4.5:1 against its background; check every token pair.
- Severity is never shown by colour alone: each has an icon and a text label.
- Full keyboard use, visible focus rings, `aria-live` on the séance log.
- Respect `prefers-reduced-motion`: turn off fog, flicker and rising animations.
- Sound is off by default; the banshee wail is synthesised with the Web Audio API, so there are no licensing issues.

**Brand safety:** do not use npm, GitHub, Discord or any university logos or names in the visuals. Mention services by name in text only, and keep the demo notice board fictional.

## Deployment and environment

Each app deploys as one web service (Express serving the built React client) with its own public URL, both using one free MongoDB Atlas cluster. GitHub Actions triggers the nightly runs. Deploy a "hello world" version in the first chunk, not at the end.

**Hosting map**

| Piece | Where | Notes |
| --- | --- | --- |
| Gravedigger | Render web service (free) | Build: `npm ci && npm run build -w apps/gravedigger`; start: `npm run start -w apps/gravedigger` |
| Banshee | Second Render web service | Same commands with `apps/banshee` |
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

Never commit `.env`. Add `.env` to `.gitignore` but **never** `.kiro`.

**Keeping it alive through judging (Dec 16 to Jan 29)**

- Free servers often sleep when idle. The Crypt loader covers the wake-up time, and the Devpost text should say "first load may take up to a minute".
- Run `npm run seed` after deploying so the three demo repos and a demo Banshee watch always show results.
- GitHub disables scheduled workflows in public repos after 60 days without repo activity. Your submission (Dec 4) to the end of judging (Jan 29) is under 60 days, so you are covered.
- Set budget alerts on your AI provider and keep the key funded until February.
- Check both URLs once a week during judging. Do not push code changes after the deadline; only fix outages if needed, and note it in Devpost if you do.

**Test credentials:** none needed, since there are no accounts. In the private Devpost field, give judges the `ADMIN_SECRET` so they can trigger the Banshee demo themselves.

## Testing strategy

Tests run offline and fast: no test ever calls the real npm, OSV, GitHub or AI APIs. The aim is confidence in the skeleton (shared by both apps) and in each investigator's logic, not a high coverage number.

| Layer | Tool | What we test | Target |
| --- | --- | --- | --- |
| Unit | Vitest | `classify()`, scoring, `isDue`, text extraction, report formatting | Every pure function in `@gsk/core` and both investigators |
| Property-based | fast-check | The six properties in the Kiro usage plan | All pass with 1,000 runs each in CI |
| Investigators | Vitest + MSW | Recorded API responses (fixtures) for a healthy, a deprecated, an archived and a vulnerable package | Each signal produces the right severity |
| API | Supertest | Every standard route: validation errors, owner-key checks, cron secret, rate limit | Happy path + one failure per route |
| Oracle | Vitest | JSON validation, cache hits, template fallback when no key | Never crashes on bad AI output |
| End-to-end | Playwright | Gravedigger: dig a demo repo, see tombstones. Banshee: change the demo page, see a wail | One smoke test per app against the live URL |
| Manual QA | Checklist | Mobile layout, keyboard only, reduced motion, slow network, cold start | Before recording the video |

**Fixtures:** save real responses once into `test/fixtures/*.json` (for example the registry document of a package you know is deprecated), then serve them through MSW. This also lets you demo offline if the network fails during recording.

## Security and privacy

Both apps fetch things from the internet on a user's behalf and send text to an AI model, so the main risks are request forgery, abuse and prompt injection. The skeleton handles all of these once, so both apps get them for free.

| Risk | Protection |
| --- | --- |
| Server-side request forgery (Banshee fetching internal addresses) | Allow only `http`/`https`; resolve DNS first and block private, loopback and link-local ranges, including the cloud metadata address `169.254.169.254`; re-check after redirects; max 3 redirects |
| Huge or slow pages | 10-second timeout and 2 MB size cap in `ctx.fetch()` |
| Abuse of the public Dig and Preview buttons | `express-rate-limit` per IP; max 300 dependencies per dig; queue at most 3 runs at once |
| Prompt injection from page text or package data | The Oracle passes fetched text as clearly marked data, tells the model to ignore instructions inside it, and accepts only JSON that passes Zod validation; the AI never triggers actions |
| Leaked secrets | All secrets in environment variables; `.env.example` has no real values; the `shell-guard` hook blocks reading `.env` |
| Cron endpoint misuse | `x-cron-secret` header compared in constant time |
| Other people's watches | Every shift route checks the `x-owner-key` header |
| Webhook URLs (they act like passwords) | Never returned by the API after saving; shown masked in the UI |
| GitHub token power | Fine-grained, read-only, public repositories only |
| Common web attacks | `helmet` security headers, strict CORS (own origin), JSON body size limit, no HTML rendering of fetched content (text only) |

**Privacy:** no accounts, no names, no tracking. The app stores only targets, results, and the webhook address you choose to give. Add a short privacy note in the footer and a "delete my watches" button.

## Build plan in chunks

The project is built in nine chunks, in this order. Each chunk ends with something that works, so if time runs out you still have a complete, submittable project. For each chunk, I hand you the Kiro files first (steering, specs, hooks), and you build it in Kiro.

1. **Foundation**
   - Build: public repo with MIT license, Kiro installed, free credits requested, MongoDB Atlas cluster, npm workspaces set up, a "hello" page live online with `/api/health`.
   - I hand you: `product.md`, `tech.md`, `structure.md` and `skeleton-contract.md` steering files, plus `.env.example`.
   - Done when: the hello page loads from its public URL.
2. **Skeleton core**
   - Build: `@gsk/core` and `@gsk/server` with the runner, findings, Oracle (with no-key fallback), Discord notifier, live log stream, cron route and all property tests.
   - I hand you: the `skeleton-core` spec, `testing.md` and `investigators.md` steering, and the lint, test and verify hooks.
   - Done when: a fake test investigator runs end to end and its log streams to the browser.
3. **Skeleton UI, summon and power**
   - Build: `@gsk/ui` theme and components, the Crypt loader, `npm run summon`, the summon hook and the `/power` folder.
   - I hand you: the `skeleton-ui` and `summon-scaffolder` specs, `design-system.md` steering, the summon hook, and the power's `plugin.json` and `SKILL.md`.
   - Done when: `npm run summon test-app` creates a working empty app.
4. **Gravedigger**
   - Build: npm, OSV and GitHub checks, classification and zombie score, graveyard UI, tombstone drawer, Markdown export, Watch nightly, demo seed data.
   - I hand you: the `shift-gravedigger` spec and a list of real packages to use as test fixtures.
   - Done when: digging a real repo shows correct tombstones and a Discord Morning Report.
5. **Banshee (summoned on camera)**
   - Build: create the `shift-banshee` spec in Kiro while recording, let the hook summon the app, then the fetch, diff and judge investigator, demo notice board and wail log.
   - I hand you: the `shift-banshee` spec and the Oracle judge prompt.
   - Done when: an irrelevant change is ignored and a relevant one triggers a wail.
6. **Polish and harden**
   - Build: accessibility fixes, every protection in the Security table, empty and error states, mobile layout.
   - I hand you: `api-conventions.md` steering, the `shell-guard` and `design-guard` hooks, and the `crypt-keeper` review agent.
   - Done when: the manual QA checklist in Testing passes.
7. **Ship**
   - Build: both apps deployed, demo data seeded, nightly workflow run once, CI green, README complete.
   - I hand you: `nightly.yml`, `ci.yml` and a README draft.
   - Done when: both URLs work in a logged-out browser after a cold start.
8. **Story**
   - Build: record and upload the video, write the Devpost page, `docs/KIRO_USAGE.md`, the blog post and the social post.
   - I hand you: drafts of the Devpost text, the Kiro write-up and the blog post, built from your screenshots.
   - Done when: every link is public and works.
9. **Final check and submit**
   - Go through the Submission checklist and submit well before the deadline (Sat Dec 5, 3:30 AM IST).
   - Only if chunks 1 to 8 are done with time to spare: the Kiro Crew stretch goal, before submitting.

**If time gets tight:** chunks 1 to 5, 7, 8 and 9 are the must-haves. Chunk 6 can shrink to accessibility basics and SSRF protection only.

## Demo video script (target 2:45)

Judges are not required to watch past 3 minutes, so the video is planned to 2:45 with a hook in the first 10 seconds. It must show both apps working in a real browser, be public on YouTube, and use no copyrighted music or third-party trademarks.

| Time | On screen | Voiceover (say it in your own words) |
| --- | --- | --- |
| 0:00–0:12 | Black screen, a candle lights, text types: "While you slept, 3 of your dependencies died." | "Things break while nobody is watching. What if something watched for you?" |
| 0:12–0:30 | Title card: Graveyard Shift Kit. Quick architecture diagram: one skeleton, two apps | "Graveyard Shift Kit is an open-source template for overnight agents. One skeleton, two very different apps." |
| 0:30–1:15 | Gravedigger: paste a repo, press Dig, séance log streams, graveyard rises, open a doom tombstone, copy the fix, press Watch nightly, Discord Morning Report arrives | "Gravedigger digs through your npm dependencies, finds the dead, cursed and abandoned ones, and tells you exactly how to fix them." |
| 1:15–1:40 | Time-lapse: Kiro creates the `shift-banshee` spec, the summon hook fires, `/apps/banshee` appears, tasks complete | "To prove the template, I built a second app from it. A Kiro hook summoned it from a spec." |
| 1:40–2:10 | Banshee: watch the demo notice board with intent "semester 5 results". Irrelevant change: faded "ignored" entry. Relevant change: wail, Discord ping, Oracle's reason | "Banshee only wails when the change actually matters to you. Not every timestamp. Just the news you are waiting for." |
| 2:10–2:35 | Fast cuts: steering files, specs with tasks running, hooks firing, a property test catching a bug, Context7 in chat, the power being installed | "Kiro built this with me: specs, steering, six hooks, three MCP servers, property-based tests, and a power anyone can install." |
| 2:35–2:45 | Both apps side by side, GitHub URL, "Summon your own" | "It's open source. Summon your own night watch." |

**Recording tips**

- Record at 1080p with OBS; zoom in on important UI moments in the editor.
- Record each segment separately, then cut. Use seeded demo data and the demo notice board so nothing depends on luck.
- Use royalty-free music from the YouTube Audio Library or none. Add captions.
- Record clear audio with any decent microphone in a quiet room; speak slowly.
- Upload as **Public** (not unlisted or private) and check the link in a logged-out browser.

## Devpost write-up, blog and social

The written submission is read alongside the video, so it should be scannable, specific and honest about what works. Write it in the Story chunk, using the evidence collected while building.

**Devpost project page outline**

1. **Inspiration:** things decay while nobody watches; the hackathon's Skeleton Crew challenge.
2. **What it does:** the skeleton, Gravedigger and Banshee, with one screenshot each and both live URLs.
3. **How we built it:** stack, architecture diagram, the summon flow.
4. **How Kiro was used:** one short subsection for each area the rules list: Kiro surfaces (IDE, CLI, Crew if used), custom agents, hooks, spec-driven development, steering docs, MCP, property-based testing and powers. Include screenshots and link to `docs/KIRO_USAGE.md`.
5. **Challenges:** for example SSRF protection, making AI output reliable, free-tier cold starts.
6. **Accomplishments:** a second app built from the template in about a day; property tests that caught real bugs.
7. **What we learned:** honest notes from learning MERN while building.
8. **What's next:** PR-opening Resurrect button, more ecosystems, more shift apps.

**Form fields to fill:** main category Skeleton Crew; bonus categories Blog, Social Blitz (and Kiro Crew App if built); public GitHub URL; YouTube URL; both app URLs; blog URL; social post URL; private testing notes (the `ADMIN_SECRET`).

**Blog post (Bonus Blog Prize)**

- Publish on a public platform such as dev.to, Hashnode or Medium **before the deadline**.
- Must say it was written for the Kiroween 2026 hackathon.
- Suggested title: "I learned MERN by building a graveyard: how Kiro specs and hooks built two apps from one skeleton."
- Content: your learning journey, the summon hook, the best steering file, one property test that saved you, screenshots, links to the repo and video.

**Social post (Social Blitz Prize)**

- On X or LinkedIn, during the submission period.
- The post must **start with** `#KiroweenHackathon26`.
- Share your favourite thing about Kiro and how it changed the way you develop. Attach a short GIF of the graveyard rising.

## Submission checklist

Tick every item before pressing Submit; most disqualifications come from a missing requirement, not a weak idea. Aim to submit by the evening of Fri Dec 4 IST, well before the 3:30 AM Dec 5 cutoff.

**Required by the rules**

- [ ] Repo is public on GitHub (not GitLab or Bitbucket)
- [ ] MIT license file present and shown in the repo's About section
- [ ] `/.kiro` at the repo root with steering, specs and hooks, and not listed in `.gitignore`
- [ ] Two separate app folders: `/apps/gravedigger` and `/apps/banshee`
- [ ] All source code, assets and setup instructions in the repo
- [ ] Both apps live at public URLs and working after a cold start
- [ ] Demo video under 3 minutes, public on YouTube, shows the apps running, no copyrighted music or third-party trademarks
- [ ] Text description of features
- [ ] Kiro write-up covering surfaces, custom agents, hooks, specs, steering, MCP, property-based testing and powers
- [ ] Category selected: Skeleton Crew; bonus categories selected
- [ ] Any pre-existing code disclosed (standard frameworks and starter templates are allowed)

**Bonus prizes**

- [ ] Blog post published before the deadline, says it was written for Kiroween 2026, URL added
- [ ] Social post starts with #KiroweenHackathon26, shares your favourite Kiro feature, URL added
- [ ] Kiro Crew app repo and feature write-up (only if built)

**Quality checks**

- [ ] README has pitch, live links, video, screenshots, setup steps, architecture and summon guide
- [ ] Demo data seeded on both apps
- [ ] Nightly workflow ran at least once successfully
- [ ] CI is green
- [ ] Tested in a logged-out browser and on a phone
- [ ] No secrets in the repo history (search for keys before making it public)
- [ ] AI budget alert set and key funded until February
- [ ] Free Kiro credits requested before Wed Dec 2, 1:30 AM IST

## Risks, fallbacks, stretch goals and learning path

The biggest risk is running out of time while learning, so the plan protects a working, submitted MVP first and treats everything else as optional.

**Risks and fallbacks**

| Risk | Fallback |
| --- | --- |
| Falling behind schedule | Cut in this order: Banshee PDF/RSS, Resurrect PRs, trend chart, email notifier, Kiro Crew. Never cut the summon demo, the séance log or the video |
| AI provider setup or cost problems | Set `ORACLE_PROVIDER=none`; template epitaphs and a keyword-match judge keep both apps working |
| GitHub API rate limits during demo | Read-only token, 12-hour cache, pre-seeded demo repos |
| Free host sleeping or down during judging | Crypt loader, seed data, weekly checks, a second host ready to redeploy |
| A Kiro feature behaves differently than expected | Check kiro.dev/docs, ask in the Kiro Discord, and describe in the write-up what you used instead |
| Real sites block Banshee | The demo notice board guarantees a working demo; document the static-HTML limit honestly |
| Learning curve on TypeScript | Keep `strict` on but allow Kiro to explain errors; switch a file to plain JS only as a last resort |

**Stretch goals (only after the checklist is complete)**

1. Kiro Crew app running the nightly shifts (Best Kiro Crew App bonus).
2. Resurrect button that opens a version-bump pull request.
3. A third tiny app built with `summon` in under an hour (for example an SSL certificate expiry watcher), shown in the video's last seconds.
4. Python and other ecosystems for Gravedigger.

**Learning path (do it while building, not before)**

- **During Foundation:** JavaScript and TypeScript basics as needed; how npm workspaces work; the Kiro getting-started docs.
- **During the skeleton chunks:** React components, props and state on [react.dev](https://react.dev); Express routing on [expressjs.com](https://expressjs.com).
- **Before Gravedigger:** MongoDB basics and Mongoose models ([MongoDB docs](https://www.mongodb.com/docs/)).
- Ask Kiro to explain every file it writes for the skeleton. You will need to explain your own project on video and in the blog.

**Sources**

- [Kiroween 2026 overview](https://kiroween.devpost.com/) and [official rules](https://kiroween.devpost.com/rules)
- [Kiroween 2025 project gallery](https://kiroween-2025.devpost.com/project-gallery) and the 2025 Grand Prize winner [InteractionKit](https://github.com/Harpita-P/Kiro-InteractionKit)
- Kiro docs: [hooks](https://kiro.dev/docs/hooks/), [hook types](https://kiro.dev/docs/hooks/types/), [steering](https://kiro.dev/docs/steering/), [specs](https://kiro.dev/docs/specs/), [powers](https://kiro.dev/docs/powers/)
- [Introducing Kiro Crew](https://kiro.dev/blog/introducing-kiro-crew/)
