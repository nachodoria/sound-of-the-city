# Sound design v4 (implemented)

Two things make a city's song:
- **City DNA** (`cityDna.ts`): a musical identity built from the city's data, never written by hand per city. Fixed per city, cached.
- **The hour** (`song.ts`): every hour a new song is sampled from that DNA (seed = city + hour). Live weather, air quality, traffic and local time reshape the odds and ranges; they never replace the DNA.

Code: `components/soundscape/` (`traditions.ts` + `cityDna.ts` → `moods.ts` + `song.ts` → `recipe.ts` → `bands.ts` + `composer.ts` → `engine.ts`).
Check distinctness with `node scripts/sound/simulate-cities.mjs [--rain]` (24 h × Busan, Osaka, Tokyo, Lagos, Reykjavík).

## 0. City DNA: how any city gets its sound

| Input | Shapes |
|-------|--------|
| music region (from country, else from lat/lon) — `traditions.ts`, 18 regions with Cantometrics-style tendencies | weights for genres, feel (straight / lilt / swing / triple), major and minor modes, harmonic habits (functional, modal, plagal, royal road, descending), chord / bass / lead instruments, ornament |
| country traits (only where a tradition is well documented, e.g. Japan's royal-road progressions, Korea's triple-based jangdan feel) | adds to those weights |
| density (people/km²) | pace (where in the genre's tempo range) and how many notes are played; busier cities lean to city pop / nu-jazz, quieter to folk / chamber |
| coast | rolling harp / nylon parts, a sea texture |
| climate biome, latitude, elevation | room size, brightness, instrument tilt (polar: harp and cello, long echoes; highland: flute) |
| name syllables + language rhythm (nPVI) | the city's hook rhythm: stress-timed languages get long–short contrast, mora/syllable-timed ones stay even; the letters give the contour and its syncopation |
| city seed | a stable reshuffle of every weight (×0.55–1.45), then sharpened so the city's favourites recur — two cities in one country diverge |

The DNA also holds the city's home note (tonic), kept every hour so its songs stay related, and ranges for density, swing depth, sea and hum level, space, brightness, stereo width and grit.

## 1. Weather picks a mood; the hour samples a song from the DNA

Live API data comes first. 35 mood rules in `moods.ts` are checked top to bottom; the first match wins. The mood's family decides which genres and instruments are in play (its weights are cubed, the city's flattened), and the city chooses between them: on a rainy day about 85 % of songs in every city are lo-fi, chamber, folk or ballad. Traffic sets 75 % of the tempo position, the city's pace 25 %. Family leanings (rain leans to lo-fi and jazz ballad, storm to rock, sky to pop / city pop / palm-wine…). Darkness (night, rain, fog) leans toward darker modes and descending or modal harmony; night thins the band; busy roads add notes; rain slows tempo a little and widens the room. Progressions come from a Markov walk over the city's harmonic habits. The melody rhythm is the city motif, varied each hour (statement, sequence, inversion, augmentation, displacement); ornaments add grace notes.

The table below is the pre-v4 fixed band per family; each family now only leans toward these genres:

| Family | Moods | Genre | Chords | Bass | Melody |
|--------|-------|-------|--------|------|--------|
| Rain | Freezing Rain, Monsoon, Downpour, Neon Rain, Rainy Café, Window Drizzle | lo-fi hip-hop | piano | electric bass | electric guitar |
| Air | Smog Choke, Hazy Daze | lo-fi hip-hop | electric guitar | electric bass | piano |
| Night | 3 AM Afterglow, Starlit, Velvet Night | jazz ballad | piano | electric bass | saxophone |
| Storm | Supercell, Thunderhead | storm rock | overdriven electric guitar | electric bass | cello |
| Snow | Blizzard, Snow Globe, First Snow | chamber | harp | cello | piano |
| Cold | Polar Night, Frostbite Sparkle | chamber | harp | cello | flute |
| Fog | Ghost Harbor, Fogbound | fingerpicked folk | nylon guitar | cello | flute |
| Wind | Gale Force, Breezy Afternoon | fingerpicked folk | harp | cello | flute |
| Heat | Heatwave Haze, Muggy Afternoon, Tropical Night | bossa nova | nylon guitar | electric bass | flute |
| Sky | Sunrise Bloom, Golden Hour, Crisp Morning, Blue Sky Drive, Cloud Drift, Soft Overcast | acoustic pop | nylon guitar | electric bass | piano |
| City | Rush Hour Neon, Grey Commute, Midnight Pulse, Sunday Slowdown | nu-jazz | piano | electric bass | saxophone |

The mood's scale decides minor or major; the city's mode pools decide which mode. Two genres were added for the DNA pools: city pop and palm-wine highlife.

## 2. Genres are written, not random

Every genre in `bands.ts` is written the way the style is played, and all parts read the same 16-step grid and the same swing:

| Genre | Tempo range | Feel | Chords | Bass | Drums |
|-------|-------------|------|--------|------|-------|
| jazz ballad | 66–118 | swung 8ths | Charleston comping, 7th chords | walking quarters, chromatic approach into the next chord | ride pattern, cross-stick on 2 and 4 |
| bossa nova | 112–140 | straight | syncopated guitar, 7th chords | root–fifth with the dotted push | kick, cross-stick clave, shaker |
| storm rock | 112–150 | straight | power chords in 8ths (palm-muted in breakdowns) | 8ths locked to the kick | rock beat, fills |
| lo-fi hip-hop | 70–92 | swung 16ths | held 7th chords | on the kick | boom-bap, ghost notes |
| fingerpicked folk | 76–108 | straight | thumb on the root, fingers above | held cello note | soft kick, shaker |
| chamber | 60–84 | straight | harp arpeggios | held cello note | none |
| acoustic pop | 92–124 | straight | strummed (down, down-up, up-down-up) | on the kick | pop beat, shaker |
| nu-jazz | 90–120 | light 16th swing | syncopated piano stabs | syncopated, octave pops | tight 16th hats |

Harmony: chords use smooth voice leading (each chord moves as little as possible from the last).
The melody is a 4-bar hook written once per city (seeded): chord tones on strong beats, steps and small skips between, one contour (arch, falling or wave). The second time (A′) it ends on the home note.

Form: 2 bars of chords → 2 bars adding bass and light percussion → 8-bar sections in a cycle of 4: melody, band alone, breakdown with melody, melody. Each section ends with a drum fill.

## 3. Live data → sound

| Data | Effect |
|------|--------|
| weather code, temperature, humidity, wind, local time | mood → band and genre (section 1) |
| traffic congestion (TomTom) | tempo inside the genre's range: empty roads at the bottom, ~60 % congestion at the top; busy roads add extra 16th hi-hats, empty roads drop ghost notes |
| heavy + jammed road share | stop-and-go: some bars the whole band stops dead on beat 4 |
| no traffic coverage | local time of day stands in for traffic |
| cloud cover, sun height, fog | brightness (low-pass filter on chords and melody) |
| rain mm/h | rain texture (filtered noise) and more echo on the melody |
| wind | wind texture (filtered noise sweep) |
| AQI | mild saturation and duller tone (grit), on top of the city's base grit |
| local hour | a new song from the DNA every hour (same city, so related: same tonic, motif, palette) |

## 4. Sound and timing

- Instruments are recorded samples in `public/samples/` (credits in `public/samples/CREDITS.md`): piano, electric bass, nylon and electric guitar, cello, harp, flute, saxophone. About one sample every minor third, so no note is pitch-shifted more than a few semitones; each file is trimmed to start on the attack.
- Bowed and blown notes swell slowly (cello ~0.3 s, flute ~0.2 s). The engine writes each bar one bar ahead and starts those instruments early by their measured delay, so they land on the beat.
- Mix: echo only on the melody, bass dry and centred, shared room reverb, compressor and limiter on the master.
- Drums are synthesized for now (kick, snare, cross-stick, hats, shaker).
- Same city, new hour or new conditions: evolve. The new song starts on the next bar line and fades in over a bar while the old one fades over a bar and a half.
- Another city: a quick 0.35 s cut, so two cities never overlap.
- City textures: sea (slow pink-noise swells) on the coast, low city hum scaled by density and traffic; chords panned left and melody right by the DNA's width; reverb decay from the DNA's space.

## 4b. Today's Tone (once a day, Bedrock)

Once a day a Bedrock agent (`infra/lambda/daily-tone/`) sets "Today's Tone" for the two cities whose weather changed the most in 24 hours, written to `tone.json` next to `world.json`. For those two cities it is layered last: live data, then City DNA, then the Tone's gentle nudges (genre, feel, harmony and lead weights ×0.5–2, energy ±0.2, density ×0.8–1.2, space ±0.15), all clamped again in `components/soundscape/tone.ts`. Its title is part of the engine signature, so when the Tone arrives it evolves the song rather than cutting it. Every other city, and any city when the file is missing or older than 36 hours, plays exactly as before.

## 5. Panel shows

- Mood name, genre, BPM and Camelot key
- Band badge and live weather
- Meters: Traffic, Energy, Brightness, Grit, Wetness
- "Today's Tone": a title, one line of notes and up to three facts, for the day's two cities
- "Why it sounds like this": one line per data source, the instruments playing, the city's DNA traits and this hour's feel / harmony / motif variant
