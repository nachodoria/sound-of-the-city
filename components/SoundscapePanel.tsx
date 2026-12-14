"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { City } from "@/components/planet/types";
import { getSoundEngine, recipeSignature } from "@/components/soundscape/engine";
import { GENRES, SAMPLES, type Instrument } from "@/components/soundscape/bands";
import { createSoundRecipe, type AirInput, type TrafficInput, type WeatherInput } from "@/components/soundscape/recipe";

type Weather = WeatherInput & { time: string };

type Props = {
  city: City;
  weather: Weather | null;
  air: AirInput | null;
  traffic: TrafficInput | null;
  generatedAt?: string;
  dataMessage?: string;
};

type MeterProps = { label: string; value: number };

type MixPart = { instrument: Instrument; label: string; roles: string[] };

const METER_SEGMENTS = 10;

function formatUtc(value: string | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit", timeZone: "UTC", timeZoneName: "short" }).format(date);
}

function airQualityLabel(value: number): string {
  if (value <= 50) return "Good";
  if (value <= 100) return "Moderate";
  if (value <= 150) return "Sensitive groups";
  if (value <= 200) return "Unhealthy";
  if (value <= 300) return "Very unhealthy";
  return "Hazardous";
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

function Meter({ label, value }: MeterProps) {
  const lit = Math.round(Math.min(1, Math.max(0, value)) * METER_SEGMENTS);
  return (
    <div className="flex items-center gap-2" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
      <span className="w-[4.5rem] shrink-0 font-terminal text-lg leading-5 text-slate-300">{label}</span>
      <span className="flex flex-1 gap-[3px]" aria-hidden="true">
        {Array.from({ length: METER_SEGMENTS }, (_, i) => (
          <i key={i} className={`h-2.5 flex-1 ${i < lit ? "bg-cyan-300" : "bg-slate-800"}`} style={i < lit ? { opacity: 0.45 + (i / METER_SEGMENTS) * 0.55 } : undefined} />
        ))}
      </span>
    </div>
  );
}

function SummaryMetric({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="pixel-tile min-w-0 bg-[#0a1622] px-2.5 py-2">
      <p className="font-display text-[9px] leading-4 text-cyan-200">{label}</p>
      <p className="mt-1 truncate font-terminal text-2xl leading-6 tabular-nums text-slate-50">{value}</p>
      <p className="mt-0.5 min-h-5 font-terminal text-base leading-5 text-slate-300">{detail}</p>
    </div>
  );
}

export function SoundscapePanel({ city, weather, air, traffic, generatedAt, dataMessage }: Props) {
  const engine = getSoundEngine();
  const playing = useSyncExternalStore(engine.subscribe, engine.isPlaying, () => false);
  const now = useMinuteClock();
  const [busy, setBusy] = useState(false);
  const [starting, setStarting] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<"overview" | "playing">("overview");

  const recipe = useMemo(() => createSoundRecipe(city, weather, air, traffic, now), [city, weather, air, traffic, now]);

  // Selecting a city starts its mix; while it is playing, live changes crossfade into the new recipe.
  const signature = recipeSignature(recipe);
  const startedFor = useRef<string | null>(null);
  const autoStarting = useRef(false);
  const playRequest = useRef(0);
  useEffect(() => {
    const isNewCity = startedFor.current !== recipe.cityId;
    if (!isNewCity && !engine.isPlaying() && !autoStarting.current) return;

    startedFor.current = recipe.cityId;
    autoStarting.current = true;
    const request = ++playRequest.current;
    setStarting(true);
    setAudioError(null);

    void engine.play(recipe, "full").catch((error: unknown) => {
      if (playRequest.current === request) {
        setAudioError(error instanceof Error ? error.message : "Audio could not start in this browser.");
      }
    }).finally(() => {
      if (playRequest.current === request) {
        autoStarting.current = false;
        setStarting(false);
      }
    });

    return () => {
      if (playRequest.current === request) playRequest.current += 1;
    };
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

  const mixParts = useMemo(() => {
    const roles: Array<{ instrument: Instrument; role: string }> = [
      { instrument: recipe.band.chords, role: "Chords" },
      { instrument: recipe.band.bass, role: "Bassline" },
      { instrument: recipe.band.lead, role: "Melody" },
    ];
    const parts = new Map<Instrument, MixPart>();
    for (const { instrument, role } of roles) {
      const part = parts.get(instrument) ?? { instrument, label: SAMPLES[instrument].label, roles: [] };
      part.roles.push(role);
      parts.set(instrument, part);
    }
    return [...parts.values()];
  }, [recipe.band]);

  const observedAt = formatUtc(weather?.time);
  const updatedAt = formatUtc(generatedAt);
  const hasAqi = typeof air?.usAqi === "number" && Number.isFinite(air.usAqi);
  const playbackPending = busy || starting;
  const playbackStatus = audioError ? "Unavailable" : playbackPending ? "Starting" : playing ? "Playing" : "Stopped";
  const playbackStatusStyle = audioError
    ? "border-rose-400/30 bg-rose-400/10 text-rose-200"
    : playing
      ? "border-emerald-300/30 bg-emerald-300/10 text-emerald-200"
      : playbackPending
        ? "border-amber-300/30 bg-amber-300/10 text-amber-100"
        : "border-slate-600 bg-slate-800/80 text-slate-300";

  return (
    <div className="w-full">
      <div role="group" aria-label="City panel views" className="pixel-panel mx-auto mb-3 grid w-full max-w-[42rem] grid-cols-2 gap-1 bg-[#07111c] p-1 lg:hidden">
        <button
          type="button"
          aria-pressed={mobileView === "overview"}
          onClick={() => setMobileView("overview")}
          className={`min-h-12 px-3 font-display text-[9px] leading-4 uppercase tracking-wide transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-200 motion-reduce:transition-none ${mobileView === "overview" ? "bg-cyan-300 text-slate-950" : "text-slate-300 hover:bg-slate-800 hover:text-slate-50"}`}
        >
          Overview
        </button>
        <button
          type="button"
          aria-pressed={mobileView === "playing"}
          onClick={() => setMobileView("playing")}
          className={`min-h-12 px-3 font-display text-[9px] leading-4 uppercase tracking-wide transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-200 motion-reduce:transition-none ${mobileView === "playing" ? "bg-cyan-300 text-slate-950" : "text-slate-300 hover:bg-slate-800 hover:text-slate-50"}`}
        >
          Now playing
        </button>
      </div>

      <div className="grid gap-3 lg:flex lg:items-end lg:justify-between lg:gap-8">
        <section
          aria-labelledby="city-summary-title"
          className={`${mobileView === "overview" ? "block" : "hidden"} pixel-panel mx-auto max-h-[calc(100dvh-10rem)] w-full max-w-[42rem] min-w-0 overflow-y-auto overscroll-contain bg-[#07111c] p-4 text-slate-100 sm:p-5 lg:mx-0 lg:block lg:w-[22rem] lg:shrink-0 lg:max-h-[calc(100dvh-3rem)]`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-display text-[9px] leading-5 text-cyan-300">CITY SUMMARY</p>
              <h1 id="city-summary-title" className="mt-1 truncate font-terminal text-2xl leading-7 text-slate-100">
                {city.name}<span className="font-normal text-slate-400">, {city.country}</span>
              </h1>
            </div>
            <p className="shrink-0 text-right font-terminal text-lg leading-5 tabular-nums text-slate-300">
              <span className="block text-xl text-slate-100">{recipe.localTime}</span>
              <span className="text-base text-slate-400">local time</span>
            </p>
          </div>

          <div className="mt-4">
            <p className="font-display text-[9px] leading-5 text-slate-300">THE CITY SOUNDS LIKE</p>
            <p className="mt-1 font-terminal text-4xl leading-9 tracking-tight text-cyan-100">{recipe.mood.name}</p>
            <p className="mt-1 font-terminal text-lg leading-6 text-slate-200">
              {recipe.genreLabel}<span className="px-1.5 text-slate-600">·</span>
              <span className="tabular-nums">{recipe.tempo} BPM</span><span className="px-1.5 text-slate-600">·</span>
              <span title={recipe.key.name}>{recipe.key.camelot}</span>
            </p>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            <SummaryMetric
              label="Weather"
              value={weather ? `${Math.round(weather.temperatureC)}°C` : "—"}
              detail={weather ? weather.condition : "No current reading"}
            />
            <SummaryMetric
              label="Air quality"
              value={hasAqi ? String(Math.round(air!.usAqi!)) : "—"}
              detail={hasAqi ? `US AQI · ${airQualityLabel(air!.usAqi!)}` : "No current reading"}
            />
            <SummaryMetric
              label="Traffic"
              value={recipe.traffic ? `${Math.round(recipe.traffic.congestion * 100)}%` : "—"}
              detail={recipe.traffic ? "roads congested" : "No current reading"}
            />
          </div>

          <p className="mt-3 font-terminal text-lg leading-5 text-slate-300" aria-live="polite">
            {dataMessage ?? "Live local conditions shape this city's sound."}
          </p>

          <div className="mt-3 border-t-2 border-dashed border-slate-700 pt-2.5 font-terminal text-base leading-5 text-slate-400">
            <p>{observedAt ? `Weather observed ${observedAt}` : "Weather observation time unavailable"}</p>
            {updatedAt && <p>Data feed updated {updatedAt}</p>}
          </div>

          <details className="pixel-disclosure group mt-4 bg-[#091827]">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 bg-[#10263a] px-3 py-2 text-sm text-cyan-100 transition-colors hover:bg-[#16344b] focus-visible:outline-none motion-reduce:transition-none">
              <span>
                <span className="block font-display text-[9px] leading-5">SOUND DETAILS</span>
                <span className="mt-1 block font-terminal text-lg leading-5 text-slate-200">Meters and why this mix was made</span>
              </span>
              <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center border-2 border-cyan-300/70 bg-[#07111c] text-cyan-100">
                <svg viewBox="0 0 16 16" fill="none" className="h-4 w-4 transition-transform group-open:rotate-180 motion-reduce:transition-none">
                  <path d="m3 6 5 5 5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="square" strokeLinejoin="miter" />
                </svg>
              </span>
            </summary>
            <div className="space-y-3 border-t-2 border-dashed border-slate-700 px-3 py-3">
              <div className="space-y-2">
                {recipe.traffic && <Meter label="Traffic" value={recipe.traffic.congestion} />}
                <Meter label="Energy" value={recipe.energy} />
                <Meter label="Brightness" value={recipe.brightness} />
                <Meter label="Grit" value={recipe.grit} />
                <Meter label="Wetness" value={recipe.wetness} />
              </div>
              <div>
                <p className="font-display text-[9px] leading-5 text-slate-200">WHY THIS MIX</p>
                <ul className="mt-1.5 space-y-1 font-terminal text-lg leading-5 text-slate-100">
                  {recipe.reasons.map((reason) => <li key={reason}>{reason}</li>)}
                </ul>
              </div>
            </div>
          </details>
        </section>

        <section
          aria-labelledby="now-playing-title"
          className={`${mobileView === "playing" ? "block" : "hidden"} pixel-panel mx-auto max-h-[calc(100dvh-10rem)] w-full max-w-[42rem] min-w-0 overflow-y-auto overscroll-contain bg-[#07111c] p-4 text-slate-100 sm:p-5 lg:mx-0 lg:block lg:w-[20rem] lg:shrink-0 lg:max-h-[calc(100dvh-3rem)]`}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-display text-[9px] leading-5 text-cyan-300">NOW PLAYING</p>
              <h2 id="now-playing-title" className="mt-1 font-terminal text-2xl leading-7 text-slate-100">City mix</h2>
            </div>
            <span className={`inline-flex shrink-0 items-center gap-1.5 border-2 px-2 py-1 font-terminal text-lg leading-5 uppercase ${playbackStatusStyle}`} aria-live="polite">
              <span aria-hidden="true" className={`h-2 w-2 ${audioError ? "bg-rose-300" : playbackPending ? "bg-amber-200" : playing ? "bg-emerald-200" : "bg-slate-400"}`} />
              {playbackStatus}
            </span>
          </div>

          <p className="mt-3 font-terminal text-lg leading-5 text-slate-300">{playing ? "Instruments in the current arrangement" : "Instruments in this city's arrangement"}</p>
          <ul className="mt-2 divide-y-2 divide-dashed divide-slate-800" aria-label="Instruments and parts in this city's mix">
            {mixParts.map((part) => (
              <li key={part.instrument} className="flex items-center justify-between gap-3 py-2.5">
                <span className="font-terminal text-2xl capitalize text-slate-50">{part.label}</span>
                <span className="text-right font-terminal text-lg leading-5 text-slate-300">{part.roles.join(" · ")}</span>
              </li>
            ))}
            {GENRES[recipe.band.genre].drums && (
              <li className="flex items-center justify-between gap-3 py-2.5">
                <span className="font-terminal text-2xl text-slate-50">Drums</span>
                <span className="text-right font-terminal text-lg leading-5 text-slate-300">Rhythm</span>
              </li>
            )}
            {(recipe.rain > 0 || recipe.mood.family === "Rain") && (
              <li className="flex items-center justify-between gap-3 py-2.5">
                <span className="font-terminal text-2xl text-slate-50">Rain ambience</span>
                <span className="text-right font-terminal text-lg leading-5 text-slate-300">Weather texture</span>
              </li>
            )}
            {recipe.wind > 0.2 && (
              <li className="flex items-center justify-between gap-3 py-2.5">
                <span className="font-terminal text-2xl text-slate-50">Wind ambience</span>
                <span className="text-right font-terminal text-lg leading-5 text-slate-300">Weather texture</span>
              </li>
            )}
          </ul>

          {audioError && <p className="mt-2 font-terminal text-lg leading-5 text-rose-200" role="alert">{audioError}</p>}
          <p className="mt-2 min-h-5 font-terminal text-lg leading-5 text-slate-300" aria-live="polite">
            {playbackPending ? "Preparing this city's sound…" : audioError ? "Try again after checking your browser's audio settings." : playing ? "Live conditions shape the mix as they change." : "Ready when you are. Start this city's mix to listen."}
          </p>

          <div className="mt-4 border-t border-slate-800 pt-3">
            <button
              type="button"
              onClick={togglePlayback}
              disabled={playbackPending}
              aria-pressed={playing}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 border-2 border-cyan-100 bg-cyan-300 px-4 py-2.5 font-display text-[9px] leading-5 uppercase tracking-wide text-slate-950 shadow-[4px_4px_0_#030914] transition-colors hover:bg-cyan-200 active:bg-cyan-100 disabled:cursor-wait disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-200 motion-reduce:transition-none"
            >
              {playbackPending ? "Starting…" : playing ? "Stop listening" : "Listen to this city"}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
