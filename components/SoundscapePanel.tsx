"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { SoundscapeEngine } from "@/components/soundscape/engine";
import { createSoundRecipe } from "@/components/soundscape/recipe";
import type { WeatherInput } from "@/components/soundscape/recipe";
import type { City } from "@/components/planet/PixelPlanet";

type Weather = WeatherInput & { time: string };

type Props = {
  city: City;
  weather: Weather | null;
  generatedAt?: string;
  dataMessage?: string;
};

function formatTime(value: string | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  }).format(date);
}

export function SoundscapePanel({ city, weather, generatedAt, dataMessage }: Props) {
  const recipe = useMemo(() => createSoundRecipe(city.id, weather), [city.id, weather]);
  const engineRef = useRef<SoundscapeEngine | null>(null);
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);

  useEffect(() => () => {
    const engine = engineRef.current;
    engineRef.current = null;
    if (engine) void engine.stop();
  }, []);

  const togglePlayback = async () => {
    setAudioError(null);
    if (engineRef.current) {
      setBusy(true);
      const engine = engineRef.current;
      engineRef.current = null;
      await engine.stop();
      setPlaying(false);
      setBusy(false);
      return;
    }

    setBusy(true);
    const engine = new SoundscapeEngine(recipe);
    engineRef.current = engine;
    try {
      await engine.start();
      setPlaying(true);
    } catch (error) {
      engineRef.current = null;
      await engine.stop();
      setAudioError(error instanceof Error ? error.message : "Could not start audio.");
    } finally {
      setBusy(false);
    }
  };

  const observedAt = formatTime(weather?.time);
  const updatedAt = formatTime(generatedAt);

  return (
    <section
      aria-label={`Soundscape for ${city.name}`}
      className="w-full max-w-sm rounded-2xl border border-slate-700/80 bg-slate-950/85 p-4 text-slate-100 shadow-2xl backdrop-blur-xl sm:p-5"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-cyan-300/80">City soundscape</p>
          <h1 className="mt-1 truncate text-lg font-semibold tracking-tight">
            {city.name}<span className="font-normal text-slate-400">, {city.country}</span>
          </h1>
          <p className="mt-1 text-sm capitalize text-slate-300">
            {weather?.condition ?? "Weather unavailable"}
            {weather ? <span className="text-slate-500"> · </span> : null}
            <span className="text-cyan-100">{recipe.mood}</span>
          </p>
        </div>
        <div className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-cyan-400/25 bg-cyan-400/10 text-cyan-200" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5">
            <path d="M4 13h3l2-7 4 13 2-6h5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5" aria-label="Sound layers">
        {recipe.layers.map((layer) => (
          <span key={layer} className="rounded-full border border-slate-700/80 bg-slate-900/80 px-2.5 py-1 text-[10px] text-slate-300">
            {layer}
          </span>
        ))}
      </div>

      <div className="mt-4 flex items-center justify-between gap-3">
        <div className="text-[11px] leading-5 text-slate-400">
          <p>{recipe.tempo} BPM · {recipe.scale} · {Math.round(recipe.density * 100)}% activity</p>
          <p>
            {observedAt ? `Observed ${observedAt}` : "Using a neutral sound recipe"}
            {updatedAt ? ` · updated ${updatedAt}` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={togglePlayback}
          disabled={busy}
          aria-pressed={playing}
          className="inline-flex shrink-0 items-center gap-2 rounded-full bg-cyan-300 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-cyan-200 disabled:cursor-wait disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-200"
        >
          {playing ? (
            <>
              <span aria-hidden="true" className="flex h-3 w-3 items-center justify-center gap-0.5"><i className="h-3 w-1 rounded bg-current" /><i className="h-3 w-1 rounded bg-current" /></span>
              Stop
            </>
          ) : (
            <>
              <svg aria-hidden="true" viewBox="0 0 16 16" fill="currentColor" className="h-3 w-3"><path d="M4.5 2.8c0-.7.8-1.1 1.4-.7l7 5.2a.9.9 0 0 1 0 1.4l-7 5.2c-.6.4-1.4 0-1.4-.7V2.8Z" /></svg>
              Listen
            </>
          )}
        </button>
      </div>

      <p className="mt-3 min-h-4 text-[10px] text-slate-500" aria-live="polite">
        {audioError ?? dataMessage ?? "Weather-inspired, generated locally in your browser."}
      </p>
    </section>
  );
}
