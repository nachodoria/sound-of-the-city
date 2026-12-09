import type { SoundRecipe, SoundScale } from "./recipe";

const SCALE_INTERVALS: Record<SoundScale, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  pentatonic: [0, 2, 4, 7, 9],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
};

const midiToFrequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

function seededValue(seed: number, step: number): number {
  let value = (seed ^ Math.imul(step + 1, 0x9e3779b1)) >>> 0;
  value = Math.imul(value ^ (value >>> 16), 0x21f0aaad);
  value = Math.imul(value ^ (value >>> 15), 0x735a2d97);
  value ^= value >>> 15;
  return (value >>> 0) / 4294967296;
}

/** A small browser-native synth: a sustained chord, sparse plucks, and a weather texture. */
export class SoundscapeEngine {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private timer: number | null = null;
  private step = 0;
  private recipe: SoundRecipe;
  private noiseSource: AudioBufferSourceNode | null = null;
  private noiseGain: GainNode | null = null;

  constructor(recipe: SoundRecipe) {
    this.recipe = recipe;
  }

  async start(): Promise<void> {
    if (typeof window === "undefined") throw new Error("Audio playback is only available in a browser.");
    const AudioContextConstructor = window.AudioContext;
    if (!AudioContextConstructor) throw new Error("This browser does not support Web Audio.");

    const context = new AudioContextConstructor();
    const master = context.createGain();
    master.gain.value = 0.0001;
    master.connect(context.destination);
    this.context = context;
    this.master = master;

    await context.resume();
    this.startDrone();
    this.startWeatherTexture();
    master.gain.setTargetAtTime(0.16, context.currentTime, 0.8);
    this.playStep();
    this.timer = window.setInterval(() => this.playStep(), (60_000 / this.recipe.tempo) * 0.5);
  }

  async stop(): Promise<void> {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    const context = this.context;
    const master = this.master;
    this.context = null;
    this.master = null;
    this.noiseSource = null;
    this.noiseGain = null;
    if (!context) return;

    if (master) {
      master.gain.cancelScheduledValues(context.currentTime);
      master.gain.setTargetAtTime(0.0001, context.currentTime, 0.12);
    }
    await new Promise<void>((resolve) => window.setTimeout(resolve, 450));
    await context.close().catch(() => undefined);
  }

  private startDrone(): void {
    const context = this.context;
    const master = this.master;
    if (!context || !master) return;

    const intervals = SCALE_INTERVALS[this.recipe.scale];
    const chord = [0, intervals[2] ?? 3, intervals[4] ?? 7];
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 400 + this.recipe.brightness * 3_000;
    filter.connect(master);

    chord.forEach((interval, index) => {
      const oscillator = context.createOscillator();
      const voiceGain = context.createGain();
      oscillator.type = index === 0 ? "triangle" : "sine";
      oscillator.frequency.value = midiToFrequency(this.recipe.rootMidi + interval + (index === 2 ? 12 : 0));
      oscillator.detune.value = index === 1 ? -5 : index === 2 ? 4 : 0;
      voiceGain.gain.value = index === 0 ? 0.055 : 0.032;
      oscillator.connect(voiceGain);
      voiceGain.connect(filter);
      oscillator.start();
    });
  }

  private startWeatherTexture(): void {
    const context = this.context;
    const master = this.master;
    if (!context || !master) return;

    const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (seededValue(this.recipe.seed, i) * 2 - 1) * 0.35;
    }

    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    source.buffer = buffer;
    source.loop = true;
    filter.type = "lowpass";
    filter.frequency.value = 350 + this.recipe.brightness * 2_500;
    gain.gain.value = 0.025 * Math.max(this.recipe.rain, this.recipe.wind * 0.35);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start();
    this.noiseSource = source;
    this.noiseGain = gain;
  }

  private playStep(): void {
    const context = this.context;
    const master = this.master;
    if (!context || !master) return;

    const currentStep = this.step++;
    const probability = this.recipe.density * (currentStep % 4 === 0 ? 1 : 0.62);
    if (seededValue(this.recipe.seed, currentStep + 50_000) > probability) return;

    const intervals = SCALE_INTERVALS[this.recipe.scale];
    const noteIndex = Math.floor(seededValue(this.recipe.seed, currentStep + 100_000) * intervals.length);
    const octave = seededValue(this.recipe.seed, currentStep + 150_000) > 0.72 ? 12 : 0;
    const note = this.recipe.rootMidi + intervals[noteIndex] + octave;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    const tone = context.createBiquadFilter();
    const now = context.currentTime;

    oscillator.type = "sine";
    oscillator.frequency.value = midiToFrequency(note);
    tone.type = "lowpass";
    tone.frequency.value = 700 + this.recipe.brightness * 4_000;
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.linearRampToValueAtTime(0.09, now + 0.025);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + 1.1 + (1 - this.recipe.density) * 0.8);
    oscillator.connect(tone);
    tone.connect(envelope);
    envelope.connect(master);
    oscillator.start(now);
    oscillator.stop(now + 2.2);
    oscillator.onended = () => {
      oscillator.disconnect();
      tone.disconnect();
      envelope.disconnect();
    };
  }
}
