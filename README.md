# new-wai

A tool that turns AI agents into a development team. You describe what you
want; the agents build it, review it, and merge it into your project — all
on their own.

## How it works

1. You open an issue in your repository describing what you want.
2. The agents take over:
   - One clarifies the request into concrete requirements.
   - Another writes the code and opens a pull request.
   - A third reviews it. If it needs changes, the second one fixes it.
3. The pull request gets merged. You come back and the work is done.

Your job stays focused on deciding *what* to build. The agents handle the *how*.

## Where it is

An experimental personal project, in active development.

- The full loop works on a test app: agents plan features, build them,
  review them, and merge them without help.
- Some runtime errors still slip through — bugs that only appear when the
  app is actually running. A quick human check before each merge is
  recommended for now.
- Next big step: get the agents to catch those errors on their own.

## Tech

Node.js + TypeScript. Integrated with GitHub. Uses Gemini and Claude as the
AI agents.
