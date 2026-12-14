/** Scales, keys and chords shared by the recipe and the engine. */

export type Scale =
  | "major"
  | "lydian"
  | "mixolydian"
  | "dorian"
  | "aeolian"
  | "phrygian"
  | "phrygianDominant"
  | "harmonicMinor"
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
  harmonicMinor: { label: "harmonic minor", intervals: [0, 2, 3, 5, 7, 8, 11], minor: true },
  minorPentatonic: { label: "minor pentatonic", intervals: [0, 3, 5, 7, 10], minor: true },
};

const NOTE_NAMES = ["C", "D♭", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];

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

/** The key for a home pitch class played in a scale (the city's tonic stays; the hour's mode changes). */
export function keyFor(pitchClass: number, scale: Scale): MusicalKey {
  const minor = SCALES[scale].minor;
  const number = (minor ? CAMELOT_MINOR : CAMELOT_MAJOR).indexOf(pitchClass) + 1;
  return { camelot: `${number}${minor ? "A" : "B"}`, pitchClass, name: `${NOTE_NAMES[pitchClass]} ${SCALES[scale].label}` };
}

/** MIDI note of scale degree `degree` (may exceed the scale length) above `rootMidi`. */
export function degreeToMidi(rootMidi: number, scale: Scale, degree: number): number {
  const steps = SCALES[scale].intervals;
  const octave = Math.floor(degree / steps.length);
  const index = ((degree % steps.length) + steps.length) % steps.length;
  return rootMidi + octave * 12 + steps[index];
}
