"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { City } from "@/components/planet/types";
import { PLACE_SHARE } from "@/components/soundscape/cultures";
import { getSoundEngine, recipeSignature } from "@/components/soundscape/engine";
import { createSoundRecipe, type AirInput, type WeatherInput } from "@/components/soundscape/recipe";

type Weather = WeatherInput & { time: string };

type Props = {
  city: City;
  weather: Weather | null;
  air: AirInput | null;
  generatedAt?: string;
  dataMessage?: string;
};

const METER_SEGMENTS = 10;

function formatUtc(value: string | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit", timeZone: "UTC", timeZoneName: "short" }).format(date);
}

/** Re-render once a minute so local-time moods (rush hour, golden hour) stay current. */
function useMinuteClock(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

function Meter({ label, value }: { label: string; value: number }) {
  const lit = Math.round(Math.min(1, Math.max(0, value)) * METER_SEGMENTS);
  return (
    <div className="flex items-center gap-2" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
      <span className="w-[4.5rem] shrink-0 text-[11px] text-slate-400">{label}</span>
      <span className="flex flex-1 gap-[3px]" aria-hidden="true">
        {Array.from({ length: METER_SEGMENTS }, (_, i) => (
          <i key={i} className={`h-2.5 flex-1 ${i < lit ? "bg-cyan-300" : "bg-slate-800"}`} style={i < lit ? { opacity: 0.45 + (i / METER_SEGMENTS) * 0.55 } : undefined} />
        ))}
      </span>
    </div>
  );
}

export function SoundscapePanel({ city, weather, air, generatedAt, dataMessage }: Props) {
  const engine = getSoundEngine();
  const playing = useSyncExternalStore(engine.subscribe, engine.isPlaying, () => false);
  const now = useMinuteClock();
  const [busy, setBusy] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);

  const recipe = useMemo(() => createSoundRecipe(city, weather, air, now), [city, weather, air, now]);

  // Selecting a city turns its music up to full (from the hover preview, if one was playing).
  // After that, only real changes in the music crossfade, and a Stop is respected until the city changes.
  const signature = recipeSignature(recipe);
  const startedFor = useRef<string | null>(null);
  useEffect(() => {
    if (startedFor.current !== recipe.cityId) {
      startedFor.current = recipe.cityId;
      void engine.play(recipe, "full").catch((error: unknown) => {
        setAudioError(error instanceof Error ? error.message : "Audio could not start in this browser.");
      });
    } else if (engine.isPlaying()) {
      void engine.play(recipe, "full").catch(() => undefined);
    }
    // recipe is captured through signature on purpose
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  const togglePlayback = async () => {
    setAudioError(null);
    setBusy(true);
    try {
      if (playing) await engine.stop();
      else await engine.play(recipe);
    } catch (error) {
      setAudioError(error instanceof Error ? error.message : "Audio could not start in this browser.");
    } finally {
      setBusy(false);
    }
  };

  const observedAt = formatUtc(weather?.time);
  const updatedAt = formatUtc(generatedAt);
  const { biomeProfile, density } = recipe;

  return (
    <section
      aria-label={`Soundscape for ${city.name}`}
      className="max-h-[calc(100dvh-6rem)] w-full overflow-y-auto rounded-2xl border border-slate-700/80 bg-slate-950/90 p-4 text-slate-100 shadow-2xl backdrop-blur-xl sm:w-[23rem] sm:p-5"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h1 className="truncate text-sm font-semibold text-slate-200">
          {city.name}
          <span className="font-normal text-slate-500">, {city.country}</span>
        </h1>
        <span className="shrink-0 text-[11px] tabular-nums text-slate-400">{recipe.localTime} local</span>
      </div>

      <p className="mt-3 text-[28px] font-semibold leading-none tracking-tight text-cyan-100">{recipe.mood.name}</p>
      <p className="mt-2 text-xs text-slate-300">
        {recipe.mood.style}
        <span className="text-slate-500"> / </span>
        <span className="tabular-nums">{recipe.tempo} BPM</span>
        <span className="text-slate-500"> / </span>
        <span title={recipe.key.name}>
          {recipe.key.camelot} {recipe.key.name}
        </span>
      </p>

      <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
        <span className="rounded-md bg-rose-400/15 px-2 py-1 text-rose-200">{recipe.culture.signature?.label ?? recipe.culture.label}</span>
        <span className="rounded-md bg-emerald-400/15 px-2 py-1 text-emerald-200" title={biomeProfile.description}>
          {biomeProfile.label}
        </span>
        <span className="rounded-md bg-amber-300/15 px-2 py-1 text-amber-100">{density.label}</span>
        {recipe.coastal ? <span className="rounded-md bg-sky-400/15 px-2 py-1 text-sky-200">Coastal</span> : null}
        <span className="rounded-md bg-slate-800 px-2 py-1 text-slate-300">{weather?.condition ?? "No live weather"}</span>
      </div>

      <div className="mt-4 space-y-1.5">
        <Meter label="Energy" value={recipe.energy} />
        <Meter label="Brightness" value={recipe.brightness} />
        <Meter label="Grit" value={recipe.grit} />
        <Meter label="Wetness" value={recipe.wetness} />
        <Meter label="Crowd" value={recipe.crowd} />
      </div>

      <div className="mt-4 border-t border-slate-800 pt-3">
        <p className="text-[11px] font-medium text-slate-400">Why it sounds like this</p>
        <div className="mt-2 flex h-1.5 overflow-hidden rounded-full" aria-hidden="true">
          <i className="bg-cyan-300" style={{ width: `${(1 - PLACE_SHARE) * 100}%` }} />
          <i className="bg-amber-300/70" style={{ width: `${PLACE_SHARE * 100}%` }} />
        </div>
        <p className="mt-2 text-[11px] text-cyan-200">Live conditions · {Math.round((1 - PLACE_SHARE) * 100)}%</p>
        <ul className="mt-1 space-y-1 text-xs text-slate-200">
          {recipe.reasons.live.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
        <p className="mt-2 text-[11px] text-amber-200">The place · {Math.round(PLACE_SHARE * 100)}%</p>
        <ul className="mt-1 space-y-1 text-xs text-slate-400">
          {recipe.reasons.place.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
        <p className="mt-2 text-[11px] text-slate-500">Playing: {recipe.layers.join(", ")}</p>
      </div>

      <div className="mt-4 flex items-center justify-between gap-3">
        <p className="text-[11px] leading-4 text-slate-500">
          {observedAt ? `Observed ${observedAt}` : "No live observation"}
          {updatedAt ? <><br />Feed updated {updatedAt}</> : null}
        </p>
        <button
          type="button"
          onClick={togglePlayback}
          disabled={busy}
          aria-pressed={playing}
          className="inline-flex shrink-0 items-center gap-2 rounded-full bg-cyan-300 px-5 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-cyan-200 disabled:cursor-wait disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-200"
        >
          {busy && !playing ? "Loading sounds…" : playing ? "Stop" : "Listen"}
        </button>
      </div>

      <p className="mt-2 min-h-4 text-[11px] text-slate-500" aria-live="polite">
        {audioError ?? dataMessage ?? "Generated live in your browser from this city's conditions."}
      </p>
    </section>
  );
}
