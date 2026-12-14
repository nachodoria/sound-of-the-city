---
name: world-data
description: Change the weather, air-quality or TomTom traffic collection job, world.json schema, or browser feed handling across infra/ and app/page.tsx.
---

## Workflow

1. Read `.claude/context/agent-context.md` and `infra/README.md`. Confirm current behavior in `infra/lambda/world-data/` (`collect.ts`, `tomtom.ts`) before relying on `.claude/context/system-design.md`, which includes unimplemented transit and Bedrock flow and an older traffic design.
2. Treat `infra/lambda/world-data/world.ts` as the producer contract and `app/page.tsx` as the browser validator/consumer. Keep the `version`, `places`, and city-ID keys compatible across both sides.
3. Run `cd infra && npm run typecheck` for infra TypeScript changes. `cd infra && npm run world:local` calls the real Open-Meteo APIs and, with `TOMTOM_API_KEY` in git-ignored `infra/.env`, fetches every TomTom traffic tile, then writes `infra/.out/world.json`. Each run spends free-tier tiles (200K/month, ~122K already used hourly), so use it only when an end-to-end feed refresh is needed. Never print or commit the key.
4. For CDK changes, run `cd infra && npm run synth`, inspect `cd infra && npm run diff`, and deploy only when the user explicitly authorizes deployment.
5. For behavior/schema changes, use `@tdd` for a focused regression check and finish with `@code-review`. Follow `@ask-matt`'s larger-work flow when the change needs multiple sessions.
