# Sound design v3 (implemented)

Only live data shapes the music: weather and air quality (Open-Meteo), road traffic (TomTom) and the city's local time.
The city itself contributes only its musical key and its own melody hook, so it stays recognisable.
Code: `components/soundscape/` (`moods.ts` → `recipe.ts` → `bands.ts` + `composer.ts` → `engine.ts`).

## 1. Weather picks a mood, the mood's family picks a band

35 mood rules in `moods.ts` are checked top to bottom; the first match wins. Each mood belongs to a family, and each family has one band: three recorded instruments plus drums, playing one genre.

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

The mood's scale decides minor or major; the genre then plays the mode that suits it (e.g. jazz: dorian or major, rock: aeolian or mixolydian).
Each city keeps a fixed key from the Camelot wheel.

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
| AQI | mild saturation and duller tone (grit) |

## 4. Sound and timing

- Instruments are recorded samples in `public/samples/` (credits in `public/samples/CREDITS.md`): piano, electric bass, nylon and electric guitar, cello, harp, flute, saxophone. About one sample every minor third, so no note is pitch-shifted more than a few semitones; each file is trimmed to start on the attack.
- Bowed and blown notes swell slowly (cello ~0.3 s, flute ~0.2 s). The engine writes each bar one bar ahead and starts those instruments early by their measured delay, so they land on the beat.
- Mix: echo only on the melody, bass dry and centred, shared room reverb, compressor and limiter on the master.
- Drums are synthesized for now (kick, snare, cross-stick, hats, shaker).
- City changes cut over quickly: the old song fades out in 0.35 s while the new one starts at once on its own first beat, so two songs never overlap for more than a moment.

## 5. Panel shows

- Mood name, genre, BPM and Camelot key
- Band badge and live weather
- Meters: Traffic, Energy, Brightness, Grit, Wetness
- "Why it sounds like this": one line per data source, and the instruments playing
