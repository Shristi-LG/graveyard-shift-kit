---
inclusion: always
---
# Product: Graveyard Shift Kit

## What it is
An open-source MERN + TypeScript template for building **overnight agents**: scheduled jobs that
investigate something while you sleep and leave a spooky "Morning Report".

The repo contains one shared skeleton and two apps built from it:

- **Skeleton** (`/packages`): job runner, standard findings model, AI "Oracle" helper, notifiers,
  live log stream, and a spooky React UI kit. `npm run summon <name>` scaffolds a new app.
- **Gravedigger** (`/apps/gravedigger`): give it a public GitHub repo; it finds "zombie" npm
  dependencies (deprecated, archived, vulnerable, abandoned, badly outdated) and shows them as
  tombstones with an explanation and fix commands.
- **Banshee** (`/apps/banshee`): watches a web page plus a plain-language intent ("tell me when
  semester 5 results are announced"); it only notifies ("wails") when a change matches the intent.

## Who it is for
- Gravedigger: solo developers, small startups, student teams, open-source maintainers.
- Banshee: students, job seekers, developers waiting on a specific announcement.
- Skeleton: developers who want their own overnight agent quickly.

## Why it exists (hackathon)
Built for the Kiroween 2026 hackathon, category **Skeleton Crew** (a template shown with two
distinct apps). Judges score equally on: Potential Impact, Technological Implementation (use of
Kiro), Design, Innovation, Presentation. Deadline: Dec 4, 2026, 2:00 PM PT.

## Product rules
- Both apps must work for judges with no login and no setup: seeded demo data, a demo notice board.
- Spooky words in headings and buttons; plain, clear words in explanations.
- Severity levels everywhere: `whisper` (info), `omen` (warning), `doom` (critical).
- No third-party logos or trademarks in visuals; the demo notice board is fictional.

Full specification: see the `project-spec` steering file or `docs/PROJECT_SPEC.md`.
