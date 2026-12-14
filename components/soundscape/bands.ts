/**
 * Real recorded instruments (public/samples, credits in public/samples/CREDITS.md), the genres they play and
 * the band each weather family gets. Every genre is written the way that style is actually played: its own
 * groove, swing, comping rhythm, bass line and tempo range, so the parts always lock together.
 */

export type Instrument = "piano" | "bassElectric" | "guitarNylon" | "guitarElectric" | "cello" | "harp" | "flute" | "saxophone";

/**
 * Notes kept per instrument (about every minor third, so no note is pitch-shifted more than 1–2 semitones).
 * `speak`: seconds from the start of the sample until the note is really heard. Bowed and blown notes swell,
 * so the engine triggers them this much early to land on the beat.
 */
export const SAMPLES: Record<Instrument, { folder: string; notes: string[]; label: string; volume: number; release: number; speak: number }> = {
  piano: { folder: "piano", notes: ["C3", "D#3", "F#3", "A3", "C4", "D#4", "F#4", "A4", "C5", "D#5", "F#5", "A5", "C6"], label: "piano", volume: -8, release: 1, speak: 0.01 },
  bassElectric: { folder: "bass-electric", notes: ["E1", "G1", "A#1", "C#2", "E2", "G2", "A#2", "C#3", "E3", "G3"], label: "bass", volume: -4, release: 0.25, speak: 0.005 },
  guitarNylon: { folder: "guitar-nylon", notes: ["E2", "F#2", "A2", "C#3", "D3", "F#3", "A3", "C#4", "D#4", "F#4", "A4", "C#5", "E5", "F#5"], label: "nylon guitar", volume: -6, release: 0.8, speak: 0.005 },
  guitarElectric: { folder: "guitar-electric", notes: ["E2", "F#2", "A2", "C3", "D#3", "F#3", "A3", "C4", "D#4", "F#4", "A4", "C5"], label: "electric guitar", volume: -10, release: 0.4, speak: 0.003 },
  cello: { folder: "cello", notes: ["C2", "D#2", "F2", "A2", "C3", "D#3", "F#3", "A3", "C4", "D#4", "F#4", "A4", "C5"], label: "cello", volume: -7, release: 1.2, speak: 0.3 },
  harp: { folder: "harp", notes: ["A2", "C3", "E3", "G3", "B3", "D4", "F4", "A4", "C5", "E5", "G5", "B5"], label: "harp", volume: -6, release: 1.5, speak: 0.012 },
  flute: { folder: "flute", notes: ["C4", "E4", "A4", "C5", "E5", "A5", "C6"], label: "flute", volume: -11, release: 0.5, speak: 0.18 },
  saxophone: { folder: "saxophone", notes: ["C#3", "E3", "G3", "A#3", "C#4", "E4", "G4", "A#4", "C#5", "E5", "G5"], label: "saxophone", volume: -12, release: 0.35, speak: 0.03 },
};

/** File name: F#3 is stored as Fs3.m4a. */
export const sampleFile = (note: string) => `${note.replace("#", "s")}.m4a`;

export type GenreId = "jazzBallad" | "bossa" | "rock" | "lofi" | "folk" | "chamber" | "pop" | "nuJazz" | "cityPop" | "palmwine";

/** A hit on the 16-step grid of one bar; dur in 16th notes. */
export type Hit = { at: number; dur: number; vel?: number };

export type DrumVoice = "kick" | "snare" | "rim" | "hat" | "open" | "shaker";

/** Drum parts: one string per bar, 16 characters. X accent, x normal, g ghost, . rest. Two bars, alternating. */
export type DrumPattern = Partial<Record<DrumVoice, [string, string]>>;

export type Genre = {
  label: string;
  /** BPM at empty roads → BPM at gridlock */
  tempo: [number, number];
  /** 0 straight … 0.67 full triplet swing, applied to every part the same way */
  swing: number;
  swingUnit: "8n" | "16n";
  /** Chords: comping hits per bar (A and B bars), a picking pattern over chord tones, strumming or power chords */
  comp: { kind: "hits"; bars: [Hit[], Hit[]] } | { kind: "arp"; order: number[] } | { kind: "strum"; bars: [Hit[], Hit[]] } | { kind: "power" };
  /** Bass: walking quarters, a written rhythm (scale steps above the chord root), or one held note per bar */
  bass: { kind: "walk" } | { kind: "rhythm"; hits: Hit[]; tones: number[] } | { kind: "hold" };
  drums: DrumPattern | null;
  /** Melody rhythm over 4 bars (64 steps): the hook the city's lead plays */
  phrase: Hit[];
  /** Diatonic modes for minor-feeling and major-feeling weather */
  modes: { minor: "dorian" | "aeolian"; major: "major" | "mixolydian" };
  /** Chord roots per bar (0-based scale degrees); a city plays one of these */
  progressions: { minor: number[][]; major: number[][] };
  /** Seventh chords (jazz, lo-fi, bossa) or plain triads */
  sevenths: boolean;
};

const h = (at: number, dur: number, vel?: number): Hit => ({ at, dur, vel });

export const GENRES: Record<GenreId, Genre> = {
  // Ballad: Charleston comping, walking bass, ride pattern, soft cross-stick on 2 and 4, sax in long lines.
  jazzBallad: {
    label: "late-night jazz ballad",
    tempo: [66, 118],
    swing: 0.62,
    swingUnit: "8n",
    comp: { kind: "hits", bars: [[h(0, 3), h(6, 4, 0.75)], [h(2, 2, 0.7), h(10, 5, 0.8)]] },
    bass: { kind: "walk" },
    drums: { kick: ["g.......g.......", "g.......g......."], hat: ["x...x.x.x...x.x.", "x...x.x.x...x.x."], rim: ["....g.......g...", "....g.......g..."] },
    phrase: [h(0, 6), h(6, 2), h(8, 8), h(18, 2), h(20, 10), h(32, 4), h(36, 2), h(38, 2), h(40, 8), h(50, 2), h(52, 12)],
    modes: { minor: "dorian", major: "major" },
    progressions: { minor: [[0, 3, 6, 2], [0, 0, 3, 4]], major: [[1, 4, 0, 5], [0, 5, 1, 4]] },
    sevenths: true,
  },
  // Bossa nova: syncopated guitar, root–fifth bass with the dotted push, cross-stick clave, shaker.
  bossa: {
    label: "bossa nova",
    tempo: [112, 140],
    swing: 0,
    swingUnit: "16n",
    comp: { kind: "hits", bars: [[h(0, 2), h(3, 2, 0.7), h(6, 2, 0.8), h(10, 2, 0.75), h(13, 2, 0.7)], [h(2, 2, 0.75), h(6, 2, 0.8), h(10, 2, 0.75), h(12, 3, 0.7)]] },
    bass: { kind: "rhythm", hits: [h(0, 5), h(6, 2, 0.6), h(8, 5), h(14, 2, 0.6)], tones: [0, 0, 4, 4] },
    drums: { kick: ["x..x....x..x....", "x..x....x..x...."], rim: ["x..x..x...x..x..", "..x..x...x..x..."], shaker: ["xgxgxgxgxgxgxgxg", "xgxgxgxgxgxgxgxg"] },
    phrase: [h(0, 3), h(3, 3), h(6, 4), h(12, 4), h(16, 8), h(26, 2), h(28, 4), h(32, 3), h(35, 3), h(38, 4), h(44, 4), h(48, 12)],
    modes: { minor: "dorian", major: "major" },
    progressions: { minor: [[0, 0, 3, 3], [0, 3, 4, 0]], major: [[0, 0, 1, 4], [0, 1, 4, 0]] },
    sevenths: true,
  },
  // Storm rock: driven power chords in eighths, bass locked to the kick, cello soaring on top.
  rock: {
    label: "storm rock",
    tempo: [112, 150],
    swing: 0,
    swingUnit: "8n",
    comp: { kind: "power" },
    bass: { kind: "rhythm", hits: [h(0, 2), h(2, 2, 0.7), h(4, 2, 0.8), h(6, 2, 0.7), h(8, 2), h(10, 2, 0.7), h(12, 2, 0.8), h(14, 2, 0.7)], tones: [0, 0, 0, 0, 0, 0, 0, 0] },
    drums: { kick: ["X.....x.X.......", "X.....x.X.x....."], snare: ["....X.......X...", "....X.......X..x"], hat: ["x.x.x.x.x.x.x.x.", "x.x.x.x.x.x.x..."], open: ["................", "..............x."] },
    phrase: [h(0, 16), h(16, 8), h(24, 8), h(32, 12), h(44, 4), h(48, 16)],
    modes: { minor: "aeolian", major: "mixolydian" },
    progressions: { minor: [[0, 5, 6, 0], [0, 6, 5, 6]], major: [[0, 6, 3, 0], [0, 3, 6, 0]] },
    sevenths: false,
  },
  // Lo-fi hip-hop: lazy swung 16ths, held 7th chords, bass on the kick, sparse melody.
  lofi: {
    label: "lo-fi hip-hop",
    tempo: [70, 92],
    swing: 0.3,
    swingUnit: "16n",
    comp: { kind: "hits", bars: [[h(0, 7), h(7, 2, 0.6), h(10, 6, 0.75)], [h(0, 10), h(10, 6, 0.7)]] },
    bass: { kind: "rhythm", hits: [h(0, 5), h(7, 2, 0.7), h(10, 5, 0.85)], tones: [0, 0, 0] },
    drums: { kick: ["X......x..x.....", "X......x..x...x."], snare: ["....X.......X...", "....X.......X..."], hat: ["x.x.xgx.x.x.xgx.", "x.x.x.x.x.xgx.x."], rim: ["...........g....", "..g............."] },
    phrase: [h(4, 2), h(6, 4), h(12, 4), h(16, 12), h(36, 2), h(38, 2), h(40, 4), h(46, 2), h(48, 14)],
    modes: { minor: "dorian", major: "major" },
    progressions: { minor: [[0, 3, 0, 3], [0, 6, 5, 4]], major: [[3, 2, 1, 0], [0, 5, 3, 4]] },
    sevenths: true,
  },
  // Folk: fingerpicked chords (thumb on the root, fingers above), cello held underneath, flute melody.
  folk: {
    label: "fingerpicked folk",
    tempo: [76, 108],
    swing: 0,
    swingUnit: "8n",
    comp: { kind: "arp", order: [0, 2, 1, 2, 0, 2, 1, 3] },
    bass: { kind: "hold" },
    drums: { kick: ["x.......x.......", "x.......x......."], shaker: ["..x...x...x...x.", "..x...x...x...x."] },
    phrase: [h(0, 6), h(6, 2), h(8, 8), h(16, 4), h(20, 4), h(24, 8), h(32, 6), h(38, 2), h(40, 8), h(48, 16)],
    modes: { minor: "dorian", major: "mixolydian" },
    progressions: { minor: [[0, 6, 3, 0], [0, 3, 0, 6]], major: [[0, 6, 0, 3], [0, 3, 6, 0]] },
    sevenths: false,
  },
  // Chamber: harp arpeggios, cello holding the bass, a high piano or flute melody. No drums.
  chamber: {
    label: "chamber music",
    tempo: [60, 84],
    swing: 0,
    swingUnit: "8n",
    comp: { kind: "arp", order: [0, 1, 2, 3, 4, 3, 2, 1] },
    bass: { kind: "hold" },
    drums: null,
    phrase: [h(0, 8), h(8, 4), h(12, 4), h(16, 16), h(32, 8), h(40, 4), h(44, 4), h(48, 16)],
    modes: { minor: "aeolian", major: "major" },
    progressions: { minor: [[0, 5, 2, 6], [0, 3, 5, 4]], major: [[0, 5, 3, 4], [0, 3, 0, 4]] },
    sevenths: false,
  },
  // Sunny pop: strummed guitar (down, down-up, up-down-up), bass on the kick, bright piano hook.
  pop: {
    label: "sunny acoustic pop",
    tempo: [92, 124],
    swing: 0,
    swingUnit: "16n",
    comp: { kind: "strum", bars: [[h(0, 4), h(4, 2, 0.8), h(6, 4, 0.6), h(10, 2, 0.6), h(12, 2, 0.8), h(14, 2, 0.6)], [h(0, 4), h(4, 2, 0.8), h(6, 4, 0.6), h(10, 2, 0.6), h(12, 2, 0.8), h(14, 2, 0.6)]] },
    bass: { kind: "rhythm", hits: [h(0, 5), h(6, 2, 0.8), h(8, 5), h(14, 2, 0.7)], tones: [0, 0, 0, 4] },
    drums: { kick: ["X.....x.X.......", "X.....x.X.....x."], snare: ["....X.......X...", "....X.......X..."], hat: ["x.x.x.x.x.x.x.x.", "x.x.x.x.x.x.x.x."], shaker: ["gxgxgxgxgxgxgxgx", "gxgxgxgxgxgxgxgx"] },
    phrase: [h(0, 2), h(2, 2), h(4, 4), h(10, 2), h(12, 4), h(16, 8), h(28, 2), h(30, 2), h(32, 2), h(34, 2), h(36, 4), h(42, 2), h(44, 4), h(48, 12)],
    modes: { minor: "aeolian", major: "major" },
    progressions: { minor: [[0, 5, 2, 6], [0, 6, 5, 6]], major: [[0, 4, 5, 3], [0, 5, 3, 4]] },
    sevenths: false,
  },
  // Nu-jazz: syncopated piano stabs, busy bass with octave pops, tight 16th hats, sax on top.
  nuJazz: {
    label: "rush-hour nu-jazz",
    tempo: [90, 120],
    swing: 0.2,
    swingUnit: "16n",
    comp: { kind: "hits", bars: [[h(0, 2), h(3, 2, 0.75), h(7, 3, 0.8), h(10, 2, 0.7)], [h(2, 2, 0.75), h(6, 2, 0.8), h(10, 4, 0.8), h(14, 2, 0.65)]] },
    bass: { kind: "rhythm", hits: [h(0, 3), h(3, 1, 0.6), h(6, 2, 0.8), h(10, 3, 0.9), h(14, 2, 0.7)], tones: [0, 7, 0, 0, 4] },
    drums: { kick: ["X.....x...x.....", "X.....x...x..x.."], snare: ["....X.......X...", "....X.......X..."], hat: ["xgxgxgxgxgxgxgxg", "xgxgxgxgxgxgxgxx"], rim: ["..........g.....", "...g............"] },
    phrase: [h(0, 3), h(3, 3), h(6, 4), h(12, 4), h(16, 8), h(26, 2), h(28, 4), h(32, 3), h(35, 3), h(38, 4), h(44, 4), h(48, 12)],
    modes: { minor: "dorian", major: "major" },
    progressions: { minor: [[0, 3, 6, 2], [0, 3, 0, 4]], major: [[3, 2, 5, 1], [0, 5, 1, 4]] },
    sevenths: true,
  },
  // City pop: syncopated major-seventh stabs, octave-popping bass, tight 16th hats, a bright lead.
  cityPop: {
    label: "city pop",
    tempo: [96, 124],
    swing: 0.1,
    swingUnit: "16n",
    comp: { kind: "hits", bars: [[h(0, 3), h(6, 2, 0.8), h(10, 4, 0.8)], [h(2, 2, 0.75), h(6, 3, 0.8), h(11, 4, 0.8)]] },
    bass: { kind: "rhythm", hits: [h(0, 2), h(3, 1, 0.6), h(6, 2, 0.8), h(8, 2), h(11, 1, 0.6), h(14, 2, 0.7)], tones: [0, 7, 0, 0, 7, 4] },
    drums: { kick: ["X.....x...x.....", "X.....x.x......."], snare: ["....X.......X...", "....X.......X.g."], hat: ["xgxgxgxgxgxgxgxg", "xgxgxgxgxgxgxgxg"] },
    phrase: [h(0, 2), h(2, 2), h(4, 4), h(10, 2), h(12, 4), h(16, 8), h(28, 2), h(30, 2), h(32, 4), h(38, 2), h(40, 4), h(48, 12)],
    modes: { minor: "dorian", major: "major" },
    progressions: { minor: [[0, 3, 6, 2], [0, 5, 3, 4]], major: [[3, 4, 2, 5], [1, 4, 0, 5]] },
    sevenths: true,
  },
  // Palm-wine highlife: two guitars picking interlocking lines, a bouncing bass, bell and shaker on top.
  palmwine: {
    label: "palm-wine highlife",
    tempo: [100, 128],
    swing: 0.08,
    swingUnit: "16n",
    comp: { kind: "arp", order: [0, 2, 1, 3, 2, 1, 3, 2] },
    bass: { kind: "rhythm", hits: [h(0, 2), h(3, 2, 0.7), h(6, 2, 0.8), h(10, 2), h(12, 2, 0.7)], tones: [0, 4, 2, 0, 4] },
    drums: { kick: ["x.......x.......", "x.......x...x..."], rim: ["x.x.xx.x.x.x.xx.", "x.x.xx.x.x.x.xx."], shaker: ["gxgxgxgxgxgxgxgx", "gxgxgxgxgxgxgxgx"] },
    phrase: [h(0, 2), h(2, 2), h(4, 4), h(8, 4), h(16, 6), h(22, 2), h(24, 8), h(32, 2), h(34, 2), h(36, 4), h(40, 4), h(48, 12)],
    modes: { minor: "dorian", major: "mixolydian" },
    progressions: { minor: [[0, 3, 0, 4], [0, 6, 3, 0]], major: [[0, 3, 4, 3], [0, 4, 3, 0]] },
    sevenths: false,
  },
};

export type Band = {
  genre: GenreId;
  chords: Instrument;
  bass: Instrument;
  lead: Instrument;
  /** Lowest MIDI note of the lead's melody range (the range spans about an octave and a half above it) */
  leadLow: number;
  /** Overdrive the chord instrument */
  drive?: boolean;
  label: string;
};

/** One band per weather family. The family comes from live weather, air quality and local time only. */
export const BANDS: Record<string, Band> = {
  Rain: { genre: "lofi", chords: "piano", bass: "bassElectric", lead: "guitarElectric", leadLow: 55, label: "rainy lo-fi piano" },
  Air: { genre: "lofi", chords: "guitarElectric", bass: "bassElectric", lead: "piano", leadLow: 67, label: "hazy lo-fi guitar" },
  Night: { genre: "jazzBallad", chords: "piano", bass: "bassElectric", lead: "saxophone", leadLow: 60, label: "late-night jazz" },
  Storm: { genre: "rock", chords: "guitarElectric", bass: "bassElectric", lead: "cello", leadLow: 55, drive: true, label: "storm rock" },
  Snow: { genre: "chamber", chords: "harp", bass: "cello", lead: "piano", leadLow: 65, label: "snowfall chamber music" },
  Cold: { genre: "chamber", chords: "harp", bass: "cello", lead: "flute", leadLow: 67, label: "frozen harp and flute" },
  Fog: { genre: "folk", chords: "guitarNylon", bass: "cello", lead: "flute", leadLow: 67, label: "foggy folk" },
  Wind: { genre: "folk", chords: "harp", bass: "cello", lead: "flute", leadLow: 67, label: "windswept folk" },
  Heat: { genre: "bossa", chords: "guitarNylon", bass: "bassElectric", lead: "flute", leadLow: 67, label: "sun-baked bossa nova" },
  Sky: { genre: "pop", chords: "guitarNylon", bass: "bassElectric", lead: "piano", leadLow: 67, label: "clear-sky acoustic pop" },
  City: { genre: "nuJazz", chords: "piano", bass: "bassElectric", lead: "saxophone", leadLow: 62, label: "rush-hour nu-jazz" },
};

export const bandFor = (family: string): Band => BANDS[family] ?? BANDS.Sky;

export const bandInstruments = (band: Band): Instrument[] => [...new Set([band.chords, band.bass, band.lead])];
