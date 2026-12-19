# City Sound DNA

## Purpose

Give each city a recognizable musical identity even when nearby cities share the same weather, biome, or broad music region. **Weather describes this hour; City DNA describes this place.** A rainy hour in Toronto and Montreal can share a subdued, wet mood without becoming the same song.

Use the stable city ID (`toronto`, `montreal`, etc.) to retrieve the matching profile. Do not combine profiles or infer one city's identity from another city's profile.

## Generation rules

1. **Keep live conditions truthful.** Weather, air quality, traffic, and local time shape the current mood, energy, brightness, and permissible musical choices. City DNA must not erase a storm, make unsafe conditions sound benign, or ignore missing/stale readings.
2. **Let the city choose within that envelope.** Use its DNA to choose among compatible genres and to shape groove, harmony, motif, instrument roles, density, and production. Treat profile preferences as weights or tendencies, not an instruction to force one genre in every condition.
3. **Preserve identity across hours.** A city's tonic, motif character, and signature tendencies should recur. Vary the arrangement and selected details from hour to hour, but do not randomize the city's identity.
4. **Separate similar cities on several dimensions.** When two cities have similar live conditions or share a region, retain their common broad mood but make at least three audible choices different where the requested recipe permits: groove/feel, motif rhythm or contour, harmonic habit, instrument roles, density, ambience, room, brightness, or stereo width. Do not rely on key alone to make two songs distinct.
5. **Use evidence carefully.** Repository facts (city ID, country, latitude, longitude, biome, elevation, density, and coastal flag) can ground a profile. Cultural or musical-history claims need a reliable source in the profile. If there is no evidence, describe a proposed sound as a creative direction—not as a fact about residents or local tradition. Avoid stereotypes based on nationality, language, or geography.
6. **Respect the caller's schema.** This document describes musical intent, not an API contract. If the calling prompt requires JSON or a specific recipe shape, return only fields supported by that schema; do not invent new engine fields.

## Identity dimensions

Use several dimensions together rather than attaching a single genre label to each city.

| Dimension | Useful distinction |
| --- | --- |
| Motif | Note lengths, contour, pickup, syncopation, and recurring phrase shape |
| Groove | Straight, lilt, swing, or triple feel; rhythmic density and placement |
| Harmony | Functional movement, modal vamp, plagal motion, descending line, or another supported habit |
| Ensemble | Which instruments carry chords, bass, and melody; how often each role changes |
| Pace and density | Position within the live-condition-compatible tempo range; sparse versus busy arrangement |
| Space and texture | Dry versus roomy, width, city hum, and sea/air ambience where supported |

## Example pair: Toronto and Montreal

These profiles intentionally share a Canadian / North American starting context. Their differences below are **creative profile seeds**, not claims that one sound is objectively or culturally representative of either city. Validate and refine them with local musical sources before presenting them as factual city character.

### Toronto — `toronto`

**Repository anchors:** Canada; North American music region; temperate biome; inland (`coastal: false`); density 4,400 people/km²; elevation 87 m. The existing engine also derives a stable motif from the city name and a stable seed from the city ID.

**Suggested sonic direction:** compact, layered, and direct. Favor a clear pulse with short syncopated accents, a concise motif, and tighter production. A restrained city-hum texture can suggest density; do not add sea ambience from geography because this city's coastal flag is false.

**Ways to distinguish it within a shared weather mood:** lean toward a crisp groove, concise phrase shapes, and a relatively dry/narrow mix, while choosing chords, bass, lead, and genre from the weather-compatible options.

### Montreal — `montreal`

**Repository anchors:** Canada; North American music region; temperate biome; coastal/island flag (`coastal: true`); density 4,800 people/km²; elevation 83 m. The existing engine also derives a stable motif from the city name and a stable seed from the city ID.

**Suggested sonic direction:** more rolling and spacious than the Toronto seed. Favor a gently lilted or lightly swung groove, a more winding phrase, and more open room. A subtle sea/river-like texture is available because this city's coastal flag is true; keep it quiet and do not let it replace the live weather mood.

**Ways to distinguish it within a shared weather mood:** lean toward a more elastic groove, longer phrase arcs, and a wider/roomier mix, while choosing chords, bass, lead, and genre from the same weather-compatible options available to Toronto.

### Same-weather check

When asked for the same hour and the same weather in both cities:

- Keep the same broad weather story if the live readings imply one (for example, both may be rainy and subdued).
- Do not copy the whole recipe from one city to the other.
- Preserve the distinct motif, then vary at least two additional dimensions from groove, harmony, ensemble, density, and production.
- Explain the distinction using the retrieved city profile and actual recipe choices; do not claim a sound came from a live sensor unless it did.

## Relationship to the current application

The browser currently builds songs locally. `components/soundscape/cityDna.ts` creates weighted musical tendencies from shared region/country tendencies and city data; `components/soundscape/song.ts` samples a song per city and hour; `components/soundscape/recipe.ts` combines that song with live conditions. The existing DNA already distinguishes cities by stable city ID, name motif, density, coast, biome, and other traits. The weather family still strongly constrains which genres are likely, so cities can sound similar in the same conditions even when their underlying DNA differs.

This Markdown file is **knowledge-base source content only**. The repository currently has no Bedrock Knowledge Base resource or runtime retrieval call under `infra/`; uploading or ingesting this file alone will not change the browser's locally generated audio. To apply these instructions at runtime, a future integration must retrieve the relevant city profile and pass it to the sound-generation step without overriding the live-data rules above.
