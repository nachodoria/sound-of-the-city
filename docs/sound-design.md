# Sound design v2 (proposal, waiting for Nacho's review)

Every city gets: Mood (from conditions and local time) × Biome (from where it is) × Density (how crowded it is) × Energy (fine-tunes inside the mood).
35 moods × 10 biomes × 5 density tiers, plus a coastal modifier, gives more than 1,700 distinct soundscapes. Built on Tone.js.

## 1. Moods (35)

The first mood whose rule matches wins, so read from the top. Moods 34 and 35 are the exception: each says where it slots in.

| # | Mood | When | BPM | Style | Scale |
|---|------|------|-----|-------|-------|
| 1 | Supercell | thunderstorm with hail, or gusts ≥ 80 km/h | 174 | neurofunk drum & bass | phrygian dominant |
| 2 | Thunderhead | thunderstorm | 140 | half-time dubstep | phrygian |
| 3 | Smog Choke | AQI ≥ 150 | 94 | dark dub, bitcrushed | phrygian |
| 4 | Blizzard | heavy snow + wind ≥ 30 | 132 | industrial techno | aeolian |
| 5 | Snow Globe | snow at night | 68 | lullaby ambient | lydian |
| 6 | First Snow | snow | 76 | music-box ambient | major pentatonic |
| 7 | Freezing Rain | freezing drizzle or freezing rain | 96 | glitch | phrygian |
| 8 | Monsoon | heavy rain in a tropical biome | 110 | tribal percussion | minor pentatonic |
| 9 | Downpour | heavy rain (≥ 4 mm/h) | 140 | half-time bass | phrygian |
| 10 | Neon Rain | rain at night | 124 | UK garage, 2-step | aeolian |
| 11 | Rainy Café | rain during the day | 90 | jazzy lo-fi | dorian |
| 12 | Window Drizzle | drizzle | 85 | lo-fi hip hop | dorian |
| 13 | Ghost Harbor | fog, coastal or at night | 66 | dark ambient | phrygian |
| 14 | Fogbound | fog | 72 | ambient dub | dorian |
| 15 | Hazy Daze | AQI 100–149 | 98 | lo-fi, tape wobble | aeolian |
| 16 | Gale Force | wind ≥ 50 km/h | 128 | breakbeat | dorian |
| 17 | Polar Night | dark and ≤ −15 °C | 60 | drone | aeolian |
| 18 | Heatwave Haze | ≥ 35 °C, day | 96 | slow afro house, shimmer | phrygian dominant |
| 19 | Muggy Afternoon | ≥ 28 °C and humidity ≥ 80 %, day | 100 | amapiano log drums | dorian |
| 20 | Tropical Night | ≥ 25 °C, night | 108 | dancehall, dembow | mixolydian |
| 21 | Frostbite Sparkle | clear and ≤ −10 °C | 110 | glitchy IDM bells | major pentatonic |
| 22 | Rush Hour Neon | dry, weekday 7–9 or 17–19 local | 126 | tech house | dorian |
| 23 | Grey Commute | overcast during rush hour | 122 | minimal techno | aeolian |
| 24 | Sunrise Bloom | dawn (first 2 h after sunrise) | 92 | organic house | lydian |
| 25 | Golden Hour | last hour before sunset | 104 | balearic | mixolydian |
| 26 | Crisp Morning | clear, 0–10 °C, morning | 116 | melodic house | major |
| 27 | Breezy Afternoon | wind 25–49 km/h, day | 115 | tropical house | mixolydian |
| 28 | Blue Sky Drive | clear, day | 118 | nu-disco | major |
| 29 | Cloud Drift | partly cloudy, day | 112 | deep house | mixolydian |
| 30 | Soft Overcast | overcast, day | 100 | lo-fi house | dorian |
| 31 | 3 AM Afterglow | 1–5 a.m. local | 70 | ambient | minor pentatonic |
| 32 | Starlit | clear night | 84 | downtempo | lydian |
| 33 | Velvet Night | cloudy night | 88 | trip-hop | aeolian |
| 34 | Midnight Pulse | dry, Friday or Saturday 22–01 local (checked just before #22) | 128 | peak-time techno | aeolian |
| 35 | Sunday Slowdown | dry, Sunday 8–12 local (checked just before #22) | 88 | soul, chill | major |

Energy (0–1) moves the tempo up to ±4 BPM inside the mood. It also decides which layers play: kick above 0.4, hats above 0.5, lead above 0.6.
It mixes local time, weather intensity, wind and the weekday.

## 2. Biomes (10) + coastal

| Biome | Example cities | Signature instruments | Percussion | Texture | Space |
|-------|----------------|----------------------|------------|---------|-------|
| Rainforest | Manaus, Kinshasa, Singapore | marimba, kalimba | log drums, shakers, 6/8 polyrhythm | insects, birds | humid chorus, medium reverb |
| Savanna | Nairobi, Lagos, Brasília | kalimba, warm bass | djembe-style toms | dry grass wind | open, short reverb |
| Desert | Riyadh, Cairo, Phoenix | plucked lute (oud-like), reed lead | frame drum, finger snaps | sand hiss, heat shimmer | huge dry space, long delay |
| Mediterranean | Rome, Lisbon, Athens | nylon guitar pluck, accordion-like pad | cajón-style | cicadas | warm, short slapback |
| Temperate forest | Paris, Toronto, Seattle | felt piano, strings pad | soft brushed kit | birds, rustling | natural room |
| Grassland / steppe | Ulaanbaatar, Almaty, Calgary | drone + throat-like FM | horse-gallop toms | wide wind | very wide stereo |
| Boreal / taiga | Oslo, St Petersburg, Anchorage | glass bells, choir pad | sparse clicks | creaking ice | cold, long reverb |
| Tundra / polar | Nuuk, Reykjavík | glacial pad | almost none | frozen crackle (light bitcrush) | infinite reverb |
| Highland (≥ 2,000 m) | La Paz, Cusco, Quito, Bogotá | pan-flute FM lead, open fifths | high toms | thin cold air | echoing valleys (ping-pong) |
| Tropical island | Honolulu, Havana, Kingston | steel-drum FM, ukulele pluck | bongos, rim | surf | bright, dub delay |

**Coastal modifier** (any biome by the sea): wave swells, dub delay throws and a slightly brighter mix.

Classification: a one-time script reads the planet's own albedo map (the palette colour around each city), latitude, elevation and nearby ocean pixels.
It writes `biome` and `coastal` into cities.json. Odd results get a hand-fixed override table.

## 2b. Population density (people per km²)

Density is how crowded the city sounds. It applies on top of mood and biome.

| Tier | People / km² | Example cities | What changes |
|------|--------------|----------------|--------------|
| Open | < 1,500 | Anchorage, Calgary, Brasília | 3–4 voices, 8th-note hats, lots of space and swing, no city hum, −4 BPM |
| Suburban | 1,500–4,000 | Phoenix, Atlanta, Perth | 5 voices, light traffic hum |
| Urban | 4,000–8,000 | Paris (metro), Toronto, Madrid | 6 voices, 16th-note hats, steady city hum |
| Dense | 8,000–15,000 | New York, Seoul, Mexico City | 7 voices, busy percussion, crowd murmur, horn-like stabs, +3 BPM |
| Hyperdense | 15,000+ | Dhaka, Manila, Mumbai | every layer on, 32nd-note hat rolls, thick crowd + traffic texture, tighter (less swing), +6 BPM |

Density also scales the "grit" from air quality slightly, and the stereo field gets more crowded as density rises.

Source: one value per city, sampled once from the GHSL population grid (EU JRC, CC BY 4.0) at the city's location and averaged over its urban core.
It is stored in cities.json as `densityPerKm2`. GHSL is used for every city so all 164 values share one definition: "city proper" figures on Wikipedia mix very different boundaries. Credit GHSL in the README.

## 3. Weather → effects (Tone.js)

| Data | Effect |
|------|--------|
| cloud cover + daylight | low-pass filter cutoff (brightness) |
| wind speed | AutoFilter sweep rate and depth |
| gusts | Tremolo depth |
| rain mm/h | rain layer (NoiseSynth + filter) + FeedbackDelay |
| snow cm | bell sparkle, softer attack, longer reverb |
| humidity | Chorus and Phaser depth |
| temperature ≥ 30 °C | Vibrato (heat shimmer); ≤ 0 °C: register goes up an octave, sound turns glassy |
| AQI | BitCrusher bits + Distortion + dulled highs; clean air = crystal clear |
| clear sky | StereoWidener |
| energy | sidechain-style pumping on the pad |
| always | Compressor + Limiter on the master (ear safety) |

## 4. DJ behaviour

- Each city has a fixed key on the Camelot wheel (e.g. 8A = A minor).
- When you switch cities, it crossfades over 8 bars and the tempo glides to the new BPM.
- Arrangement in 8-bar phrases: intro → groove → breakdown → drop, every ~32 bars.

## 5. Layers (Tone.js instruments)

| Layer | Instrument |
|-------|------------|
| Kick | MembraneSynth |
| Hats | MetalSynth |
| Snare / clap | NoiseSynth |
| Bass | MonoSynth |
| Pad | PolySynth(AMSynth) |
| Lead / melody | FMSynth or PluckSynth (per biome) |
| Biome percussion | MembraneSynth (tuned) |
| Weather texture | Noise + AutoFilter |

## 6. Panel shows

- Mood name (big)
- Genre, BPM and Camelot key
- Biome badge
- Four meters: Energy, Brightness, Grit, Wetness
- "Why it sounds like this": e.g. "AQI 216 → heavy grit", "Rain 2 mm → Neon Rain"

## 7. Data needed

world.json gains, from the same Open-Meteo calls:

- `sunrise` / `sunset`

Local time comes from each city's `tz`, which cities.json already has.

cities.json gains (one-time):

- `biome`
- `coastal`
- `elevation`
- `densityPerKm2`
