/**
 * Writes the notes of one bar for a recipe. Pure and deterministic (no audio), so the arrangement can be checked
 * without a browser. Every part reads the same grid and the same swing, which is what keeps the band together.
 */
import { GENRES, type DrumVoice, type Genre, type Hit } from "./bands";
import type { SoundRecipe } from "./recipe";
import { degreeToMidi } from "./theory";

export type Part = "chords" | "bass" | "lead" | DrumVoice;

export type NoteEvent = {
  part: Part;
  /** MIDI notes (empty for drums) */
  notes: number[];
  /** Position in 16th notes from the start of the bar, swing already applied */
  step: number;
  /** Length in 16th notes */
  dur: number;
  vel: number;
  /** Seconds between the notes of a strum (0 = together); negative strums from the top down */
  stagger?: number;
};

/** Deterministic 0–1 value for (seed, n). */
export function rand(seed: number, n: number): number {
  let v = (seed ^ Math.imul(n + 1, 0x9e3779b1)) >>> 0;
  v = Math.imul(v ^ (v >>> 16), 0x21f0aaad);
  v = Math.imul(v ^ (v >>> 15), 0x735a2d97);
  v ^= v >>> 15;
  return (v >>> 0) / 4294967296;
}

/** Swing moves the off-beat 8ths (or 16ths) late by the same amount for every instrument. */
export function swingStep(pos: number, genre: Genre): number {
  const s = genre.swing;
  if (s === 0) return pos;
  if (genre.swingUnit === "16n") return pos % 2 === 1 ? pos + s : pos;
  const inBeat = pos % 4;
  if (inBeat === 2) return pos + s;
  if (inBeat === 1 || inBeat === 3) return pos + s / 2;
  return pos;
}

/** Pitch-class set helpers on the recipe's mode. */
function chordDegrees(degree: number, sevenths: boolean): number[] {
  return sevenths ? [degree, degree + 2, degree + 4, degree + 6] : [degree, degree + 2, degree + 4];
}

const pc = (midi: number) => ((midi % 12) + 12) % 12;

/** Lowest MIDI note >= lo with the given pitch class. */
function atOrAbove(pitchClass: number, lo: number): number {
  return lo + ((pitchClass - pc(lo) + 12) % 12);
}

/** Nearest MIDI note with the pitch class to `target`, kept inside [lo, hi]. */
function nearest(pitchClass: number, target: number, lo: number, hi: number): number {
  let best = atOrAbove(pitchClass, lo);
  for (let m = best; m <= hi; m += 12) if (Math.abs(m - target) < Math.abs(best - target)) best = m;
  return best;
}

/** Close voicing in [lo, hi] that moves least from the previous chord (smooth voice leading). */
function voice(pitchClasses: number[], previous: number[] | null, lo: number, hi: number): number[] {
  const center = previous ? previous.reduce((a, b) => a + b, 0) / previous.length : (lo + hi) / 2;
  let best: number[] = [];
  let bestScore = Infinity;
  for (let inv = 0; inv < pitchClasses.length; inv++) {
    const order = [...pitchClasses.slice(inv), ...pitchClasses.slice(0, inv)];
    for (let base = lo; base < lo + 12; base++) {
      if (pc(base) !== order[0]) continue;
      const notes = [base];
      for (const p of order.slice(1)) notes.push(atOrAbove(p, notes[notes.length - 1] + 1));
      if (notes[notes.length - 1] > hi) continue;
      const mean = notes.reduce((a, b) => a + b, 0) / notes.length;
      const score = previous && previous.length === notes.length ? notes.reduce((a, n, i) => a + Math.abs(n - previous[i]), 0) : Math.abs(mean - center) * notes.length;
      if (score < bestScore) {
        bestScore = score;
        best = notes;
      }
    }
  }
  return best;
}

type Section = { intro: 0 | 1 | 2; lead: "A" | "none"; breakdown: boolean; fill: boolean };

/** Song form: 2 bars of chords, 2 bars adding bass and light percussion, then 8-bar sections in a cycle of 4. */
export function section(bar: number): Section {
  if (bar < 2) return { intro: 0, lead: "none", breakdown: false, fill: false };
  if (bar < 4) return { intro: 1, lead: "none", breakdown: false, fill: bar === 3 };
  const n = Math.floor((bar - 4) / 8) % 4;
  const fill = (bar - 4) % 8 === 7;
  // Section 0: melody. 1: band alone. 2: breakdown with melody. 3: melody again.
  return { intro: 2, lead: n === 1 ? "none" : "A", breakdown: n === 2, fill };
}

/** One composer per scene: holds the city's melody and the last voicing so chords lead smoothly. */
export class Composer {
  private genre: Genre;
  private melody: { at: number; dur: number; midi: number[] }[];
  private lastVoicing: number[] | null = null;
  private lastBass = 40;

  constructor(private readonly r: SoundRecipe) {
    // The genre's written parts, played with this hour's feel and the city's own melody rhythm
    const base = GENRES[r.band.genre];
    this.genre = { ...base, swing: r.swing, swingUnit: r.swingUnit, phrase: r.phrase.length ? r.phrase : base.phrase };
    this.melody = this.writeMelody();
  }

  private midi(degree: number, base = this.r.rootMidi) {
    return degreeToMidi(base, this.r.scale, degree);
  }

  /** Scale degree nearest to a MIDI note (for ornaments). */
  private degreeOf(midi: number): number {
    let best = 0;
    for (let d = -14; d < 28; d++) if (Math.abs(this.midi(d) - midi) < Math.abs(this.midi(best) - midi)) best = d;
    return best;
  }

  private chordAt(bar: number) {
    const p = this.r.progression;
    return p[((bar % p.length) + p.length) % p.length];
  }

  private chordPitchClasses(degree: number): number[] {
    return chordDegrees(degree, this.genre.sevenths).map((d) => pc(this.midi(d)));
  }

  /**
   * The city's 4-bar hook: the rhythm comes from the city motif (its name's syllables), and each note prefers the
   * motif's step or skip while landing on chord tones on strong beats. The second time round (A') it ends home.
   */
  private writeMelody() {
    const r = this.r;
    const lo = r.band.leadLow;
    const hi = lo + 19;
    const inRange: number[] = [];
    for (let d = -14; d < 28; d++) {
      const m = this.midi(d);
      if (m >= lo && m <= hi) inRange.push(d);
    }
    const phrase = this.genre.phrase;
    const out: { at: number; dur: number; degree: number }[] = [];
    let cur = inRange[Math.floor(inRange.length * (0.35 + rand(r.songSeed, 2) * 0.3))];
    phrase.forEach((hit, i) => {
      const chord = chordDegrees(this.chordAt(Math.floor(hit.at / 16)), this.genre.sevenths).slice(0, 3);
      const isChordTone = (d: number) => chord.some((c) => ((d - c) % 7 + 7) % 7 === 0);
      const strong = hit.at % 8 === 0 || hit.dur >= 6;
      const want = r.contour[i] ?? 0;
      let best = cur;
      let bestScore = Infinity;
      for (const d of inRange) {
        const move = d - cur;
        if (i > 0 && move === 0 && out.length > 1 && out[out.length - 2].degree === cur) continue; // no third repeat
        let score = Math.abs(move) * (strong ? 0.6 : 1);
        if (strong && !isChordTone(d)) score += 6;
        if (!strong && Math.abs(move) > 2 && !isChordTone(d)) score += 4;
        if (i > 0) score += Math.abs(move - want) * 1.1;
        if (Math.abs(move) > 4) score += 5;
        score += rand(r.songSeed, 10 + i * 7 + d) * 0.9;
        if (i === 0) score = isChordTone(d) ? Math.abs(d - cur) : 99;
        if (score < bestScore) {
          bestScore = score;
          best = d;
        }
      }
      cur = best;
      out.push({ at: hit.at, dur: hit.dur, degree: cur });
    });
    // A' (second time): land on the home note, approached from the note before
    const home = inRange.filter((d) => ((d % 7) + 7) % 7 === 0);
    const last = out[out.length - 1];
    const ending = home.length ? home.reduce((a, b) => (Math.abs(b - last.degree) < Math.abs(a - last.degree) ? b : a)) : last.degree;
    const toMidi = (d: number) => this.midi(d);
    // Each note keeps sounding until the next one (legato), capped at its written length
    return [0, 1].flatMap((pass) =>
      out.map((n, i) => {
        const next = out[i + 1]?.at ?? 64;
        const degree = pass === 1 && i === out.length - 1 ? ending : n.degree;
        return { at: pass * 64 + n.at, dur: Math.min(n.dur, next - n.at) * 0.95, midi: [toMidi(degree)] };
      }),
    );
  }

  /** All notes of bar `bar` of the song. */
  bar(bar: number): NoteEvent[] {
    const r = this.r;
    const g = this.genre;
    const sec = section(bar);
    const events: NoteEvent[] = [];
    const degree = this.chordAt(bar);
    const nextDegree = this.chordAt(bar + 1);
    const pcs = this.chordPitchClasses(degree);
    const ab = bar % 2;
    const busy = r.traffic ? Math.min(1, r.traffic.congestion / 0.6) : r.energy;
    const human = (n: number) => 1 + (rand(r.songSeed, bar * 101 + n) - 0.5) * 0.12;
    // Sparse hours drop some weaker hits (never the downbeat); busy ones keep everything
    const keep = (n: number, vel = 0.7) => vel >= 0.9 || r.density >= 1 || rand(r.songSeed, bar * 211 + n) < r.density + (vel - 0.5);

    // Stop-and-go traffic: some bars stop dead on beat 4, the whole band together.
    const brake = sec.intro === 2 && !sec.breakdown && !sec.fill && r.traffic !== null && rand(r.songSeed, bar * 13 + 5) < r.traffic.stopGo * 0.5;
    const add = (e: NoteEvent) => {
      if (brake && e.step >= 12) return;
      if (brake) e.dur = Math.min(e.dur, 12 - e.step);
      events.push(e);
    };
    const at = (pos: number) => swingStep(pos, g);

    // Chords
    const chordInst = r.band.chords;
    const guitar = chordInst === "guitarNylon" || chordInst === "guitarElectric";
    const voicing = voice(pcs, this.lastVoicing, guitar ? 52 : 55, guitar ? 72 : 76);
    this.lastVoicing = voicing;
    const comp = g.comp;
    if (comp.kind === "hits") {
      for (const hit of comp.bars[ab]) {
        if (sec.intro === 0 && hit.at !== 0 && hit.at !== 10) continue;
        if (hit.at !== 0 && !keep(hit.at, hit.vel ?? 1)) continue;
        add({ part: "chords", notes: voicing, step: at(hit.at), dur: hit.dur, vel: 0.6 * (hit.vel ?? 1) * human(hit.at) });
      }
    } else if (comp.kind === "strum") {
      const root = nearest(pcs[0], 45, 40, 52);
      const full = [root, ...voicing];
      for (const hit of comp.bars[ab]) {
        const up = hit.at % 4 === 2;
        add({ part: "chords", notes: up ? voicing.slice(-3) : full, step: at(hit.at), dur: hit.dur, vel: 0.55 * (hit.vel ?? 1) * human(hit.at), stagger: up ? -0.012 : 0.014 });
      }
    } else if (comp.kind === "power") {
      const root = nearest(pcs[0], 45, 40, 52);
      const power = [root, atOrAbove(pc(this.midi(degree + 4)), root + 1), root + 12];
      const palm = sec.breakdown;
      for (let pos = 0; pos < 16; pos += 2) {
        if (palm && pos % 8 !== 0) continue;
        add({ part: "chords", notes: power, step: at(pos), dur: palm ? 7 : 1.7, vel: (pos % 8 === 0 ? 0.7 : 0.55) * human(pos), stagger: 0.006 });
      }
    } else {
      // Picking: thumb on the root, fingers on the chord tones above, one note per 8th
      const low = nearest(pcs[0], chordInst === "harp" ? 50 : 47, 43, 55);
      const upper = voice(pcs.slice(0, 3), null, low + 5, low + 20);
      const tones = [low, ...upper, upper[0] + 12];
      comp.order.forEach((k, i) => {
        add({ part: "chords", notes: [tones[Math.min(k, tones.length - 1)]], step: at(i * 2), dur: 6, vel: (i % 4 === 0 ? 0.6 : 0.45) * human(i) });
      });
    }

    // Bass (from bar 2)
    if (sec.intro >= 1) {
      const bassLo = r.band.bass === "cello" ? 36 : 31;
      const root = nearest(pcs[0], this.lastBass, bassLo, bassLo + 14);
      this.lastBass = root;
      const bass = g.bass;
      if (bass.kind === "hold" || sec.breakdown || sec.intro === 1) {
        add({ part: "bass", notes: [root], step: 0, dur: bass.kind === "hold" ? 15.5 : 7, vel: 0.7 });
      } else if (bass.kind === "walk") {
        // Root, chord tone, fifth, then a half step into the next chord's root
        const third = nearest(pc(this.midi(degree + 2)), root + 4, root, root + 9);
        const fifth = nearest(pc(this.midi(degree + 4)), root + 7, root + 3, root + 10);
        const nextRoot = nearest(pc(this.midi(nextDegree)), root, bassLo, bassLo + 14);
        const approach = nextRoot + (bar % 2 === 0 ? -1 : 1);
        [root, third, fifth, approach].forEach((m, i) => add({ part: "bass", notes: [m], step: at(i * 4), dur: 3.6, vel: (i === 0 ? 0.8 : 0.68) * human(40 + i) }));
      } else {
        bass.hits.forEach((hit: Hit, i: number) => {
          const tone = bass.tones[i] ?? 0;
          const m = tone === 7 ? root + 12 : nearest(pc(this.midi(degree + tone)), root + (tone ? 7 : 0), root, root + 12);
          add({ part: "bass", notes: [m], step: at(hit.at), dur: hit.dur * 0.9, vel: 0.78 * (hit.vel ?? 1) * human(50 + i) });
        });
      }
    }

    // Lead melody: the city's hook, 8 bars (A then A'), in the sections that carry it
    if (sec.lead === "A") {
      const inSection = (bar - 4) % 8;
      for (const n of this.melody) {
        if (Math.floor(n.at / 16) !== inSection) continue;
        const pos = n.at % 16;
        // Ornament: a quick grace note from a step above into some long notes (bends, turns and slides in spirit)
        if (n.dur >= 4 && pos >= 1 && rand(r.songSeed, bar * 31 + pos) < r.ornament) {
          add({ part: "lead", notes: [this.midi(this.degreeOf(n.midi[0]) + 1)], step: at(pos) - 0.5, dur: 0.5, vel: 0.45 * human(90 + pos) });
        }
        add({ part: "lead", notes: n.midi, step: at(pos), dur: n.dur, vel: (pos % 4 === 0 ? 0.72 : 0.62) * human(60 + pos) });
      }
    }

    // Drums
    const kit = g.drums;
    if (kit && sec.intro >= 1) {
      for (const voiceName of Object.keys(kit) as DrumVoice[]) {
        const pattern = kit[voiceName]![ab];
        const light = sec.intro === 1 || sec.breakdown;
        if (light && voiceName !== "hat" && voiceName !== "shaker" && voiceName !== "rim") continue;
        for (let pos = 0; pos < 16; pos++) {
          const c = pattern[pos];
          if (c === ".") continue;
          if (c === "g" && busy < 0.25 && voiceName !== "kick" && voiceName !== "rim") continue; // empty roads: lighter hats
          if (sec.fill && voiceName === "snare" && pos >= 12) continue; // the fill takes over
          const vel = (c === "X" ? 0.95 : c === "x" ? 0.7 : 0.35) * human(70 + pos) * (light ? 0.7 : 1);
          if (c !== "X" && voiceName !== "kick" && !keep(300 + pos * 7 + voiceName.length, vel)) continue;
          add({ part: voiceName, notes: [], step: at(pos), dur: 1, vel });
        }
      }
      // Busy roads: extra 16th hats between the written ones
      if (busy > 0.55 && kit.hat && !sec.breakdown && sec.intro === 2) {
        for (let pos = 1; pos < 16; pos += 2) if (kit.hat[ab][pos] === "." && rand(r.songSeed, bar * 17 + pos) < (busy - 0.5) * r.density) add({ part: "hat", notes: [], step: at(pos), dur: 1, vel: 0.25 });
      }
      if (sec.fill && kit.snare) [12, 13, 14, 15].forEach((pos, i) => add({ part: "snare", notes: [], step: at(pos), dur: 1, vel: 0.4 + i * 0.15 }));
    }
    // Tone's per-instrument timelines require event times to be nondecreasing. Busy-road hi-hat fills are
    // appended after the written pattern above, so restore chronological order before the engine schedules them (grace notes also land just before their note).
    events.sort((a, b) => a.step - b.step);
    return events;
  }
}
