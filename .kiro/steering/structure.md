---
inclusion: always
---
# Project structure and conventions

```text
graveyard-shift-kit/
├── .kiro/                 # steering, specs, hooks, agents, settings (MUST stay in git)
├── packages/              # THE SKELETON
│   ├── core/              # @gsk/core: types, runner, findings, oracle, notifiers, schedule
│   ├── server/            # @gsk/server: createShiftServer(), standard routes, SSE
│   └── ui/                # @gsk/ui: theme, components, hooks
├── apps/
│   ├── gravedigger/       # APP 1: client/, server/, server/investigators/, test/, theme.ts
│   └── banshee/           # APP 2: client/, server/, server/investigators/, server/demo/, test/, theme.ts
├── templates/shift-app/   # copied by `npm run summon <name>`
├── power/                 # Kiro power: plugin.json, skills/summon-shift/SKILL.md
├── scripts/               # summon.ts, seed-demo.ts
├── .github/workflows/     # ci.yml, nightly.yml
├── docs/                  # PROJECT_SPEC.md, KIRO_USAGE.md, screenshots/
├── .env.example
├── CLAUDE.md              # Claude Code's role (planner, reviewer, git); do not edit
├── LICENSE                # MIT
└── package.json           # npm workspaces root
```

## Import rules
- Apps import only from `@gsk/core`, `@gsk/server`, `@gsk/ui` and their own folder.
- Apps never import from each other.
- `packages/*` never import from `apps/*`.

## Naming
- Files: `kebab-case.ts`; React components: `PascalCase.tsx`, one component per file.
- Types and interfaces: `PascalCase`; functions and variables: `camelCase`; env vars: `UPPER_SNAKE_CASE`.
- Tests sit in each package's or app's `test/` folder as `<name>.test.ts`; property tests as `<name>.props.test.ts`.

## Root scripts
`dev:gravedigger`, `dev:banshee`, `build`, `test`, `test:props`, `lint`, `typecheck`, `summon`, `seed`.

## Never
- Never add `.kiro` to `.gitignore`.
- Never commit `.env`.
- Never create files outside this structure without saying why.
