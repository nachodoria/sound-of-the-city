/**
 * Musical tendencies of the world's broad music regions, as weights (never fixed choices).
 *
 * A city's DNA (cityDna.ts) starts from its region, adds its country's known tendencies, then reshapes both
 * with the city's own data (density, coast, climate, latitude, name). Nothing here names a city.
 *
 * Grounding (see docs/sound-design.md for sources):
 * - Regions follow the idea behind Lomax's Cantometrics song-style regions: style clusters roughly by geography.
 * - Country entries are documented tendencies of local popular and traditional music (for example the "royal
 *   road" IV–V–iii–vi progression of Japanese pop, triple-based Korean jangdan cycles, the Andalusian descending
 *   cadence, maqam hijaz in the eastern Mediterranean, kora and palm-wine guitar in West Africa).
 * - Language rhythm (nPVI): music from stress-timed languages has more contrast between long and short notes than
 *   music from syllable- or mora-timed languages (Patel & Daniele 2003). Used for the city motif's rhythm.
 * Instruments are the recorded samples we have; they stand in for a family (plucked, bowed, blown), not a culture.
 */
import type { GenreId, Instrument } from "./bands";
import type { Scale } from "./theory";

export type Weights<K extends string> = Partial<Record<K, number>>;

/** How the beat is subdivided: even, lightly swung 16ths, swung 8ths, or 8ths in threes (a 12/8 lilt). */
export type Feel = "straight" | "lilt" | "swing" | "triple";

/** Harmonic habits, each a set of chord-to-chord moves (song.ts turns them into a Markov chain). */
export type HarmonyStyle = "functional" | "modal" | "plagal" | "royalRoad" | "descending";

export type ChordInstrument = Extract<Instrument, "piano" | "guitarNylon" | "guitarElectric" | "harp">;
export type BassInstrument = Extract<Instrument, "bassElectric" | "cello">;
export type LeadInstrument = Extract<Instrument, "piano" | "flute" | "saxophone" | "cello" | "guitarElectric" | "harp">;

export type Tradition = {
  genres: Weights<GenreId>;
  feel: Weights<Feel>;
  major: Weights<Scale>;
  minor: Weights<Scale>;
  harmony: Weights<HarmonyStyle>;
  chords: Weights<ChordInstrument>;
  bass: Weights<BassInstrument>;
  lead: Weights<LeadInstrument>;
  /** Chance of a grace note or bend into a long melody note */
  ornament?: number;
};

export type RegionId =
  | "northAmerica" | "caribbean" | "latinAmerica" | "brazil" | "southernCone"
  | "britishIsles" | "westernEurope" | "southernEurope" | "nordic" | "easternEurope"
  | "eastMed" | "centralAsia" | "westAfrica" | "eastSouthAfrica"
  | "southAsia" | "southeastAsia" | "eastAsia" | "oceania";

export const REGIONS: Record<RegionId, Tradition> = {
  northAmerica: {
    genres: { pop: 3, rock: 2, jazzBallad: 2, nuJazz: 2, lofi: 2, folk: 1.5, chamber: 1, cityPop: 0.6, bossa: 0.3 },
    feel: { straight: 3, swing: 1.5, lilt: 1.5, triple: 0.4 },
    major: { major: 3, mixolydian: 2, majorPentatonic: 1, lydian: 0.5 },
    minor: { aeolian: 2, dorian: 2, minorPentatonic: 1.5 },
    harmony: { functional: 2, modal: 2, plagal: 1.5, descending: 1, royalRoad: 0.3 },
    chords: { piano: 2, guitarElectric: 2, guitarNylon: 1, harp: 0.3 },
    bass: { bassElectric: 3, cello: 0.4 },
    lead: { saxophone: 1.5, guitarElectric: 1.5, piano: 1.5, flute: 0.6, cello: 0.4 },
    ornament: 0.2,
  },
  caribbean: {
    genres: { bossa: 2, palmwine: 1.5, pop: 1.5, nuJazz: 1, lofi: 1, folk: 0.5 },
    feel: { lilt: 2.5, straight: 1.5, swing: 0.4 },
    major: { major: 2, mixolydian: 2.5, majorPentatonic: 0.8 },
    minor: { dorian: 2, aeolian: 1.5, minorPentatonic: 0.8 },
    harmony: { plagal: 2.5, modal: 2, functional: 1.5 },
    chords: { guitarNylon: 2, piano: 2, guitarElectric: 1.5 },
    bass: { bassElectric: 3 },
    lead: { saxophone: 1.5, flute: 1.5, piano: 1, guitarElectric: 1 },
    ornament: 0.2,
  },
  latinAmerica: {
    genres: { folk: 2.5, bossa: 1.2, pop: 1.5, palmwine: 0.6, chamber: 0.8, jazzBallad: 0.5 },
    feel: { triple: 2, straight: 1.5, lilt: 1.2 },
    major: { major: 2.5, mixolydian: 1, majorPentatonic: 0.6 },
    minor: { aeolian: 2, harmonicMinor: 1.5, dorian: 1, minorPentatonic: 0.6 },
    harmony: { functional: 2.5, plagal: 1.5, descending: 1 },
    chords: { guitarNylon: 3, harp: 1.5, piano: 0.6 },
    bass: { bassElectric: 2, cello: 1 },
    lead: { flute: 2, guitarElectric: 0.6, piano: 0.8, harp: 1, saxophone: 0.4 },
    ornament: 0.3,
  },
  brazil: {
    genres: { bossa: 3.5, nuJazz: 1, pop: 1, folk: 0.6, palmwine: 0.6 },
    feel: { lilt: 3, straight: 1 },
    major: { major: 2.5, lydian: 1, mixolydian: 1 },
    minor: { dorian: 2.5, aeolian: 1.2, harmonicMinor: 0.4 },
    harmony: { functional: 3, descending: 1, modal: 0.6 },
    chords: { guitarNylon: 3.5, piano: 1.5 },
    bass: { bassElectric: 2.5, cello: 0.4 },
    lead: { flute: 2, saxophone: 1.5, piano: 1 },
    ornament: 0.2,
  },
  southernCone: {
    genres: { chamber: 2, folk: 2, jazzBallad: 1, bossa: 0.8, rock: 0.8, pop: 0.8 },
    feel: { straight: 2, triple: 1.5, lilt: 0.8 },
    major: { major: 2, mixolydian: 0.8 },
    minor: { aeolian: 2.5, harmonicMinor: 2, dorian: 0.8 },
    harmony: { descending: 2.5, functional: 2.5, modal: 0.5 },
    chords: { piano: 2, guitarNylon: 2.5, harp: 0.6 },
    bass: { cello: 1.5, bassElectric: 1.5 },
    lead: { cello: 1.5, piano: 1, flute: 1, saxophone: 0.5 },
    ornament: 0.3,
  },
  britishIsles: {
    genres: { folk: 2.5, rock: 2, pop: 1.5, chamber: 1, lofi: 1, nuJazz: 0.6 },
    feel: { straight: 2, triple: 1.5, swing: 0.5 },
    major: { mixolydian: 2, major: 1.5, majorPentatonic: 0.6 },
    minor: { dorian: 2.5, aeolian: 1.5 },
    harmony: { modal: 2.5, plagal: 1.5, functional: 1 },
    chords: { guitarNylon: 1.5, guitarElectric: 1.5, piano: 1, harp: 1 },
    bass: { bassElectric: 2, cello: 1 },
    lead: { flute: 1.5, guitarElectric: 1, piano: 1, cello: 0.8 },
    ornament: 0.35,
  },
  westernEurope: {
    genres: { chamber: 2, nuJazz: 1.5, lofi: 1.5, jazzBallad: 1, pop: 1, folk: 0.8 },
    feel: { straight: 3, triple: 0.8, swing: 0.7 },
    major: { major: 2, lydian: 1, mixolydian: 0.6 },
    minor: { aeolian: 2, dorian: 1.2, harmonicMinor: 0.6 },
    harmony: { functional: 2.5, descending: 1, modal: 0.8 },
    chords: { piano: 3, harp: 0.8, guitarNylon: 0.8 },
    bass: { cello: 1.5, bassElectric: 1.5 },
    lead: { piano: 1.2, cello: 1.2, flute: 1, saxophone: 0.7 },
    ornament: 0.15,
  },
  southernEurope: {
    genres: { folk: 1.5, chamber: 1.5, pop: 1.5, bossa: 0.8, jazzBallad: 0.7 },
    feel: { straight: 2, triple: 1.5, lilt: 0.6 },
    major: { major: 2.5, mixolydian: 0.6 },
    minor: { aeolian: 2, phrygian: 1, harmonicMinor: 1 },
    harmony: { descending: 2, functional: 2 },
    chords: { guitarNylon: 3, piano: 1.5, harp: 0.4 },
    bass: { bassElectric: 1.5, cello: 1 },
    lead: { piano: 1, cello: 1, flute: 0.8, guitarElectric: 0.5 },
    ornament: 0.35,
  },
  nordic: {
    genres: { chamber: 2.5, folk: 2, lofi: 1, pop: 1, nuJazz: 0.5 },
    feel: { straight: 2, triple: 1.5 },
    major: { lydian: 1.5, major: 1.2, mixolydian: 0.6 },
    minor: { aeolian: 2, dorian: 2 },
    harmony: { modal: 2, plagal: 1, functional: 1 },
    chords: { harp: 1.5, piano: 2, guitarNylon: 0.8 },
    bass: { cello: 2, bassElectric: 1 },
    lead: { flute: 1.5, piano: 1.2, cello: 1 },
    ornament: 0.2,
  },
  easternEurope: {
    genres: { chamber: 2, folk: 2, jazzBallad: 0.8, rock: 1, pop: 0.8 },
    feel: { straight: 2, triple: 1.5, lilt: 0.5 },
    major: { major: 1.5, mixolydian: 0.6 },
    minor: { aeolian: 2.5, harmonicMinor: 1.5, dorian: 1, phrygianDominant: 0.4 },
    harmony: { functional: 2, descending: 1.5, modal: 0.6 },
    chords: { piano: 2, guitarNylon: 1, harp: 0.5 },
    bass: { cello: 2, bassElectric: 1 },
    lead: { cello: 1.5, piano: 1, flute: 1, saxophone: 0.4 },
    ornament: 0.35,
  },
  eastMed: {
    genres: { folk: 2, chamber: 1, lofi: 1, nuJazz: 0.8, pop: 1, bossa: 0.4 },
    feel: { lilt: 1.8, straight: 1.5, triple: 1 },
    major: { mixolydian: 1, major: 0.8 },
    minor: { phrygianDominant: 2.5, phrygian: 1.5, harmonicMinor: 1.5, aeolian: 1, dorian: 1 },
    harmony: { modal: 3, descending: 1 },
    chords: { guitarNylon: 2, harp: 1, piano: 0.5 },
    bass: { cello: 1.5, bassElectric: 1.5 },
    lead: { flute: 2.5, cello: 1.5, harp: 0.6, piano: 0.4 },
    ornament: 0.6,
  },
  centralAsia: {
    genres: { folk: 2.5, chamber: 1.5, lofi: 0.6 },
    feel: { triple: 1.5, straight: 1.5, lilt: 0.6 },
    major: { mixolydian: 1.5, major: 1 },
    minor: { dorian: 2, aeolian: 1.5, phrygianDominant: 0.5 },
    harmony: { modal: 3, plagal: 1 },
    chords: { guitarNylon: 1.8, harp: 1 },
    bass: { cello: 2, bassElectric: 0.6 },
    lead: { cello: 1.5, flute: 1.5, harp: 0.5 },
    ornament: 0.45,
  },
  westAfrica: {
    genres: { palmwine: 3, nuJazz: 1, pop: 1, folk: 1, bossa: 0.6 },
    feel: { lilt: 2, straight: 1.5, triple: 1 },
    major: { major: 2, mixolydian: 2, majorPentatonic: 1 },
    minor: { dorian: 1.5, minorPentatonic: 1 },
    harmony: { modal: 2.5, plagal: 2 },
    chords: { guitarElectric: 2, harp: 2, guitarNylon: 1.5, piano: 0.4 },
    bass: { bassElectric: 3 },
    lead: { saxophone: 1, guitarElectric: 1.2, harp: 1, flute: 0.7 },
    ornament: 0.3,
  },
  eastSouthAfrica: {
    genres: { palmwine: 2.5, nuJazz: 1, pop: 1, folk: 1, jazzBallad: 0.8 },
    feel: { straight: 2, lilt: 2, triple: 0.8 },
    major: { major: 2.5, mixolydian: 2 },
    minor: { dorian: 1.2, aeolian: 0.8 },
    harmony: { plagal: 3, modal: 1, functional: 0.8 },
    chords: { guitarElectric: 2.5, piano: 1, guitarNylon: 1, harp: 0.4 },
    bass: { bassElectric: 3 },
    lead: { saxophone: 1.5, guitarElectric: 1.2, piano: 0.8, flute: 0.5 },
    ornament: 0.2,
  },
  southAsia: {
    genres: { folk: 1.5, lofi: 1.5, pop: 1, chamber: 0.8, nuJazz: 0.5 },
    feel: { lilt: 1.5, straight: 1.5, triple: 1 },
    major: { mixolydian: 1.5, lydian: 1.5, major: 1.5 },
    minor: { dorian: 1.5, phrygianDominant: 1, aeolian: 1 },
    harmony: { modal: 3.5, plagal: 0.6 },
    chords: { harp: 1.2, guitarNylon: 1.2, piano: 0.6 },
    bass: { cello: 1, bassElectric: 1.5 },
    lead: { flute: 2.5, cello: 1, harp: 0.5, piano: 0.4 },
    ornament: 0.7,
  },
  southeastAsia: {
    genres: { pop: 1.5, lofi: 1.5, folk: 1.2, cityPop: 1, chamber: 0.8, bossa: 0.5, palmwine: 0.4 },
    feel: { straight: 2, lilt: 1.2 },
    major: { major: 2, majorPentatonic: 0.8, lydian: 0.5 },
    minor: { aeolian: 1.5, dorian: 1 },
    harmony: { functional: 1.5, modal: 1.5, royalRoad: 0.8 },
    chords: { piano: 2, guitarNylon: 1.5, harp: 1, guitarElectric: 0.8 },
    bass: { bassElectric: 2.5, cello: 0.5 },
    lead: { flute: 1, piano: 1, guitarElectric: 0.8, saxophone: 0.5 },
    ornament: 0.3,
  },
  eastAsia: {
    genres: { pop: 1.5, lofi: 1.5, chamber: 1.2, jazzBallad: 1, cityPop: 1, nuJazz: 1, folk: 0.8 },
    feel: { straight: 2, lilt: 1, swing: 0.6, triple: 0.5 },
    major: { major: 2, lydian: 0.5, majorPentatonic: 0.5 },
    minor: { aeolian: 2, dorian: 1, minorPentatonic: 0.4 },
    harmony: { functional: 2, royalRoad: 1, descending: 1 },
    chords: { piano: 3, guitarNylon: 1, guitarElectric: 1, harp: 0.6 },
    bass: { bassElectric: 2.5, cello: 1 },
    lead: { piano: 1.2, flute: 1, cello: 1, saxophone: 0.7, guitarElectric: 0.7 },
    ornament: 0.25,
  },
  oceania: {
    genres: { rock: 1.5, pop: 1.5, folk: 1.5, lofi: 1, nuJazz: 0.8, chamber: 0.5 },
    feel: { straight: 3, lilt: 0.8 },
    major: { major: 2, mixolydian: 1.5 },
    minor: { dorian: 1.5, aeolian: 1.2 },
    harmony: { plagal: 1.5, modal: 1.5, functional: 1.2 },
    chords: { guitarElectric: 2, guitarNylon: 1.5, piano: 1.5 },
    bass: { bassElectric: 3 },
    lead: { guitarElectric: 1.2, piano: 1, flute: 0.8, saxophone: 0.5 },
    ornament: 0.15,
  },
};

/** Country tendencies, added on top of the region (only where a country's music clearly leans somewhere). */
export const COUNTRY_TRAITS: Record<string, Partial<Tradition>> = {
  Japan: { genres: { cityPop: 2.5, nuJazz: 1, jazzBallad: 0.5 }, harmony: { royalRoad: 2.5, functional: 1 }, feel: { lilt: 1 }, major: { lydian: 0.6, major: 0.5 }, lead: { saxophone: 0.6, guitarElectric: 0.6 } },
  "South Korea": { feel: { triple: 2.5 }, genres: { jazzBallad: 1, folk: 1, chamber: 0.5 }, harmony: { descending: 1.5, functional: 0.8 }, minor: { aeolian: 1, dorian: 1 }, lead: { cello: 1, flute: 1 }, ornament: 0.25 },
  China: { major: { majorPentatonic: 1 }, chords: { harp: 1 }, lead: { flute: 1, cello: 0.6 }, genres: { chamber: 0.5, pop: 0.5 }, ornament: 0.2 },
  Taiwan: { genres: { pop: 1, folk: 0.5, lofi: 0.5 }, chords: { guitarNylon: 0.8 } },
  Ireland: { genres: { folk: 2 }, feel: { triple: 1.5 }, lead: { flute: 1 }, chords: { harp: 1 } },
  Spain: { minor: { phrygianDominant: 1.5, phrygian: 1 }, harmony: { descending: 2 }, chords: { guitarNylon: 1.5 } },
  Portugal: { minor: { aeolian: 1 }, chords: { guitarNylon: 1 }, genres: { folk: 0.8 } },
  Argentina: { genres: { chamber: 1, jazzBallad: 0.5 }, harmony: { descending: 1 } },
  Cuba: { genres: { bossa: 1, nuJazz: 1 }, chords: { piano: 1.5 } },
  Jamaica: { feel: { lilt: 1 }, genres: { lofi: 1 }, harmony: { plagal: 1 } },
  "United States": { feel: { swing: 0.5 }, genres: { jazzBallad: 0.5 } },
  Nigeria: { genres: { nuJazz: 1 }, lead: { saxophone: 1 } },
  "South Africa": { genres: { jazzBallad: 1, nuJazz: 0.5 }, chords: { piano: 1 } },
  Ethiopia: { minor: { minorPentatonic: 2 }, genres: { jazzBallad: 1.5 }, lead: { saxophone: 2 } },
  India: { ornament: 0.15 },
  Brazil: { feel: { lilt: 0.5 } },
  Iceland: { genres: { chamber: 1 }, major: { lydian: 0.8 } },
  France: { genres: { jazzBallad: 0.6 }, feel: { swing: 0.5 } },
  Germany: { genres: { nuJazz: 0.6 } },
  Austria: { feel: { triple: 0.8 }, genres: { chamber: 0.8 } },
  Greece: { minor: { phrygianDominant: 0.6 } },
};

const R = (region: RegionId, ...countries: string[]) => countries.map((c) => [c, region] as const);

/** Country → music region. Unknown countries fall back on longitude and latitude (cityDna.ts). */
export const COUNTRY_REGION: Record<string, RegionId> = Object.fromEntries([
  ...R("northAmerica", "United States", "Canada"),
  ...R("caribbean", "Cuba", "Jamaica", "Puerto Rico", "Dominican Republic", "Haiti", "Trinidad and Tobago", "Bahamas"),
  ...R("latinAmerica", "Mexico", "Guatemala", "Costa Rica", "Panama", "Colombia", "Venezuela", "Ecuador", "Peru", "Bolivia", "Honduras", "El Salvador", "Nicaragua"),
  ...R("brazil", "Brazil"),
  ...R("southernCone", "Argentina", "Uruguay", "Chile", "Paraguay"),
  ...R("britishIsles", "United Kingdom", "Ireland"),
  ...R("westernEurope", "France", "Germany", "Netherlands", "Belgium", "Switzerland", "Austria", "Luxembourg"),
  ...R("southernEurope", "Spain", "Portugal", "Italy", "Malta"),
  ...R("nordic", "Denmark", "Sweden", "Norway", "Finland", "Iceland", "Estonia"),
  ...R("easternEurope", "Czechia", "Poland", "Hungary", "Serbia", "Romania", "Bulgaria", "Ukraine", "Russia", "Slovakia", "Croatia", "Belarus", "Latvia", "Lithuania"),
  ...R("eastMed", "Greece", "Türkiye", "Israel", "Lebanon", "Jordan", "Iraq", "Iran", "Saudi Arabia", "United Arab Emirates", "Qatar", "Egypt", "Morocco", "Algeria", "Tunisia", "Syria", "Kuwait", "Oman"),
  ...R("centralAsia", "Georgia", "Kazakhstan", "Uzbekistan", "Mongolia", "Armenia", "Azerbaijan", "Kyrgyzstan"),
  ...R("westAfrica", "Senegal", "Mali", "Ghana", "Côte d'Ivoire", "Nigeria", "Guinea", "Burkina Faso", "Cameroon"),
  ...R("eastSouthAfrica", "DR Congo", "Angola", "Ethiopia", "Kenya", "Uganda", "Tanzania", "South Africa", "Madagascar", "Zimbabwe", "Mozambique", "Zambia", "Rwanda"),
  ...R("southAsia", "India", "Pakistan", "Bangladesh", "Nepal", "Sri Lanka"),
  ...R("southeastAsia", "Thailand", "Vietnam", "Malaysia", "Singapore", "Indonesia", "Philippines", "Cambodia", "Myanmar"),
  ...R("eastAsia", "China", "Taiwan", "South Korea", "Japan", "Hong Kong"),
  ...R("oceania", "Australia", "New Zealand"),
]);

/**
 * Durational contrast of the main language (roughly its nPVI, scaled 0–1): stress-timed languages high,
 * syllable- and mora-timed low. Drives how uneven the city motif's rhythm is. Unknown countries get 0.45.
 */
export const LANGUAGE_CONTRAST: Record<string, number> = {
  "United States": 0.75, Canada: 0.7, "United Kingdom": 0.78, Ireland: 0.72, Australia: 0.75, "New Zealand": 0.74,
  Germany: 0.7, Netherlands: 0.7, Belgium: 0.55, Switzerland: 0.62, Austria: 0.68, Denmark: 0.66, Sweden: 0.64, Norway: 0.64,
  Finland: 0.4, Iceland: 0.6, Russia: 0.6, Ukraine: 0.55, Poland: 0.45, Czechia: 0.5, Hungary: 0.5, Serbia: 0.45, Romania: 0.4,
  Bulgaria: 0.5, Greece: 0.4, France: 0.3, Spain: 0.32, Italy: 0.38, Portugal: 0.6, Brazil: 0.45, Mexico: 0.33, Argentina: 0.35,
  Türkiye: 0.42, Israel: 0.5, Lebanon: 0.58, Jordan: 0.6, Iraq: 0.6, Iran: 0.48, "Saudi Arabia": 0.62, "United Arab Emirates": 0.6,
  Qatar: 0.6, Egypt: 0.6, Morocco: 0.62, Algeria: 0.6, Tunisia: 0.6, Japan: 0.22, "South Korea": 0.36, China: 0.3, Taiwan: 0.3,
  India: 0.45, Pakistan: 0.45, Bangladesh: 0.4, Nepal: 0.42, "Sri Lanka": 0.4, Thailand: 0.35, Vietnam: 0.28, Malaysia: 0.35,
  Singapore: 0.45, Indonesia: 0.35, Philippines: 0.4, Nigeria: 0.3, Ghana: 0.32, Senegal: 0.35, Mali: 0.35, "Côte d'Ivoire": 0.3,
  Kenya: 0.35, Tanzania: 0.35, Uganda: 0.35, Ethiopia: 0.45, "South Africa": 0.55, Georgia: 0.5, Kazakhstan: 0.45, Uzbekistan: 0.45,
  Mongolia: 0.5, Jamaica: 0.62, Cuba: 0.33, "Puerto Rico": 0.35, "Dominican Republic": 0.33, Haiti: 0.3,
};
