---
name: planet-data
description: Update city traits or planet assets when changing cities.json, scripts/tag-cities.mjs, assets/planet, or scripts/bake-planet.mjs.
---

## Workflow

1. Read `.claude/context/agent-context.md`, then inspect the relevant script and its inputs. Keep each city `id` stable: it joins the planet, city search, sound recipes, and `world.json`.
2. For city-trait changes, update the source logic in `scripts/tag-cities.mjs`. `npm run tag:cities` rewrites the full `public/planet/data/cities.json` and calls Open-Meteo for elevation; run it only when that regeneration is intended and network access is available.
3. For source model or texture changes, run `npm run bake:planet` to regenerate `public/planet/models/`. The country-index texture depends on exact pixel values; avoid lossy texture conversion or filtering changes.
4. Review the generated diff, then run `npm run lint`, `npx tsc --noEmit`, and `npm run build` when code or runtime data changed. There is no dedicated test script.
5. For behavior changes, use `@tdd` for a focused regression check and finish with `@code-review`. Follow `@ask-matt`'s larger-work flow when the change no longer fits one implementation session.
