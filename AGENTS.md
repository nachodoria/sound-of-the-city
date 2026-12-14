# Repository instructions

## Structure and checks
- `app/` is the Next.js 16 App Router app; `app/page.tsx` composes the browser-only Three.js planet and Tone.js sound engine. Feature code lives in `components/planet/` and `components/soundscape/`.
- `public/planet/data/cities.json` is the shared city-ID source for the browser and `infra/`. `infra/` is a separate AWS CDK package with its own `package.json`, lockfile, and TypeScript config; root lint/typecheck exclude it.
- Install with `npm ci`. Root checks: `npm run lint`, `npx tsc --noEmit`, `npm run build`. Focused sound scheduler regression: `node --test scripts/tests/sound-schedule-order.test.mjs`; there is no general test suite.
- In `infra/`, install with `npm ci` and run `npm run typecheck`; for CDK changes run `npm run synth` then review `npm run diff` from that directory. Deploy only when explicitly requested.

## Data and generated assets
- `npm run bake:planet` rebuilds `public/planet/models/` from `assets/planet/`. Run it after changing planet source assets; preserve exact pixel values in the country index texture.
- `npm run tag:cities` rewrites `public/planet/data/cities.json`, reads `assets/planet/textures/earth_albedo.png`, and calls Open-Meteo for elevation. Run only when regenerating city traits is intended; it needs network access.
- `cd infra && npm run world:local` calls the real Open-Meteo APIs (and TomTom traffic when `TOMTOM_API_KEY` is in git-ignored `infra/.env`) and writes `infra/.out/world.json`; it needs no AWS credentials. Each run spends TomTom free-tier tiles, so run it sparingly. Coordinate `infra/lambda/world-data/world.ts` changes with the consumer and validator in `app/page.tsx`.
- Read the harness-local context index (`.opencode/context/agent-context.md` or `.claude/context/agent-context.md`) for implementation status and detailed design/evidence notes.
- OpenCode specialists are in `.opencode/agents/`; reusable cross-tool task skills are in `.claude/skills/`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
