# Sound of the City context

Detailed context files are mirrored beside this index so OpenCode can retrieve them directly. When source docs under `docs/` change, update these mirrors in both `.claude/context/` and `.opencode/context/`.

## Implemented system

- The browser loads city traits from `public/planet/data/cities.json` and one `world.json` feed; hover previews and selected-city music are played locally with Tone.js from recorded samples in `public/samples/`. City IDs join the planet, city search, sound recipes, and weather feed.
- `infra/` runs the hourly Open-Meteo weather/air-quality and TomTom traffic collection and publishes `world.json` to S3 behind CloudFront. Its schema is in `infra/lambda/world-data/world.ts`; the app validates/consumes it in `app/page.tsx`.
- For asset generation, the executable sources are `assets/planet/` plus `scripts/bake-planet.mjs`; output is under `public/planet/models/`. City trait generation is implemented by `scripts/tag-cities.mjs`.

## Retrieve detailed context when relevant

- `system-design.md`: earlier system design. Its transit and Bedrock flow is not implemented; traffic is implemented differently (TomTom raster flow tiles, see `infra/README.md`). Use source and `infra/README.md` for current behavior.
- `sound-design.md`: the implemented sound engine (live data → mood → band and genre → written parts).
- `city-sound-dna.md`: Bedrock knowledge-base source guidance for preserving distinct city identities; not connected to the current runtime.
- `agent-toolkit-evidence.md`: historical installation/usage record, not a setup prerequisite. `aws-amplify-proof.png` is the available evidence image.
- `infra/README.md`: operational guide for running and deploying the data job.
