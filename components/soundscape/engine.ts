import type * as ToneLib from "tone";
import type { AccentVoice, GuestVoice } from "./cultures";
import { PLACE_SHARE } from "./cultures";
import { accent, hit } from "./grooves";
import type { LeadVoice, SoundRecipe } from "./recipe";
import { chordMidi, degreeToMidi, midiToHz, PROGRESSIONS } from "./theory";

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

type Voice = { synth: Mono; sustained: boolean; volume: number };

const pluck = (T: Tone, attackNoise: number, dampening: number, resonance: number, volume: number): Voice => ({
  synth: new T.PluckSynth({ attackNoise, dampening, resonance }), sustained: false, volume,
});
const fm = (T: Tone, harmonicity: number, modulationIndex: number, decay: number, volume: number): Voice => ({
  synth: new T.FMSynth({ harmonicity, modulationIndex, envelope: { attack: 0.001, decay, sustain: 0, release: decay * 0.6 }, modulationEnvelope: { attack: 0.001, decay: decay * 0.4, sustain: 0, release: 0.1 } }),
  sustained: false, volume,
});
const tone = (T: Tone, type: string, attack: number, decay: number, sustain: number, volume: number, portamento = 0): Voice => ({
  synth: new T.Synth({ portamento, oscillator: { type } as ToneLib.OmniOscillatorOptions, envelope: { attack, decay, sustain, release: Math.max(0.2, decay) } }),
  sustained: sustain > 0.2, volume,
});

/** Melody voices: chosen by the mood, so by live data. */
function createLead(T: Tone, voice: LeadVoice): Voice {
  switch (voice) {
    case "saw": return tone(T, "fatsawtooth", 0.005, 0.3, 0.3, -21);
    case "mutedPluck": return pluck(T, 0.5, 1800, 0.85, -6);
    case "glassBell": return fm(T, 5.07, 6, 2.2, -16);
    case "ePiano": return fm(T, 1, 2.5, 1.2, -12);
    case "breathy": return tone(T, "sine", 0.09, 0.2, 0.7, -12);
    case "glacier": return fm(T, 3.5, 4, 4, -18);
    case "vibes": return fm(T, 4, 1.2, 1.6, -12);
    case "squarePluck": return tone(T, "square", 0.002, 0.18, 0, -21);
    case "pluck": return tone(T, "triangle", 0.002, 0.35, 0, -11);
    case "feltPiano": return tone(T, "triangle", 0.006, 1.4, 0.05, -12);
  }
}

/** Guest voices: chosen by the city's culture, and kept to a small share of the song. */
function createGuest(T: Tone, voice: GuestVoice): Voice {
  switch (voice) {
    case "kora": return pluck(T, 1, 4500, 0.97, -8);
    case "mbira": return fm(T, 6.9, 3, 0.8, -14);
    case "oud": return pluck(T, 1.6, 3800, 0.93, -8);
    case "sitar": return pluck(T, 2.2, 5200, 0.985, -10);
    case "koto": return pluck(T, 1.2, 4000, 0.95, -8);
    case "gamelan": return fm(T, 2.76, 4, 1.5, -16);
    case "dombra": return pluck(T, 1.4, 3000, 0.9, -8);
    case "strings": return tone(T, "fatsawtooth", 0.4, 0.6, 0.7, -26);
    case "flamencoGuitar": return pluck(T, 0.9, 3200, 0.96, -6);
    case "accordion": return tone(T, "fatsquare", 0.05, 0.3, 0.7, -26);
    case "charango": return pluck(T, 0.8, 5000, 0.95, -8);
    case "steelPan": return fm(T, 1.5, 3.5, 0.7, -14);
    case "slideGuitar": return tone(T, "triangle", 0.02, 0.6, 0.3, -14, 0.08);
    case "ukulele": return pluck(T, 0.6, 3800, 0.9, -8);
    case "bandoneon": return tone(T, "fatsawtooth", 0.08, 0.4, 0.7, -26);
    case "tres": return pluck(T, 1, 4200, 0.94, -8);
    case "brass": return tone(T, "sawtooth", 0.03, 0.2, 0.6, -22);
    case "cityPopKeys": return fm(T, 2, 2, 0.9, -14);
  }
}

const ACCENTS: Record<AccentVoice, { note?: string; octaves?: number; decay?: number; pitchDecay?: number; slap?: number; volume: number }> = {
  bell: { note: "A5", octaves: 0.5, decay: 0.08, volume: -18 },
  talkingDrum: { note: "A2", octaves: 2.5, decay: 0.3, pitchDecay: 0.1, volume: -12 },
  darbuka: { note: "D3", octaves: 1.5, decay: 0.12, slap: 0.03, volume: -14 },
  tabla: { note: "D4", octaves: 1, decay: 0.25, pitchDecay: 0.05, volume: -14 },
  taiko: { note: "C2", octaves: 2, decay: 0.6, volume: -10 },
  gong: { note: "C2", octaves: 0.3, decay: 2.5, volume: -18 },
  frameDrum: { note: "D2", octaves: 1.2, decay: 0.45, slap: 0.03, volume: -12 },
  rimshot: { slap: 0.03, volume: -20 },
  palmas: { slap: 0.05, volume: -16 },
  clave: { note: "E5", octaves: 0.2, decay: 0.05, volume: -16 },
  woodblock: { note: "G5", octaves: 0.3, decay: 0.04, volume: -16 },
  shaker: { slap: 0.04, volume: -24 },
};

/**
 * Place layers (culture guest and accents, biome nature sounds, crowd, waves) run through their own buses.
 * Every bar the scene measures live and place energy and trims the place buses so they hold PLACE_SHARE
 * of the song; live data (weather, air, time) drives everything else.
 */
const PLACE_POWER_RATIO = PLACE_SHARE / (1 - PLACE_SHARE);
const START_TRIM = 1;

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
  private lead: Voice;
  private guest: Voice;
  private accentTone?: ToneLib.MembraneSynth;
  private accentSlap?: ToneLib.NoiseSynth;
  private liveMel: ToneLib.Gain;
  private liveDry: ToneLib.Gain;
  private placeMel: ToneLib.Gain;
  private placeDry: ToneLib.Gain;
  private placeMelIn: ToneLib.Gain;
  private placeDryIn: ToneLib.Gain;
  /** Meters for the balance: live melodic after its effects, live dry, place guest after its room, place dry. */
  private meters: Record<"liveMel" | "liveDry" | "placeMel" | "placeDry", ToneLib.Analyser>;
  private sampler: ReturnType<typeof setInterval>;
  private balancingNow = false;
  private placeTrim = START_TRIM;
  private liveMute: ToneLib.Gain;
  private placeMute: ToneLib.Gain;
  private muteNodes: { live: ToneLib.Gain[]; place: ToneLib.Gain[] };
  private power = { liveMel: 0, liveDry: 0, placeMel: 0, placeDry: 0 };
  /** Place share of the energy entering the mix over the last bar (0–1), for checks. */
  share = 0;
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
    const melodicOut = n(new T.Gain(1));
    melodic.chain(...effects, melodicOut, this.output);

    // Live and place buses (see balance()). Live melodic layers go through the weather effects above; the place
    // guest gets its own clean filter and room, so weather distortion can't inflate it past its share.
    // Mute stages sit after the meters, so the balance keeps working while a dev check solos one side.
    this.liveMute = n(new T.Gain(1));
    this.placeMute = n(new T.Gain(1));
    const liveMelMute = n(new T.Gain(1)).connect(melodic);
    this.liveMute.connect(this.output);
    this.placeMute.connect(this.output);
    this.muteNodes = { live: [liveMelMute, this.liveMute], place: [this.placeMute] };
    this.liveMel = n(new T.Gain(1)).connect(liveMelMute);
    this.liveDry = n(new T.Gain(1)).connect(this.liveMute);
    this.placeMel = n(new T.Gain(START_TRIM)).connect(this.placeMute);
    this.placeDry = n(new T.Gain(START_TRIM)).connect(this.placeMute);
    const placeRoom = n(new T.Gain(1));
    this.placeMelIn = n(new T.Gain(1));
    this.placeMelIn.chain(
      n(new T.Filter(600 + r.brightness * 6000, "lowpass", -12)),
      n(new T.Reverb({ decay: profile.reverbDecay + r.wetness * 2, wet: Math.min(0.6, profile.reverbWet + 0.1) })),
      placeRoom,
      this.placeMel,
    );
    this.placeDryIn = n(new T.Gain(1)).connect(this.placeDry);
    this.sampler = setInterval(() => this.measure(), 37);
    // 2048-sample windows read on a timer that isn't locked to the beat, so drum hits aren't over- or under-counted.
    const meter = (bus: ToneLib.Gain) => {
      const m = n(new T.Analyser("waveform", 2048));
      bus.connect(m);
      return m;
    };
    this.meters = {
      liveMel: meter(melodicOut), liveDry: meter(this.liveDry), placeMel: meter(placeRoom), placeDry: meter(this.placeDryIn),
    };

    // Drums stay dry and punchy; air quality still roughens them.
    const drums = n(new T.Gain(1));
    if (r.grit > 0.3) drums.chain(n(new T.Distortion({ distortion: r.grit * 0.4, wet: r.grit * 0.5 })), this.liveDry);
    else drums.connect(this.liveDry);

    this.padDuck = n(new T.Gain(1)).connect(this.liveMel);
    this.pad = n(new T.PolySynth(T.Synth, {
      oscillator: { type: r.brightness > 0.6 ? "fattriangle" : "fatsine", count: 3, spread: 18 },
      envelope: { attack: g.beatless ? 2.5 : 0.8, decay: 0.6, sustain: 0.8, release: g.beatless ? 4 : 2.2 },
    }));
    this.pad.maxPolyphony = 24;
    this.pad.volume.value = g.beatless ? -14 : -19;
    this.pad.connect(this.padDuck);

    this.lead = createLead(T, r.leadVoice);
    this.lead.synth.volume.value = this.lead.volume;
    n(this.lead.synth).connect(this.liveMel);

    this.guest = createGuest(T, r.culture.guest);
    this.guest.synth.volume.value = this.guest.volume;
    n(this.guest.synth).connect(this.placeMelIn);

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
      this.bass.connect(this.liveMel);

      const accent = ACCENTS[r.culture.accent];
      if (accent.note) {
        this.accentTone = n(new T.MembraneSynth({ pitchDecay: accent.pitchDecay ?? 0.02, octaves: accent.octaves ?? 1.5, envelope: { attack: 0.001, decay: accent.decay ?? 0.2, sustain: 0, release: 0.1 } }));
        this.accentTone.volume.value = accent.volume;
        this.accentTone.connect(this.placeDryIn);
      }
      if (accent.slap) {
        this.accentSlap = n(new T.NoiseSynth({ noise: { type: "pink" }, envelope: { attack: 0.001, decay: accent.slap, sustain: 0 } }));
        this.accentSlap.volume.value = accent.volume - 4;
        this.accentSlap.chain(n(new T.Filter(2200, "highpass")), this.placeDryIn);
      }

      if (r.density.voices >= 6) {
        this.stab = n(new T.PolySynth(T.Synth, { oscillator: { type: "sawtooth" }, envelope: { attack: 0.005, decay: 0.15, sustain: 0, release: 0.1 } }));
        this.stab.maxPolyphony = 8;
        this.stab.volume.value = -24;
        this.stab.connect(this.liveMel);
      }
    }

    this.buildTextures(n, this.liveDry, this.placeDryIn);

    this.loop = n(new T.Loop((time) => this.tick(time), "16n"));
  }

  private buildTextures(n: <N extends Disposable>(node: N) => N, live: ToneLib.Gain, out: ToneLib.Gain) {
    const T = this.T;
    const r = this.r;
    const pink = n(new T.Noise("pink").start());
    const brown = n(new T.Noise("brown").start());
    const layer = (source: ToneLib.ToneAudioNode, gain: number, ...chain: ToneLib.InputNode[]) => {
      if (gain <= 0.0005) return;
      source.chain(...chain, n(new T.Gain(gain)), out);
    };
    const weather = (source: ToneLib.ToneAudioNode, gain: number, ...chain: ToneLib.InputNode[]) => {
      source.chain(...chain, n(new T.Gain(gain)), live);
    };

    // Weather (live data)
    if (r.rain > 0 || r.mood.family === "Rain") weather(pink, 0.04 + r.rain * 0.14, n(new T.Filter(3200, "bandpass", -12)));
    if (r.wind > 0.2) weather(pink, r.wind * 0.1, n(new T.AutoFilter({ frequency: 0.04 + r.wind * 0.25, baseFrequency: 180, octaves: 4, depth: 0.9 }).start()));
    // Place: sea, city and nature sounds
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
    clearInterval(this.sampler);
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

    // Hold the 80/20 live-to-place balance while the full groove plays (not in intros or breakdowns).
    const balancing = g.beatless || (intro === 2 && !breakdown && !build);
    this.balancingNow = balancing;
    if (balancing) {
      if (pos === 0) this.balance(time);
    }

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
        this.trigger(this.lead, midiToHz(midi), length, time, velocity);
      }
    }

    // Culture guest: answers the melody in one bar out of four, using notes it favours from the song's own scale.
    if (intro >= 1 && bar % 4 === 3) {
      const phraseNotes = this.guest.sustained ? 2 : 4;
      const slot = this.guest.sustained ? pos % 8 === 0 : pos % 2 === 0 && chance(15) < 0.55;
      if (slot && this.guestNotes < phraseNotes) {
        this.guestNotes++;
        const favour = r.culture.favourDegrees;
        const midi = degreeToMidi(r.rootMidi + 12, r.scale, chordDegree + favour[Math.floor(chance(16) * favour.length)]);
        this.trigger(this.guest, midiToHz(midi), this.guest.sustained ? sixteenth * 7 : sixteenth * 2, time, 0.5 + chance(17) * 0.3);
      }
    } else if (pos === 0) {
      this.guestNotes = 0;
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

    // Culture accents: a light rhythmic signature on the place bus.
    if (intro >= 1 && !breakdown && hit(r.culture.accentPattern, pos)) {
      if (this.accentTone) {
        const pitch = degreeToMidi(r.rootMidi - 12, r.scale, r.culture.favourDegrees[Math.floor(chance(12) * r.culture.favourDegrees.length)]);
        const fixed = r.culture.accent === "clave" || r.culture.accent === "woodblock" || r.culture.accent === "bell";
        this.accentTone.triggerAttackRelease(fixed ? ACCENTS[r.culture.accent].note! : midiToHz(pitch), "16n", time, 0.45 + chance(13) * 0.4);
      }
      if (this.accentSlap && pos % 4 !== 0) this.accentSlap.triggerAttackRelease("32n", time + 0.001, 0.6);
    }

    // Brass-like stabs in dense cities.
    if (drumsOn && this.stab && (pos === 6 || pos === 14) && bar % 2 === 1 && chance(14) < 0.6) {
      const notes = chordMidi(r.rootMidi + 12, r.scale, chordDegree).map(midiToHz);
      this.stab.triggerAttackRelease(notes, sixteenth, time, 0.6);
    }
  }

  private guestNotes = 0;

  private trigger(voice: Voice, hz: number, length: number, time: number, velocity: number) {
    if (voice.synth instanceof this.T.PluckSynth) voice.synth.triggerAttack(hz, time);
    else voice.synth.triggerAttackRelease(hz, length, time, velocity);
  }

  debug() {
    return { trim: +this.placeTrim.toFixed(2), share: +this.share.toFixed(3) };
  }

  /** Sample every bus (mean square of the last 2048 samples) while the full groove plays. */
  private measure() {
    if (!this.balancingNow) return;
    for (const key of Object.keys(this.power) as (keyof typeof this.power)[]) {
      const wave = this.meters[key].getValue() as Float32Array;
      let sum = 0;
      for (let i = 0; i < wave.length; i++) sum += wave[i] * wave[i];
      this.power[key] += sum / wave.length;
    }
  }

  /** Once a bar, trim the place buses so they hold PLACE_SHARE of what reaches the speakers (all meters are pre-trim). */
  private balance(time: number) {
    const p = this.power;
    this.power = { liveMel: 0, liveDry: 0, placeMel: 0, placeDry: 0 };
    const live = p.liveMel + p.liveDry;
    const placeRaw = p.placeMel + p.placeDry;
    if (live < 1e-6 || placeRaw < 1e-9) return;
    const placeNow = placeRaw * this.placeTrim ** 2;
    this.share = placeNow / (live + placeNow);
    const wanted = Math.sqrt((PLACE_POWER_RATIO * live) / placeRaw);
    this.placeTrim = Math.min(10, Math.max(0.1, this.placeTrim * 0.5 + wanted * 0.5));
    this.placeMel.gain.rampTo(this.placeTrim, 0.3, time);
    this.placeDry.gain.rampTo(this.placeTrim, 0.3, time);
  }

  /** Dev check: hear only the live layers or only the place layers (the balance keeps running). */
  solo(which: "live" | "place" | null) {
    for (const node of this.muteNodes.live) node.gain.value = which === "place" ? 0 : 1;
    for (const node of this.muteNodes.place) node.gain.value = which === "live" ? 0 : 1;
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
        const probe = window as unknown as { __soundLevel?: () => number; __soundState?: () => object; __soundSolo?: (w: "live" | "place" | null) => void };
        probe.__soundSolo = (w) => this.scene?.solo(w);
        (probe as { __soundShare?: () => number }).__soundShare = () => this.scene?.share ?? -1;
        (probe as { __soundDebug?: () => object }).__soundDebug = () => this.scene?.debug() ?? {};
        probe.__soundLevel = () => meter.getValue() as number;
        // Mean square of the last 2048 samples at the speakers.
        const window2k = new T.Analyser("waveform", 2048);
        limiter.connect(window2k);
        (probe as { __soundPower?: () => number }).__soundPower = () => {
          const wave = window2k.getValue() as Float32Array;
          let sum = 0;
          for (let i = 0; i < wave.length; i++) sum += wave[i] * wave[i];
          return sum / wave.length;
        };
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
