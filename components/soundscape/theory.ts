/** Scales, keys and chords shared by the recipe and the engine. */

export type Scale =
  | "major"
  | "lydian"
  | "mixolydian"
  | "dorian"
  | "aeolian"
  | "phrygian"
  | "phrygianDominant"
  | "majorPentatonic"
  | "minorPentatonic";

export const SCALES: Record<Scale, { label: string; intervals: number[]; minor: boolean }> = {
  major: { label: "major", intervals: [0, 2, 4, 5, 7, 9, 11], minor: false },
  lydian: { label: "lydian", intervals: [0, 2, 4, 6, 7, 9, 11], minor: false },
  mixolydian: { label: "mixolydian", intervals: [0, 2, 4, 5, 7, 9, 10], minor: false },
  majorPentatonic: { label: "major pentatonic", intervals: [0, 2, 4, 7, 9], minor: false },
  dorian: { label: "dorian", intervals: [0, 2, 3, 5, 7, 9, 10], minor: true },
  aeolian: { label: "minor", intervals: [0, 2, 3, 5, 7, 8, 10], minor: true },
  phrygian: { label: "phrygian", intervals: [0, 1, 3, 5, 7, 8, 10], minor: true },
  phrygianDominant: { label: "phrygian dominant", intervals: [0, 1, 4, 5, 7, 8, 10], minor: true },
  minorPentatonic: { label: "minor pentatonic", intervals: [0, 3, 5, 7, 10], minor: true },
};

/** Chord roots as scale degrees (0-based), one per bar, looped. */
export const PROGRESSIONS: Record<Scale, number[]> = {
  major: [0, 4, 5, 3],
  lydian: [0, 1, 0, 4],
  mixolydian: [0, 6, 3, 0],
  majorPentatonic: [0, 3, 1, 4],
  dorian: [0, 3, 0, 6],
  aeolian: [0, 5, 2, 6],
  phrygian: [0, 1, 0, 6],
  phrygianDominant: [0, 1, 6, 0],
  minorPentatonic: [0, 3, 2, 4],
};

const NOTE_NAMES = ["C", "D♭", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];

/** Camelot wheel: number → pitch class of the minor (A) and major (B) key. */
const CAMELOT_MINOR = [8, 3, 10, 5, 0, 7, 2, 9, 4, 11, 6, 1];
const CAMELOT_MAJOR = [11, 6, 1, 8, 3, 10, 5, 0, 7, 2, 9, 4];

export type MusicalKey = { camelot: string; pitchClass: number; name: string };

/** Every city keeps one Camelot number; the mood decides whether it plays the A (minor) or B (major) side. */
export function cityKey(seed: number, scale: Scale): MusicalKey {
  const number = (seed % 12) + 1;
  const minor = SCALES[scale].minor;
  const pitchClass = (minor ? CAMELOT_MINOR : CAMELOT_MAJOR)[number - 1];
  return {
    camelot: `${number}${minor ? "A" : "B"}`,
    pitchClass,
    name: `${NOTE_NAMES[pitchClass]} ${SCALES[scale].label}`,
  };
}

/** MIDI note of scale degree `degree` (may exceed the scale length) above `rootMidi`. */
export function degreeToMidi(rootMidi: number, scale: Scale, degree: number): number {
  const steps = SCALES[scale].intervals;
  const octave = Math.floor(degree / steps.length);
  const index = ((degree % steps.length) + steps.length) % steps.length;
  return rootMidi + octave * 12 + steps[index];
}

/** Triad (or stacked thirds on pentatonic scales) on a scale degree. */
export function chordMidi(rootMidi: number, scale: Scale, degree: number, size = 3): number[] {
  return Array.from({ length: size }, (_, i) => degreeToMidi(rootMidi, scale, degree + i * 2));
}

export const midiToHz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
