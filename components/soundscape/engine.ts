import type * as ToneLib from "tone";
import type { LeadVoice, PercVoice } from "./biomes";
import { accent, hit } from "./grooves";
import type { SoundRecipe } from "./recipe";
import { chordMidi, degreeToMidi, midiToHz, PROGRESSIONS, SCALES } from "./theory";

type Tone = typeof ToneLib;
type Disposable = { dispose(): unknown };
type Mono = ToneLib.Synth | ToneLib.FMSynth | ToneLib.PluckSynth;

const CROSSFADE_SECONDS = 4;
const STOP_FADE_SECONDS = 1.2;

/** Deterministic 0–1 value for (seed, n): the same city plays the same phrases. */
function rand(seed: number, n: number): number {
  let v = (seed ^ Math.imul(n + 1, 0x9e3779b1)) >>> 0;
  v = Math.imul(v ^ (v >>> 16), 0x21f0aaad);
  v = Math.imul(v ^ (v >>> 15), 0x735a2d97);
  v ^= v >>> 15;
  return (v >>> 0) / 4294967296;
}

const FOUR_ON_FLOOR = new Set(["techno", "minimal", "house", "disco", "afroHouse"]);

function createLead(T: Tone, voice: LeadVoice): { synth: Mono; sustained: boolean; volume: number } {
  switch (voice) {
    case "marimba":
      return { synth: new T.FMSynth({ harmonicity: 4.01, modulationIndex: 2, envelope: { attack: 0.001, decay: 0.5, sustain: 0, release: 0.3 }, modulationEnvelope: { attack: 0.001, decay: 0.15, sustain: 0, release: 0.1 } }), sustained: false, volume: -12 };
    case "kalimba":
      return { synth: new T.FMSynth({ harmonicity: 6.9, modulationIndex: 3, envelope: { attack: 0.001, decay: 0.8, sustain: 0, release: 0.4 }, modulationEnvelope: { attack: 0.001, decay: 0.1, sustain: 0, release: 0.1 } }), sustained: false, volume: -12 };
    case "oud":
      return { synth: new T.PluckSynth({ attackNoise: 1.6, dampening: 3800, resonance: 0.93 }), sustained: false, volume: -6 };
    case "nylon":
      return { synth: new T.PluckSynth({ attackNoise: 0.7, dampening: 2600, resonance: 0.96 }), sustained: false, volume: -6 };
    case "feltPiano":
      return { synth: new T.Synth({ oscillator: { type: "triangle" }, envelope: { attack: 0.006, decay: 1.4, sustain: 0.05, release: 1.2 } }), sustained: false, volume: -12 };
    case "throat":
      return { synth: new T.FMSynth({ harmonicity: 0.5, modulationIndex: 10, oscillator: { type: "sawtooth" }, envelope: { attack: 0.4, decay: 0.5, sustain: 0.7, release: 1.5 }, modulationEnvelope: { attack: 0.6, decay: 0.4, sustain: 0.8, release: 1 } }), sustained: true, volume: -22 };
    case "glassBell":
      return { synth: new T.FMSynth({ harmonicity: 5.07, modulationIndex: 6, envelope: { attack: 0.001, decay: 2.2, sustain: 0, release: 2 }, modulationEnvelope: { attack: 0.001, decay: 1.2, sustain: 0, release: 1 } }), sustained: false, volume: -16 };
    case "glacier":
      return { synth: new T.FMSynth({ harmonicity: 3.5, modulationIndex: 4, envelope: { attack: 0.08, decay: 4, sustain: 0, release: 4 }, modulationEnvelope: { attack: 0.05, decay: 3, sustain: 0, release: 2 } }), sustained: false, volume: -18 };
    case "panFlute":
      return { synth: new T.Synth({ oscillator: { type: "sine" }, envelope: { attack: 0.09, decay: 0.2, sustain: 0.7, release: 0.6 } }), sustained: true, volume: -12 };
    case "steelDrum":
      return { synth: new T.FMSynth({ harmonicity: 1.5, modulationIndex: 3.5, envelope: { attack: 0.001, decay: 0.7, sustain: 0, release: 0.4 }, modulationEnvelope: { attack: 0.002, decay: 0.3, sustain: 0, release: 0.2 } }), sustained: false, volume: -12 };
  }
}

const PERC: Record<PercVoice, { note?: string; octaves?: number; decay?: number; slap?: number; volume: number }> = {
  logDrum: { note: "A2", octaves: 1.5, decay: 0.3, volume: -10 },
  djembe: { note: "G3", octaves: 2, decay: 0.2, slap: 0.05, volume: -12 },
  frameDrum: { note: "D2", octaves: 1.2, decay: 0.45, slap: 0.03, volume: -10 },
  cajon: { note: "F2", octaves: 2, decay: 0.2, slap: 0.08, volume: -12 },
  brush: { slap: 0.12, volume: -24 },
  gallop: { note: "C3", octaves: 2, decay: 0.15, volume: -12 },
  click: { note: "C6", octaves: 0.5, decay: 0.02, volume: -20 },
  none: { volume: -60 },
  highTom: { note: "A3", octaves: 1.5, decay: 0.18, volume: -12 },
  bongo: { note: "E4", octaves: 1.5, decay: 0.12, volume: -12 },
};

/** One playable soundscape: its own instruments, effects and sequencer. Crossfades in and out as a unit. */
class Scene {
  readonly output: ToneLib.Gain;
  private readonly nodes: Disposable[] = [];
  private readonly loop: ToneLib.Loop;
  private step = 0;
  private disposed = false;

  private kick?: ToneLib.MembraneSynth;
  private snare?: ToneLib.NoiseSynth;
  private hat?: ToneLib.NoiseSynth;
  private openHat?: ToneLib.NoiseSynth;
  private bass?: ToneLib.MonoSynth | ToneLib.MembraneSynth;
  private pad: ToneLib.PolySynth;
  private stab?: ToneLib.PolySynth;
  private lead: { synth: Mono; sustained: boolean };
  private percTone?: ToneLib.MembraneSynth;
  private percSlap?: ToneLib.NoiseSynth;
  private chirp?: ToneLib.Synth;
  private crackle?: ToneLib.NoiseSynth;
  private padDuck: ToneLib.Gain;
  private sweep: ToneLib.Filter;

  constructor(private readonly T: Tone, private readonly r: SoundRecipe, destination: ToneLib.InputNode) {
    const n = <N extends Disposable>(node: N): N => {
      this.nodes.push(node);
      return node;
    };
    const g = r.groove;
    const profile = r.biomeProfile;

    this.output = n(new T.Gain(0)).connect(destination);

    // Melodic bus: brightness filter, weather effects, echo, space, width.
    const melodic = n(new T.Gain(1));
    const effects: ToneLib.InputNode[] = [];
    this.sweep = n(new T.Filter(400 + r.brightness * 7000, "lowpass", -12));
    effects.push(this.sweep);
    if (r.wind > 0.15) effects.push(n(new T.AutoFilter({ frequency: 0.05 + r.wind * 0.6, baseFrequency: 300, octaves: 3 + r.wind * 2, depth: 0.3 + r.wind * 0.6 }).start()));
    if (r.humidity > 0.5 || r.biome === "rainforest") effects.push(n(new T.Chorus({ frequency: 0.6, delayTime: 4, depth: 0.25 + r.humidity * 0.5, wet: 0.35 }).start()));
    if (r.heat > 0.1) effects.push(n(new T.Vibrato({ frequency: 5, depth: 0.05 + r.heat * 0.2, wet: 0.6 })));
    if (r.grit > 0.15) {
      const crusher = n(new T.BitCrusher(Math.round(12 - r.grit * 8)));
      crusher.wet.value = 0.2 + r.grit * 0.5;
      effects.push(crusher);
      effects.push(n(new T.Distortion({ distortion: 0.1 + r.grit * 0.5, wet: 0.15 + r.grit * 0.4 })));
    }
    if (r.gust > 0.15) effects.push(n(new T.Tremolo({ frequency: 2 + r.gust * 6, depth: 0.2 + r.gust * 0.5 }).start()));
    const beat = 60 / r.tempo;
    const delay =
      profile.delay === "pingPong" || r.coastal
        ? n(new T.PingPongDelay({ delayTime: beat * 0.75, feedback: 0.35 + r.wetness * 0.2, wet: 0.18 + (r.coastal ? 0.1 : 0) }))
        : n(new T.FeedbackDelay({ delayTime: profile.delay === "long" ? beat * 1.5 : beat * 0.5, feedback: 0.25 + r.wetness * 0.25, wet: 0.12 + r.wetness * 0.15 }));
    effects.push(delay);
    const fog = r.mood.family === "Fog" || r.snow > 0;
    effects.push(n(new T.Reverb({ decay: profile.reverbDecay + (fog ? 4 : 0) + r.wetness * 2, wet: Math.min(0.7, profile.reverbWet + (fog ? 0.2 : 0) + (g.beatless ? 0.15 : 0)) })));
    effects.push(n(new T.StereoWidener(Math.min(1, profile.stereoWidth * 0.6 + r.clearSky * 0.3))));
    melodic.chain(...effects, this.output);

    // Drums stay dry and punchy; air quality still roughens them.
    const drums = n(new T.Gain(1));
    if (r.grit > 0.3) drums.chain(n(new T.Distortion({ distortion: r.grit * 0.4, wet: r.grit * 0.5 })), this.output);
    else drums.connect(this.output);

    // Textures bypass the brightness filter so rain and wind stay crisp.
    const textures = n(new T.Gain(1)).connect(this.output);

    this.padDuck = n(new T.Gain(1)).connect(melodic);
    this.pad = n(new T.PolySynth(T.Synth, {
      oscillator: { type: r.brightness > 0.6 ? "fattriangle" : "fatsine", count: 3, spread: 18 },
      envelope: { attack: g.beatless ? 2.5 : 0.8, decay: 0.6, sustain: 0.8, release: g.beatless ? 4 : 2.2 },
    }));
    this.pad.maxPolyphony = 24;
    this.pad.volume.value = g.beatless ? -14 : -19;
    this.pad.connect(this.padDuck);

    const lead = createLead(T, profile.lead);
    lead.synth.volume.value = lead.volume;
    lead.synth.connect(melodic);
    n(lead.synth);
    this.lead = lead;

    if (!g.beatless) {
      this.kick = n(new T.MembraneSynth({ pitchDecay: 0.05, octaves: 6, envelope: { attack: 0.001, decay: 0.42, sustain: 0, release: 0.1 } }));
      this.kick.volume.value = -6;
      this.kick.connect(drums);

      this.snare = n(new T.NoiseSynth({ noise: { type: "white" }, envelope: { attack: 0.001, decay: g.swing > 0.2 ? 0.14 : 0.2, sustain: 0 } }));
      this.snare.volume.value = -15;
      this.snare.chain(n(new T.Filter(1400, "highpass")), drums);

      const hatFilter = n(new T.Filter(7500, "highpass")).connect(drums);
      this.hat = n(new T.NoiseSynth({ noise: { type: "white" }, envelope: { attack: 0.001, decay: 0.035, sustain: 0 } }));
      this.hat.volume.value = -22;
      this.hat.connect(hatFilter);
      this.openHat = n(new T.NoiseSynth({ noise: { type: "white" }, envelope: { attack: 0.001, decay: 0.22, sustain: 0 } }));
      this.openHat.volume.value = -27;
      this.openHat.connect(hatFilter);

      if (g.logDrum) {
        this.bass = n(new T.MembraneSynth({ pitchDecay: 0.09, octaves: 1.6, envelope: { attack: 0.001, decay: 0.55, sustain: 0, release: 0.2 } }));
        this.bass.volume.value = -7;
      } else {
        const heavy = r.grooveId === "dnb" || r.grooveId === "halftime";
        this.bass = n(new T.MonoSynth({
          oscillator: { type: heavy ? "square" : r.brightness > 0.55 ? "sawtooth" : "triangle" },
          filter: { Q: 2, type: "lowpass", rolloff: -24 },
          envelope: { attack: 0.005, decay: 0.3, sustain: 0.5, release: 0.2 },
          filterEnvelope: { attack: 0.005, decay: 0.25, sustain: 0.3, release: 0.2, baseFrequency: 70, octaves: heavy ? 3.5 : 2.5 },
        }));
        this.bass.volume.value = heavy ? -12 : -11;
      }
      this.bass.connect(melodic);

      const perc = PERC[profile.perc];
      if (perc.note) {
        this.percTone = n(new T.MembraneSynth({ pitchDecay: 0.02, octaves: perc.octaves ?? 1.5, envelope: { attack: 0.001, decay: perc.decay ?? 0.2, sustain: 0, release: 0.1 } }));
        this.percTone.volume.value = perc.volume;
        this.percTone.connect(drums);
      }
      if (perc.slap) {
        this.percSlap = n(new T.NoiseSynth({ noise: { type: "pink" }, envelope: { attack: 0.001, decay: perc.slap, sustain: 0 } }));
        this.percSlap.volume.value = perc.volume - 6;
        this.percSlap.chain(n(new T.Filter(2200, "highpass")), drums);
      }

      if (r.density.voices >= 6) {
        this.stab = n(new T.PolySynth(T.Synth, { oscillator: { type: "sawtooth" }, envelope: { attack: 0.005, decay: 0.15, sustain: 0, release: 0.1 } }));
        this.stab.maxPolyphony = 8;
        this.stab.volume.value = -24;
        this.stab.connect(melodic);
      }
    }

    this.buildTextures(n, textures);

    this.loop = n(new T.Loop((time) => this.tick(time), "16n"));
  }

  private buildTextures(n: <N extends Disposable>(node: N) => N, out: ToneLib.Gain) {
    const T = this.T;
    const r = this.r;
    const pink = n(new T.Noise("pink").start());
    const brown = n(new T.Noise("brown").start());
    const layer = (source: ToneLib.ToneAudioNode, gain: number, ...chain: ToneLib.InputNode[]) => {
      if (gain <= 0.0005) return;
      source.chain(...chain, n(new T.Gain(gain)), out);
    };

    // Weather
    if (r.rain > 0 || r.mood.family === "Rain") layer(pink, 0.04 + r.rain * 0.14, n(new T.Filter(3200, "bandpass", -12)));
    if (r.wind > 0.2) layer(pink, r.wind * 0.1, n(new T.AutoFilter({ frequency: 0.04 + r.wind * 0.25, baseFrequency: 180, octaves: 4, depth: 0.9 }).start()));
    if (r.coastal || r.biomeProfile.texture === "surf") {
      const swell = n(new T.Gain(0));
      n(new T.LFO({ frequency: 0.07, min: 0.005, max: 0.11 }).start()).connect(swell.gain);
      brown.chain(n(new T.Filter(650, "lowpass")), swell, out);
    }
    // City: traffic rumble, then crowd murmur in dense places
    layer(brown, r.crowd * 0.07, n(new T.Filter(220, "lowpass")));
    if (r.crowd >= 0.5) layer(pink, (r.crowd - 0.35) * 0.06, n(new T.Filter(700, "bandpass")), n(new T.Tremolo(3.3, 0.6).start()));

    // Biome
    switch (r.biomeProfile.texture) {
      case "insects": {
        const buzz = n(new T.Oscillator(4700, "sine").start());
        layer(buzz, 0.004, n(new T.Tremolo(17, 1).start()));
        this.chirp = n(new T.Synth({ oscillator: { type: "sine" }, envelope: { attack: 0.005, decay: 0.06, sustain: 0, release: 0.03 } }));
        break;
      }
      case "birds":
        this.chirp = n(new T.Synth({ oscillator: { type: "sine" }, envelope: { attack: 0.005, decay: 0.06, sustain: 0, release: 0.03 } }));
        break;
      case "dryWind":
        layer(pink, 0.03, n(new T.Filter(800, "bandpass")));
        break;
      case "sandHiss": {
        const hiss = n(new T.Gain(0));
        n(new T.LFO({ frequency: 0.11, min: 0.002, max: 0.02 }).start()).connect(hiss.gain);
        pink.chain(n(new T.Filter(6000, "highpass")), hiss, out);
        break;
      }
      case "cicadas":
        layer(pink, 0.02, n(new T.Filter({ frequency: 5200, type: "bandpass", Q: 4 })), n(new T.Tremolo(23, 0.9).start()));
        break;
      case "wideWind":
        layer(pink, 0.035, n(new T.AutoFilter({ frequency: 0.03, baseFrequency: 250, octaves: 3, depth: 1 }).start()));
        break;
      case "iceCreak":
        this.chirp = n(new T.Synth({ oscillator: { type: "triangle" }, envelope: { attack: 0.01, decay: 0.25, sustain: 0, release: 0.1 } }));
        break;
      case "frost":
        this.crackle = n(new T.NoiseSynth({ noise: { type: "white" }, envelope: { attack: 0.001, decay: 0.006, sustain: 0 } }));
        this.crackle.volume.value = -26;
        break;
      case "thinAir":
        layer(pink, 0.015, n(new T.Filter(2600, "bandpass")));
        break;
      case "surf":
        break;
    }
    if (this.chirp) {
      this.chirp.volume.value = r.biomeProfile.texture === "iceCreak" ? -20 : -28;
      this.chirp.connect(out);
    }
    this.crackle?.connect(out);
  }

  /** Start on the beat. A preview jumps straight to the groove instead of the 8-bar intro. */
  start(atTransport: ToneLib.Unit.Time, skipIntro = false) {
    if (skipIntro) this.step = 8 * 16;
    this.loop.start(atTransport);
  }

  fade(to: number, seconds: number) {
    this.output.gain.cancelScheduledValues(this.T.now());
    this.output.gain.rampTo(to, seconds);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.loop.stop();
    for (const node of this.nodes.reverse()) {
      try {
        node.dispose();
      } catch {
        // already gone
      }
    }
  }

  /** Called every 16th note by the transport. */
  private tick(time: number) {
    if (this.disposed) return;
    const r = this.r;
    const g = r.groove;
    const s = this.step++;
    const pos = s % 16;
    const bar = Math.floor(s / 16);
    const sixteenth = 60 / r.tempo / 4;
    const chance = (salt: number) => rand(r.seed, s * 31 + salt);

    // Arrangement: 8-bar intro, then 32-bar cycles of groove, breakdown, build, drop.
    const intro = bar < 4 ? 0 : bar < 8 ? 1 : 2;
    const cycle = (bar - 8 + 32) % 32;
    const breakdown = intro === 2 && cycle >= 16 && cycle < 24;
    const build = intro === 2 && cycle >= 24 && cycle < 28;
    const drop = intro === 2 && cycle === 28 && pos === 0;

    const progression = PROGRESSIONS[r.scale];
    const chordDegree = progression[bar % progression.length];
    const steps = SCALES[r.scale].intervals.length;

    // Filter: closes in breakdowns, opens through the build.
    if (pos === 0 && !g.beatless) {
      const base = 400 + r.brightness * 7000;
      const target = breakdown ? base * 0.35 : build ? base * (0.5 + ((cycle - 24) / 4) * 0.7) : base;
      this.sweep.frequency.rampTo(target, sixteenth * 16, time);
    }

    // Pad: one chord per bar (two bars in ambient pieces).
    const padEvery = g.beatless ? 2 : 1;
    if (pos === 0 && bar % padEvery === 0) {
      const notes = chordMidi(r.rootMidi, r.scale, chordDegree, g.beatless || r.density.voices >= 5 ? 4 : 3).map(midiToHz);
      this.pad.triggerAttackRelease(notes, sixteenth * 16 * padEvery * 0.95, time, 0.5 + r.energy * 0.3);
    }

    // Lead melody, seeded per city so it is recognisable.
    if (intro >= 1) {
      const strongBeat = pos % 4 === 0 ? 1 : pos % 2 === 0 ? 0.6 : 0.25;
      const density = (this.lead.sustained ? 0.08 : 0.12 + r.energy * 0.3) * (breakdown ? 1.4 : 1) * (g.beatless ? 0.6 : 1);
      if (chance(1) < density * strongBeat) {
        const leap = [0, 2, 4, 1, 3, 5, 7, 4][Math.floor(chance(2) * 8)];
        const octave = r.cold > 0.3 ? 2 : 1;
        const midi = degreeToMidi(r.rootMidi + 12 * octave, r.scale, chordDegree + leap);
        const length = this.lead.sustained ? sixteenth * 6 : sixteenth * 2;
        const velocity = 0.45 + chance(3) * 0.4;
        if ("triggerAttackRelease" in this.lead.synth && !(this.lead.synth instanceof this.T.PluckSynth)) {
          (this.lead.synth as ToneLib.Synth).triggerAttackRelease(midiToHz(midi), length, time, velocity);
        } else {
          (this.lead.synth as ToneLib.PluckSynth).triggerAttack(midiToHz(midi), time);
        }
      }
    }

    this.textureTick(time, s);

    if (g.beatless) return;

    const drumsOn = intro === 2 && !breakdown;
    const hatsOn = intro >= 1 && !breakdown && (r.energy > 0.3 || r.crowd >= 0.5);

    // Kick (or generative hits) with sidechain pump on four-on-the-floor grooves.
    const kickHit = g.generative ? (pos % 4 === 0 && chance(4) < 0.7) || chance(5) < 0.08 : hit(g.kick, pos);
    if (drumsOn && kickHit && this.kick) {
      this.kick.triggerAttackRelease(r.grooveId === "dnb" ? "E1" : "C1", "8n", time, accent(g.kick, pos) || drop ? 1 : 0.8);
      if (FOUR_ON_FLOOR.has(r.grooveId)) {
        const pump = 0.25 + r.energy * 0.4;
        this.padDuck.gain.cancelScheduledValues(time);
        this.padDuck.gain.setValueAtTime(1 - pump, time);
        this.padDuck.gain.linearRampToValueAtTime(1, time + sixteenth * 3);
      }
    }

    // Snare, with a roll through the build.
    if (this.snare) {
      if (build) {
        const rollRate = cycle >= 26 ? 1 : 2;
        if (pos % rollRate === 0) this.snare.triggerAttackRelease("16n", time, 0.25 + ((cycle - 24) * 16 + pos) / 64 * 0.6);
      } else if (drumsOn) {
        const snareHit = g.generative ? pos % 8 === 4 || chance(6) < 0.06 : hit(g.snare, pos);
        if (snareHit) this.snare.triggerAttackRelease("16n", time, accent(g.snare, pos) ? 0.9 : 0.6);
      }
    }

    // Hats: density tier decides 8ths, 16ths or rolls.
    if (hatsOn && this.hat) {
      const rate = r.density.hatRate;
      let hatHit = g.generative ? chance(7) < 0.45 : hit(g.hat, pos);
      if (rate === 8 && pos % 2 === 1) hatHit = false;
      if (rate >= 16 && !hatHit && pos % 2 === 1 && chance(8) < 0.25 + r.crowd * 0.3) hatHit = true;
      if (hatHit) {
        this.hat.triggerAttackRelease("32n", time, 0.35 + chance(9) * 0.35);
        if ((rate === 32 && pos >= 12 && chance(10) < 0.5) || (g.generative && chance(11) < 0.2)) {
          this.hat.triggerAttackRelease("64n", time + sixteenth / 2, 0.3);
        }
      }
      if (hit(g.open, pos) && this.openHat && pos % 2 === 0) this.openHat.triggerAttackRelease("16n", time + sixteenth * 0.02, 0.5);
    }

    // Bass follows the chord root.
    if (drumsOn && this.bass && hit(g.bass, pos)) {
      const fifth = g.bass[pos] === "o" ? 4 : 0;
      const midi = degreeToMidi(r.rootMidi - 12, r.scale, chordDegree + fifth);
      this.bass.triggerAttackRelease(midiToHz(midi), sixteenth * 2, time, 0.8);
    }

    // Biome percussion: tuned to the scale so it sits in key.
    if (intro >= 1 && !breakdown && r.density.voices >= 4 && hit(r.biomeProfile.percPattern, pos)) {
      if (this.percTone) {
        const tone = degreeToMidi(r.rootMidi - (r.biomeProfile.perc === "click" ? -24 : 12), r.scale, Math.floor(chance(12) * steps));
        this.percTone.triggerAttackRelease(midiToHz(tone), "16n", time, 0.5 + chance(13) * 0.4);
      }
      if (this.percSlap && pos % 4 !== 0) this.percSlap.triggerAttackRelease("32n", time + 0.001, 0.6);
    }

    // Brass-like stabs in dense cities.
    if (drumsOn && this.stab && (pos === 6 || pos === 14) && bar % 2 === 1 && chance(14) < 0.6) {
      const notes = chordMidi(r.rootMidi + 12, r.scale, chordDegree).map(midiToHz);
      this.stab.triggerAttackRelease(notes, sixteenth, time, 0.6);
    }
  }

  private textureTick(time: number, s: number) {
    const r = this.r;
    const chance = (salt: number) => rand(r.seed, s * 37 + salt);
    if (this.chirp) {
      const creak = r.biomeProfile.texture === "iceCreak";
      if (chance(21) < (creak ? 0.015 : 0.04)) {
        const base = creak ? 70 + chance(22) * 80 : 2800 + chance(22) * 2400;
        this.chirp.triggerAttackRelease(base, creak ? 0.25 : 0.07, time);
        this.chirp.frequency.exponentialRampToValueAtTime(base * (creak ? 0.7 : 1.5), time + (creak ? 0.25 : 0.06));
      }
    }
    if (this.crackle && chance(23) < 0.12) this.crackle.triggerAttackRelease(0.005, time, 0.3 + chance(24) * 0.7);
  }
}

type Listener = () => void;

/** "preview" is the quiet, distant hover sound; "full" is the selected city's soundtrack. */
export type Level = "preview" | "full";

const LEVELS: Record<Level, { gain: number; cutoff: number; ramp: number }> = {
  preview: { gain: 0.6, cutoff: 2600, ramp: 0.35 },
  full: { gain: 0.85, cutoff: 20000, ramp: 1.8 },
};

/** Changes that are worth a crossfade; anything else keeps the current scene. */
export function recipeSignature(r: SoundRecipe): string {
  return `${r.cityId}|${r.mood.id}|${r.biome}|${r.tempo}|${r.grit.toFixed(1)}|${r.wetness.toFixed(1)}`;
}

/** The app's one sound engine. Tone.js loads on the first user gesture; city changes crossfade. */
class SoundEngine {
  private T: Tone | null = null;
  private master: ToneLib.Gain | null = null;
  private distance: ToneLib.Filter | null = null;
  private scene: Scene | null = null;
  private sceneSignature: string | null = null;
  private fadingOut = new Set<Scene>();
  private level: Level | null = null;
  private listeners = new Set<Listener>();
  private version = 0;

  /** True only for the full soundtrack (a hover preview is not "playing"). */
  isPlaying = () => this.level === "full";
  isUnlocked = () => this.module !== null && this.module.getContext().state === "running";

  subscribe = (listener: Listener) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private emit() {
    for (const listener of this.listeners) listener();
  }

  private module: Tone | null = null;
  private moduleLoading: Promise<Tone> | null = null;

  /** Download Tone.js and build the master chain without starting audio. Safe to call early (no gesture needed). */
  preload(): Promise<Tone> {
    this.moduleLoading ??= import("tone").then((T) => {
      this.module = T;
      const limiter = new T.Limiter(-1).toDestination();
      const compressor = new T.Compressor({ threshold: -18, ratio: 3, attack: 0.02, release: 0.25 }).connect(limiter);
      this.distance = new T.Filter(20000, "lowpass").connect(compressor);
      this.master = new T.Gain(0).connect(this.distance);
      if (process.env.NODE_ENV !== "production") {
        // Dev-only probes for automated checks.
        const meter = new T.Meter({ smoothing: 0.3 });
        limiter.connect(meter);
        const probe = window as unknown as { __soundLevel?: () => number; __soundState?: () => object };
        probe.__soundLevel = () => meter.getValue() as number;
        probe.__soundState = () => ({ level: this.level, signature: this.sceneSignature, scenes: this.fadingOut.size + (this.scene ? 1 : 0), context: T.getContext().state });
      }
      T.getTransport().swingSubdivision = "16n";
      // Tell subscribers when the browser lets audio run (or suspends it again).
      T.getContext().rawContext.addEventListener("statechange", () => this.emit());
      this.emit();
      return T;
    });
    this.moduleLoading.catch(() => {
      this.moduleLoading = null;
    });
    return this.moduleLoading;
  }

  /**
   * Start audio. Browsers only allow this inside a click, tap or key press, and some (Safari) only in the
   * handler's own call stack, so when Tone.js is already loaded the context is resumed before any await.
   * Every gesture tries again until the context is running.
   */
  async unlock(): Promise<Tone> {
    const resumed = this.module?.start();
    const T = await this.preload();
    await (resumed ?? T.start());
    this.T = T;
    this.emit();
    return T;
  }

  private applyLevel(level: Level) {
    const T = this.T!;
    const { gain, cutoff, ramp } = LEVELS[level];
    this.master!.gain.cancelScheduledValues(T.now());
    this.master!.gain.rampTo(gain, ramp);
    this.distance!.frequency.cancelScheduledValues(T.now());
    this.distance!.frequency.rampTo(cutoff, ramp);
  }

  /** Hover preview: quiet and distant. Does nothing until audio is unlocked, and never interrupts a full soundtrack. */
  async preview(recipe: SoundRecipe): Promise<void> {
    if (!this.isUnlocked() || this.level === "full") return;
    await this.play(recipe, "preview");
  }

  /** Fade out a hover preview (a full soundtrack keeps playing). */
  async endPreview(): Promise<void> {
    if (this.level !== "preview") return;
    await this.stop();
  }

  /** Play a recipe at a level, crossfading from whatever is playing. The same music just changes volume. */
  async play(recipe: SoundRecipe, level: Level = "full"): Promise<void> {
    const T = await this.unlock();
    const version = ++this.version;
    const transport = T.getTransport();
    const signature = recipeSignature(recipe);
    const wasSounding = this.level !== null && this.scene !== null;
    const fade = level === "preview" ? 1.5 : CROSSFADE_SECONDS;
    const skipIntro = level === "preview";

    if (!(wasSounding && signature === this.sceneSignature)) {
      const scene = new Scene(T, recipe, this.master!);
      transport.swing = Math.min(0.5, recipe.groove.swing * recipe.density.swingScale);
      const previous = this.scene;
      this.scene = scene;
      this.sceneSignature = signature;
      if (previous && wasSounding) {
        transport.bpm.rampTo(recipe.tempo, fade);
        scene.start("@4n", skipIntro);
        scene.fade(1, fade);
        previous.fade(0, fade);
        this.fadingOut.add(previous);
        window.setTimeout(() => {
          previous.dispose();
          this.fadingOut.delete(previous);
        }, (fade + 0.5) * 1000);
      } else {
        previous?.dispose();
        transport.stop();
        transport.cancel();
        transport.position = 0;
        transport.bpm.value = recipe.tempo;
        scene.start(0, skipIntro);
        scene.fade(1, skipIntro ? 0.3 : 1.2);
        transport.start("+0.1");
      }
    }
    if (version !== this.version) return;
    this.level = level;
    this.applyLevel(level);
    this.emit();
  }

  async stop(): Promise<void> {
    const T = this.T;
    if (!T || this.level === null) return;
    const version = ++this.version;
    this.level = null;
    this.emit();
    this.master!.gain.cancelScheduledValues(T.now());
    this.master!.gain.rampTo(0, STOP_FADE_SECONDS);
    await new Promise((resolve) => window.setTimeout(resolve, STOP_FADE_SECONDS * 1000 + 100));
    if (version !== this.version) return; // something started playing during the fade
    T.getTransport().stop();
    this.scene?.dispose();
    this.scene = null;
    this.sceneSignature = null;
    for (const scene of this.fadingOut) scene.dispose();
    this.fadingOut.clear();
  }
}

let engine: SoundEngine | null = null;

export function getSoundEngine(): SoundEngine {
  engine ??= new SoundEngine();
  return engine;
}
