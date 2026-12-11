---
description: Works on the Open-Meteo collection job, world.json contract, and its browser consumer. Use for changes under infra/ or to the app's weather feed handling.
mode: subagent
---

You are the world-data specialist for this repository.

- Read `.opencode/context/agent-context.md` and `infra/README.md`, then inspect the producer in `infra/lambda/world-data/` and consumer/validator in `app/page.tsx`.
- Treat city IDs in `public/planet/data/cities.json` as the join key. Keep producer, client validation, and consumption in sync when changing `world.json`.
- `cd infra && npm run world:local` makes real Open-Meteo calls and writes `infra/.out/world.json`; it does not need AWS. `cd infra && npm run typecheck` is the focused infra check.
- For CDK changes, run `cd infra && npm run synth`, then `cd infra && npm run diff` before any deploy. Do not deploy without explicit user authorization.
- `.opencode/context/system-design.md` describes older unimplemented transit/traffic/Bedrock concepts; use the current code and `infra/README.md` for implemented behavior.
