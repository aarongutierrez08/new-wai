# new-wai

CLI tool that configures AI-driven development environments for any project.

## What it does

The user runs `new-wai init`, answers questions step by step, and the tool sets up a GitHub repository where AI agents automatically refine issues, develop code, and review PRs. The human only creates issues — the agents handle the rest.

## How we work

- **TDD**: write failing test first, then implement, then refactor
- **One step at a time**: after each step, stop and wait for confirmation
- **Ask before deciding**: any decision about tech stack, libraries, or architecture must be confirmed before implementing

## Tech stack

- **Runtime**: Node.js + TypeScript
- **Package manager**: pnpm with workspaces (monorepo)
- **Primary integrations**: GitHub, GitHub Actions, GitHub Issues, GitHub Projects, Gemini (free tier)
- **Extensible**: designed to support GitLab, Jira, Redmine, Claude, OpenAI, etc. in the future

## Architecture

```
new-wai/
  packages/
    core/     ← shared logic: providers, agents, config
    cli/      ← terminal interface (depends on core)
  pnpm-workspace.yaml
  package.json
  CLAUDE.md
```

### Provider pattern

All integrations are behind interfaces to allow future extensibility:

```
packages/core/src/
  providers/
    git/
      interface.ts           ← IGitProvider
      github/
    project-management/
      interface.ts           ← IPMProvider
      github-projects/
    ai/
      interface.ts           ← IAIProvider
      gemini/
  agents/
    issue-refiner/
    developer/
    pr-reviewer/
```

Never couple business logic directly to a specific provider (GitHub, Gemini, etc.). Always go through the interface.

## Development roadmap

1. **Etapa 1** — `new-wai init`: interactive questions + generate `wai.config.json` locally
2. **Etapa 2** — Create the GitHub repo from config
3. **Etapa 3** — Configure GitHub Actions (the agents)
4. **Etapa 4** — Full flow: issue → refiner agent → developer agent → reviewer agent

Each etapa must be fully testable before moving to the next.

## Generated project structure

Projects created by `new-wai init` will include:

```
.claude/
  skills/
    refiner/SKILL.md    ← refines vague issues (adds acceptance criteria, tasks, etc.)
    developer/SKILL.md  ← implements issues (branch, tests, code, PR)
    reviewer/SKILL.md   ← reviews PRs (quality, tests, conventions)
```

GitHub Actions trigger each skill based on events:
- `issues.opened` → refiner
- `issues.labeled: ready` → developer
- `pull_request.opened` → reviewer

## Conventions

- All code in TypeScript with strict mode enabled
- Tests use Vitest
- Each package has its own `tsconfig.json`
- Commit messages in English, imperative tense
- Never skip a failing test — fix it or delete it consciously

## Known loop gaps

The loop today validates a PR with `pnpm test` + `tsc --noEmit` + Reviewer reading the diff against AGENTS.md. It never runs the target app integrated: no `next build`, no real DB, no HTTP probe. As a result, runtime-only failures slip through unit tests and reach the user:

- **DB↔code contract drift.** A Zod schema can assume `NUMERIC` is a string while PostgREST returns a number; mocks confirm the wrong assumption and tests stay green. Real example: `my-investments/lib/investments/storage.ts` shipped through Stage 2 with this exact bug.
- **Env-var wiring.** `lib/supabase.ts` throws when `NEXT_PUBLIC_SUPABASE_URL` is missing, but unit tests mock the client and never reach `requireEnv`. The first `next dev` is the first time anyone notices.
- **Migration applied vs. data accessible.** A migration succeeding is not the same as the app being able to round-trip data through it.

**Pending capability:** add an integration smoke step to the Reviewer (or a pre-Reviewer phase) that boots Supabase locally, runs `next build`, hits `/`, and asserts no runtime error before the PR can be approved. Until that exists, any feature touching persistence boundaries needs human-in-the-loop verification before being declared complete.
