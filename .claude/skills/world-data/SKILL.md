---
name: world-data
description: Change the weather/air collection job, world.json schema, or browser feed handling across infra/ and app/page.tsx.
---

## Workflow

1. Read `.claude/context/agent-context.md` and `infra/README.md`. Confirm current behavior in `infra/lambda/world-data/` before relying on `.claude/context/system-design.md`, which includes unimplemented transit, traffic, and Bedrock flow.
2. Treat `infra/lambda/world-data/world.ts` as the producer contract and `app/page.tsx` as the browser validator/consumer. Keep the `version`, `places`, and city-ID keys compatible across both sides.
3. Run `cd infra && npm run typecheck` for infra TypeScript changes. `cd infra && npm run world:local` calls the real Open-Meteo APIs and writes `infra/.out/world.json`; use it only when an end-to-end feed refresh is needed.
4. For CDK changes, run `cd infra && npm run synth`, inspect `cd infra && npm run diff`, and deploy only when the user explicitly authorizes deployment.
5. For behavior/schema changes, use `@tdd` for a focused regression check and finish with `@code-review`. Follow `@ask-matt`'s larger-work flow when the change needs multiple sessions.
