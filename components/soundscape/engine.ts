import type * as ToneLib from "tone";
import { bandInstruments, SAMPLES, sampleFile, type DrumVoice, type Instrument } from "./bands";
import { Composer, type NoteEvent } from "./composer";
import type { MixLayerId, SoundRecipe } from "./recipe";

type Tone = typeof ToneLib;
type Disposable = { dispose(): unknown };

/** City switches cut over fast with a short fade, so two cities never overlap for more than a moment. */
const SWITCH_FADE_SECONDS = 0.35;
const STOP_FADE_SECONDS = 1.2;
const SAMPLE_BASE = "/samples/";

/** Decoded samples, kept across scenes so switching cities never downloads or decodes twice. */
const sampleCache = new Map<string, Promise<ToneLib.ToneAudioBuffer>>();

function loadSample(T: Tone, url: string): Promise<ToneLib.ToneAudioBuffer> {
  let p = sampleCache.get(url);
  if (!p) {
    p = T.ToneAudioBuffer.fromUrl(url);
    p.catch(() => sampleCache.delete(url)); // let a later play retry a failed download
    sampleCache.set(url, p);
  }
  return p;
}

/** Download (once) and decode every note of the instruments a recipe needs. */
async function loadInstruments(T: Tone, instruments: Instrument[]): Promise<Map<Instrument, Record<string, ToneLib.ToneAudioBuffer>>> {
  const out = new Map<Instrument, Record<string, ToneLib.ToneAudioBuffer>>();
  await Promise.all(
    instruments.map(async (inst) => {
      const s = SAMPLES[inst];
      const entries = await Promise.all(s.notes.map(async (note) => [note, await loadSample(T, `${SAMPLE_BASE}${s.folder}/${sampleFile(note)}`)] as const));
      out.set(inst, Object.fromEntries(entries));
    }),
  );
  return out;
}

type DrumPlayer = (time: number, vel: number) => void;

/**
 * Acoustic-style drums made from filtered noise and tuned membranes: soft kick, snare with a body, cross-stick,
 * closed and open hats, shaker. Kept quiet and dry so they sit under the instruments.
 */
function buildDrums(T: Tone, n: <N extends Disposable>(node: N) => N, out: ToneLib.InputNode): Record<DrumVoice, DrumPlayer> {
  const bus = n(new T.Gain(0.9)).connect(out);

  const kick = n(new T.MembraneSynth({ pitchDecay: 0.035, octaves: 3.5, oscillator: { type: "sine" }, envelope: { attack: 0.001, decay: 0.32, sustain: 0, release: 0.05 } }));
  kick.volume.value = -9;
  kick.chain(n(new T.Filter(2500, "lowpass")), bus);

  const snareNoise = n(new T.NoiseSynth({ noise: { type: "white" }, envelope: { attack: 0.001, decay: 0.15, sustain: 0 } }));
  snareNoise.volume.value = -20;
  snareNoise.chain(n(new T.Filter(1800, "highpass")), n(new T.Filter(9000, "lowpass")), bus);
  const snareBody = n(new T.MembraneSynth({ pitchDecay: 0.015, octaves: 1.5, envelope: { attack: 0.001, decay: 0.09, sustain: 0, release: 0.02 } }));
  snareBody.volume.value = -16;
  snareBody.connect(bus);

  const rim = n(new T.MembraneSynth({ pitchDecay: 0.006, octaves: 1.2, envelope: { attack: 0.001, decay: 0.045, sustain: 0, release: 0.01 } }));
  rim.volume.value = -20;
  rim.chain(n(new T.Filter(700, "highpass")), bus);

  const hatFilter = n(new T.Filter(8000, "highpass")).connect(bus);
  const hat = n(new T.NoiseSynth({ noise: { type: "white" }, envelope: { attack: 0.001, decay: 0.035, sustain: 0 } }));
  hat.volume.value = -27;
  hat.connect(hatFilter);
  const open = n(new T.NoiseSynth({ noise: { type: "white" }, envelope: { attack: 0.002, decay: 0.28, sustain: 0 } }));
  open.volume.value = -31;
  open.connect(hatFilter);

  const shaker = n(new T.NoiseSynth({ noise: { type: "white" }, envelope: { attack: 0.012, decay: 0.05, sustain: 0 } }));
  shaker.volume.value = -30;
  shaker.chain(n(new T.Filter({ frequency: 6000, type: "bandpass", Q: 0.8 })), bus);

  return {
    kick: (t, v) => kick.triggerAttackRelease("A0", 0.3, t, v),
    snare: (t, v) => {
      snareNoise.triggerAttackRelease(0.15, t, v);
      snareBody.triggerAttackRelease("G3", 0.08, t, v * 0.8);
    },
    rim: (t, v) => rim.triggerAttackRelease("E5", 0.04, t, v),
    hat: (t, v) => hat.triggerAttackRelease(0.035, t, v),
    open: (t, v) => open.triggerAttackRelease(0.28, t, v),
    shaker: (t, v) => shaker.triggerAttackRelease(0.05, t, v),
  };
}

/** One playable song: three recorded instruments, drums and weather textures, written bar by bar by the Composer. */
class Scene {
  private nodes: Disposable[] = [];
  private loop: ToneLib.Loop;
  private composer: Composer;
  private bar = 0;
  private disposed = false;
  private stopped = false;
  readonly output: ToneLib.Gain;
  private players: Record<"chords" | "bass" | "lead", ToneLib.Sampler>;
  private drums: Record<DrumVoice, DrumPlayer>;
  private tone: ToneLib.Filter;
  private layerGates = new Map<MixLayerId, ToneLib.Gain>();

  get cityId() {
    return this.r.cityId;
  }

  constructor(
    private readonly T: Tone,
    private readonly r: SoundRecipe,
    samples: Map<Instrument, Record<string, ToneLib.ToneAudioBuffer>>,
    destination: ToneLib.InputNode,
    mutedLayers: ReadonlySet<MixLayerId> = new Set(),
  ) {
    const n = <N extends Disposable>(node: N): N => {
      this.nodes.push(node);
      return node;
    };
    const gate = (id: MixLayerId) => {
      const g = n(new T.Gain(mutedLayers.has(id) ? 0 : 1));
      this.layerGates.set(id, g);
      return g;
    };
    const band = r.band;
    this.composer = new Composer(r);
    this.output = n(new T.Gain(0)).connect(destination);

    // Shared room, sized by the city's DNA and the weather (r.space). Chords and melody get some, bass and drums a touch.
    const roomy = r.space > 0.55;
    const reverb = n(new T.Reverb({ decay: 1.4 + r.space * 3.6, preDelay: 0.02, wet: 1 })).connect(this.output);
    const send = (amount: number) => n(new T.Gain(amount * (0.6 + r.space * 0.8))).connect(reverb);
    // Stereo width from the DNA: chords lean left, melody right, bass and drums stay in the middle
    const left = n(new T.Panner(-0.5 * r.width));
    const right = n(new T.Panner(0.45 * r.width));

    // Chords and melody: tone filter (brightness from sun and sky), air-quality saturation.
    this.tone = n(new T.Filter(2500 + r.brightness * 9000 - r.grit * 2000, "lowpass", -12));
    const music = n(new T.Gain(1));
    if (r.grit > 0.1) music.chain(n(new T.Distortion({ distortion: 0.1 + r.grit * 0.25, wet: 0.15 + r.grit * 0.35 })), this.tone);
    else music.connect(this.tone);
    this.tone.connect(this.output);
    this.tone.connect(send(roomy ? 0.3 : 0.18));

    const sampler = (inst: Instrument) => {
      const s = SAMPLES[inst];
      const smp = n(new T.Sampler({ urls: samples.get(inst)!, release: s.release }));
      smp.volume.value = s.volume;
      return smp;
    };

    const chords = sampler(band.chords);
    const chordsGate = gate("chords");
    if (band.drive) chords.chain(n(new T.Distortion({ distortion: 0.6, wet: 0.8 })), n(new T.Filter(3500, "lowpass")), chordsGate, left, music);
    else chords.chain(chordsGate, left, music);

    // Melody: a little echo on top, timed to the beat (dotted 8th).
    const lead = sampler(band.lead);
    const leadGate = gate("lead");
    lead.chain(leadGate, right, music);
    const echo = n(new T.FeedbackDelay({ delayTime: (60 / r.tempo) * 0.75, feedback: 0.22, wet: 1 }));
    leadGate.chain(n(new T.Gain(0.12 + r.wetness * 0.08)), echo, this.tone);

    // Bass stays dry and centred: no echo, almost no room, so the low end is tight.
    const bass = sampler(band.bass);
    const bassGate = gate("bass");
    bass.chain(n(new T.Filter(band.bass === "cello" ? 6000 : 2200, "lowpass")), bassGate, this.output);
    bassGate.connect(send(band.bass === "cello" ? 0.25 : 0.04));

    this.players = { chords, bass, lead };
    const drumsGate = gate("drums");
    const drumBus = n(new T.Gain(0.85 + r.energy * 0.15)).connect(drumsGate);
    drumsGate.connect(this.output);
    drumsGate.connect(send(0.06));
    this.drums = buildDrums(T, n, drumBus);

    // Weather textures from the live readings: rain and wind, quiet under the music.
    if (r.rain > 0 || r.mood.family === "Rain") {
      const rain = n(new T.Noise("pink").start());
      rain.chain(n(new T.Filter(5000, "lowpass")), n(new T.Filter(400, "highpass")), n(new T.Gain(0.012 + r.rain * 0.05)), gate("rain"), this.output);
    }
    if (r.wind > 0.2) {
      const wind = n(new T.Noise("brown").start());
      wind.chain(n(new T.AutoFilter({ frequency: 0.05 + r.wind * 0.15, baseFrequency: 200, octaves: 3, depth: 0.8 }).start()), n(new T.Gain(r.wind * 0.06)), gate("wind"), this.output);
    }
    // City textures from the DNA: the sea on the coast (slow swells), the hum of a dense city (low and steady)
    if (r.textures.sea > 0.05) {
      const sea = n(new T.Noise("pink").start());
      sea.chain(n(new T.AutoFilter({ frequency: 0.07, baseFrequency: 250, octaves: 2.5, depth: 0.9 }).start()), n(new T.Filter(2200, "lowpass")), n(new T.Gain(r.textures.sea * 0.035)), gate("sea"), this.output);
    }
    if (r.textures.hum > 0.05) {
      const hum = n(new T.Noise("brown").start());
      hum.chain(n(new T.Filter(160, "lowpass")), n(new T.Gain(r.textures.hum * 0.05)), gate("hum"), this.output);
    }

    // Write and schedule one bar ahead, so slow-speaking instruments can start early and still land on the beat.
    this.loop = n(new T.Loop((time) => this.onBar(time), "1m"));
  }

  start(atTransport: ToneLib.Unit.Time, skipIntro = false) {
    if (skipIntro) this.bar = 4;
    this.loop.start(atTransport);
  }

  /** Stop writing new bars (what is already scheduled plays out). */
  stopWriting() {
    this.stopped = true;
  }

  /** Leave: stop writing and looping, fade to silence and release every note still ringing at the end. */
  cut(seconds: number) {
    if (this.disposed) return;
    this.stopped = true;
    this.loop.stop();
    this.fade(0, seconds);
    const end = this.T.now() + seconds;
    for (const player of Object.values(this.players)) player.releaseAll(end);
  }

  fade(to: number, seconds: number) {
    this.output.gain.cancelScheduledValues(this.T.now());
    this.output.gain.rampTo(to, seconds);
  }

  /** Smoothly mute or unmute individual layers without clicking. */
  setMutedLayers(muted: ReadonlySet<MixLayerId>) {
    if (this.disposed) return;
    const now = this.T.now();
    for (const [id, gate] of this.layerGates) {
      gate.gain.cancelScheduledValues(now);
      gate.gain.rampTo(muted.has(id) ? 0 : 1, 0.12);
    }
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

  private first = true;

  private onBar(time: number) {
    if (this.disposed || this.stopped) return;
    const barSeconds = (60 / this.r.tempo) * 4;
    if (this.first) {
      // First callback: play this bar now and the next one ahead
      this.first = false;
      this.schedule(this.composer.bar(this.bar), time);
      this.bar++;
    }
    this.schedule(this.composer.bar(this.bar), time + barSeconds);
    this.bar++;
  }

  private schedule(events: NoteEvent[], barStart: number) {
    const T = this.T;
    const sixteenth = 60 / this.r.tempo / 4;
    const now = T.now();
    for (const e of events) {
      const at = barStart + e.step * sixteenth;
      if (e.part === "chords" || e.part === "bass" || e.part === "lead") {
        const inst = e.part === "chords" ? this.r.band.chords : e.part === "bass" ? this.r.band.bass : this.r.band.lead;
        const early = SAMPLES[inst].speak;
        const start = Math.max(now, at - early);
        const dur = e.dur * sixteenth + early;
        const player = this.players[e.part];
        const notes = e.stagger ? (e.stagger < 0 ? [...e.notes].reverse() : e.notes) : null;
        if (notes) {
          const gap = Math.abs(e.stagger!);
          notes.forEach((m, i) => player.triggerAttackRelease(T.Frequency(m, "midi").toNote(), dur - i * gap, start + i * gap, e.vel * (1 - i * 0.04)));
        } else {
          player.triggerAttackRelease(e.notes.map((m) => T.Frequency(m, "midi").toNote()), dur, start, e.vel);
        }
      } else {
        this.drums[e.part](Math.max(now, at), e.vel);
      }
    }
  }
}

type Listener = () => void;

/** "preview" is the quiet, distant hover sound; "full" is the selected city's soundtrack. */
export type Level = "preview" | "full";

const LEVELS: Record<Level, { gain: number; cutoff: number; ramp: number }> = {
  preview: { gain: 0.6, cutoff: 2600, ramp: 0.35 },
  full: { gain: 0.85, cutoff: 20000, ramp: 1.8 },
};

/** Changes that are worth switching songs for; anything else keeps the current scene. */
export function recipeSignature(r: SoundRecipe): string {
  return `${r.cityId}|${r.songSeed}|${r.mood.id}|${r.genre}|${r.tempo}|${r.grit.toFixed(1)}|${r.wetness.toFixed(1)}|${r.progression.join("")}|${r.traffic?.stopGo.toFixed(1) ?? "-"}|${r.tone?.title ?? ""}`;
}

/** The app's one sound engine. Tone.js loads on the first user gesture; city changes cut over with a short fade. */
class SoundEngine {
  private T: Tone | null = null;
  private master: ToneLib.Gain | null = null;
  private distance: ToneLib.Filter | null = null;
  private scene: Scene | null = null;
  private sceneSignature: string | null = null;
  private fadingOut = new Set<Scene>();
  private level: Level | null = null;
  private mutedLayers: ReadonlySet<MixLayerId> = new Set();
  private listeners = new Set<Listener>();
  private version = 0;

  /** True only for the full soundtrack (a hover preview is not "playing"). */
  isPlaying = () => this.level === "full";
  isUnlocked = () => this.module !== null && this.module.getContext().state === "running";
  getMutedLayers = () => this.mutedLayers;

  toggleLayer = (layer: MixLayerId) => {
    const next = new Set(this.mutedLayers);
    if (next.has(layer)) next.delete(layer);
    else next.add(layer);
    this.mutedLayers = next;
    this.scene?.setMutedLayers(next);
    this.emit();
  };

  resetMutedLayers = () => {
    if (this.mutedLayers.size === 0) return;
    this.mutedLayers = new Set();
    this.scene?.setMutedLayers(this.mutedLayers);
    this.emit();
  };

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
    const skipIntro = level === "preview";

    if (!(wasSounding && signature === this.sceneSignature)) {
      // Real instruments: fetch and decode their samples first (cached after the first time)
      const samples = await loadInstruments(T, bandInstruments(recipe.band));
      if (version !== this.version) return; // another city was chosen while loading
      const previous = this.scene;
      const sameCity = previous !== null && previous.cityId === recipe.cityId;
      if (!sameCity && this.mutedLayers.size > 0) this.mutedLayers = new Set();
      const scene = new Scene(T, recipe, samples, this.master!, this.mutedLayers);
      transport.swing = 0; // the composer swings every part itself
      this.scene = scene;
      this.sceneSignature = signature;
      // Anything still fading from an earlier change goes now, so at most two songs ever sound at once
      for (const old of this.fadingOut) old.dispose();
      this.fadingOut.clear();
      if (previous && wasSounding && sameCity) {
        // Same city, new hour or new conditions: evolve. The new song comes in on the next bar line while the old
        // one plays out the bar it has written; both share the city's home note, so the blend stays related.
        previous.stopWriting();
        transport.bpm.value = recipe.tempo;
        const barTicks = transport.PPQ * 4;
        scene.start(`${Math.ceil((transport.ticks + 1) / barTicks) * barTicks}i`, true);
        const bar = (60 / recipe.tempo) * 4;
        scene.fade(1, bar);
        previous.fade(0, bar * 1.5);
        this.fadingOut.add(previous);
        window.setTimeout(() => {
          previous.dispose();
          this.fadingOut.delete(previous);
        }, (bar * 1.5 + 0.3) * 1000);
      } else if (previous && wasSounding) {
        // Another city: switch on the spot with a short fade, so two cities never play over each other
        previous.cut(SWITCH_FADE_SECONDS);
        this.fadingOut.add(previous);
        window.setTimeout(() => {
          previous.dispose();
          this.fadingOut.delete(previous);
        }, (SWITCH_FADE_SECONDS + 0.2) * 1000);
        transport.stop();
        transport.cancel();
        transport.position = 0;
        transport.bpm.value = recipe.tempo;
        scene.start(0, true); // music is already playing: come in with the full band, no second intro
        scene.fade(1, SWITCH_FADE_SECONDS);
        transport.start("+0.05");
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
  if (!engine) {
    // Only one engine may make sound per page. A hot reload in development re-runs this module and would
    // otherwise leave the previous engine playing underneath the new one, so silence it first.
    const host = globalThis as { __soundEngine?: { stop?: () => Promise<void> } };
    void host.__soundEngine?.stop?.().catch(() => undefined);
    engine = new SoundEngine();
    host.__soundEngine = engine;
  }
  return engine;
}
