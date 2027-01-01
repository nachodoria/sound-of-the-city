"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { City } from "@/components/planet/types";
import { getSoundEngine, recipeSignature } from "@/components/soundscape/engine";
import { GENRES, SAMPLES, type Instrument } from "@/components/soundscape/bands";
import { createSoundRecipe, type AirInput, type TrafficInput, type WeatherInput } from "@/components/soundscape/recipe";
import type { ToneCity } from "@/components/soundscape/tone";
import { WhyItSounds } from "@/components/WhyItSounds";
import { toggleSavedCity, useSavedCities } from "@/components/listeningRouteStore";

type Weather = WeatherInput & { time: string };

type Props = {
  city: City;
  weather: Weather | null;
  air: AirInput | null;
  traffic: TrafficInput | null;
  generatedAt?: string;
  dataMessage?: string;
  /** Today's Tone for this city, when it is one of the day's two */
  tone?: ToneCity | null;
};

type MixPart = { instrument: Instrument; label: string; roles: string[] };

/** "12 min ago", "3 h ago": the feed is hourly, so relative time reads better than a UTC clock. */
function formatAge(value: string | undefined, now: Date): string | null {
  if (!value) return null;
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) return null;
  const minutes = Math.max(0, Math.round((now.getTime() - time) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  return `${Math.round(minutes / 60)} h ago`;
}

function airQualityLabel(value: number): string {
  if (value <= 50) return "Good";
  if (value <= 100) return "Moderate";
  if (value <= 150) return "Unhealthy for sensitive groups";
  if (value <= 200) return "Unhealthy";
  if (value <= 300) return "Very unhealthy";
  return "Hazardous";
}

function sentenceCase(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/** "piano, bass and drums" */
function listJoin(items: string[]): string {
  if (items.length < 2) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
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

/** One live reading: a big number and what it means. Missing data says so plainly instead of showing a dash. */
function Reading({ label, value, detail }: { label: string; value: string | null; detail: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-small text-muted">{label}</dt>
      <dd className={`mt-1 tabular-nums ${value ? "text-lead font-semibold text-text" : "text-small text-muted"}`}>{value ?? "No data here"}</dd>
      {value && <dd className="text-small text-muted">{detail}</dd>}
    </div>
  );
}

/** Today's Tone: what the daily Bedrock agent wrote for this city. Only the day's two cities have one. */
function ToneNote({ tone }: { tone: ToneCity }) {
  return (
    <section aria-labelledby="tone-title" className="mt-5 border-t border-line pt-4">
      <h2 id="tone-title" className="text-small text-muted">Today&apos;s Tone</h2>
      <p className="mt-1 font-pixel text-lead text-balance text-text">{tone.title}</p>
      <p className="mt-1 max-w-[60ch] text-small text-text">{tone.note}</p>
      {tone.evidence.length > 0 && (
        <ul className="mt-2 space-y-1 text-small text-muted" aria-label="What today's Tone is based on">
          {tone.evidence.map((fact) => (
            <li key={fact} className="flex gap-2"><span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 bg-muted" />{fact}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

function PlayIcon({ playing }: { playing: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4" fill="currentColor" shapeRendering="crispEdges">
      {playing ? <rect x="3" y="3" width="10" height="10" /> : <path d="M4 2h2v1h2v1h2v1h2v1h2v4h-2v1h-2v1H8v1H6v1H4z" />}
    </svg>
  );
}

function StarIcon({ filled }: { filled: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4" fill="currentColor" shapeRendering="crispEdges">
      {filled ? (
        <path d="M6 1h4v3h3v2h2v3h-2v2h-2v2H9v2H7v-2H5v-2H3V9H1V6h2V4h3z" />
      ) : (
        <path d="M6 1h4v3h3v2h2v3h-2v2h-2v2H9v2H7v-2H5v-2H3V9H1V6h2V4h3zm1 2v3H4v2H3v1h2v2h2v2h2v-2h2V9h2V8h-2V6H9V3z" />
      )}
    </svg>
  );
}

export function SoundscapePanel({ city, weather, air, traffic, generatedAt, dataMessage, tone }: Props) {
  const engine = getSoundEngine();
  const playing = useSyncExternalStore(engine.subscribe, engine.isPlaying, () => false);
  const savedCityIds = useSavedCities();
  const isSaved = savedCityIds.includes(city.id);
  const now = useMinuteClock();
  const [busy, setBusy] = useState(false);
  const [starting, setStarting] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  // Phones show a short sheet (city, mood, play); the rest opens on request. Desktop always shows everything.
  const [expanded, setExpanded] = useState(false);

  // Today's Tone comes from tone.json (written once a day); other cities play their own song
  const direction = tone?.cityId === city.id ? tone : null;
  const recipe = useMemo(
    () => createSoundRecipe(city, weather, air, traffic, now, { direction }),
    [city, weather, air, traffic, now, direction],
  );

  // Selecting a city starts its mix; while it is playing, live changes switch to the new recipe.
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

  const observedAge = formatAge(weather?.time, now);
  const updatedAge = formatAge(generatedAt, now);
  const hasAqi = typeof air?.usAqi === "number" && Number.isFinite(air.usAqi);
  const playbackPending = busy || starting;
  const bandNames = [
    ...mixParts.map((part) => part.label.toLowerCase()),
    ...(GENRES[recipe.band.genre].drums ? ["drums"] : []),
  ];
  const textures = [
    ...(recipe.rain > 0 || recipe.mood.family === "Rain" ? ["rain"] : []),
    ...(recipe.wind > 0.2 ? ["wind"] : []),
  ];
  const status = audioError
    ? "Sound could not start. Check that this tab isn't muted, then try again."
    : playbackPending
      ? "Loading the instruments…"
      : playing
        ? `Playing ${listJoin(bandNames)}${textures.length ? `, with ${listJoin(textures)} in the background` : ""}.`
        : "Stopped.";

  return (
    <section
      key={city.id}
      aria-labelledby="mood-title"
      className="rise-in flex max-h-[min(85dvh,46rem)] w-full flex-col sm:max-w-xl overflow-hidden rounded-t-card border border-line bg-surface text-text shadow-float lg:w-[26rem] lg:rounded-card"
    >
      <div className="overflow-y-auto overscroll-contain px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6 lg:pt-6 lg:pb-6">
        {/* Grab handle: the sheet's affordance on phones */}
        <span aria-hidden="true" className="mx-auto mb-3 block h-1 w-10 rounded-full bg-line lg:hidden" />

        <header className="flex items-center justify-between gap-3">
          <p className="min-w-0 truncate text-body">
            <span className="font-semibold">{city.name}</span>
            <span className="text-muted">, {city.country}</span>
          </p>
          <div className="flex shrink-0 items-center gap-2">
            <p className="text-small tabular-nums text-muted">
              <span className="text-text">{recipe.localTime}</span> local
            </p>
            <button
              type="button"
              aria-pressed={isSaved}
              aria-label={isSaved ? `Remove ${city.name} from saved cities` : `Save ${city.name} to your setlist`}
              onClick={() => toggleSavedCity(city.id)}
              className={`focus-ring grid min-h-11 min-w-11 place-items-center rounded-control border transition-colors duration-(--duration-fast) ${
                isSaved ? "border-accent bg-accent/10 text-accent" : "border-line text-muted hover:bg-raised hover:text-text"
              }`}
              title={isSaved ? "Saved to your setlist" : "Save to your setlist"}
            >
              <StarIcon filled={isSaved} />
            </button>
          </div>
        </header>

        <h1 id="mood-title" className="mt-3 font-pixel text-title tracking-tight text-balance lg:text-display">
          {recipe.mood.name}
        </h1>
        <p className="mt-1 text-small text-muted">
          {sentenceCase(recipe.genreLabel)} at <span className="tabular-nums">{recipe.tempo}</span> BPM, in {recipe.key.name}
        </p>

        <div className="mt-5 flex items-center gap-4">
          <button
            type="button"
            onClick={togglePlayback}
            disabled={playbackPending}
            aria-pressed={playing}
            className="focus-ring inline-flex min-h-12 shrink-0 items-center gap-2.5 rounded-control bg-accent px-5 text-body font-semibold text-accent-ink transition-colors duration-(--duration-fast) ease-out hover:bg-accent-hover active:translate-y-px disabled:cursor-wait disabled:bg-raised disabled:text-muted"
          >
            {playbackPending ? (
              <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
            ) : (
              <PlayIcon playing={playing} />
            )}
            {playbackPending ? "Starting" : playing ? "Stop" : `Listen to ${city.name}`}
          </button>
          <p className="flex min-w-0 items-start gap-2 text-small text-muted" aria-live="polite" role={audioError ? "alert" : undefined}>
            <span
              aria-hidden="true"
              className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${audioError ? "bg-error" : playing ? "on-air bg-accent" : "bg-line"}`}
            />
            <span className={audioError ? "text-error" : undefined}>{status}</span>
          </p>
        </div>

        {direction && <ToneNote tone={direction} />}

        <button
          type="button"
          aria-expanded={expanded}
          aria-controls="mix-details"
          onClick={() => setExpanded((open) => !open)}
          className="focus-ring -mx-2 mt-3 inline-flex min-h-11 items-center gap-2 rounded-control px-2 text-small font-semibold text-text transition-colors duration-(--duration-fast) hover:bg-raised lg:hidden"
        >
          {expanded ? "Hide the live readings" : "See the live readings"}
          <svg aria-hidden="true" viewBox="0 0 16 16" className={`h-4 w-4 transition-transform duration-(--duration-base) ${expanded ? "rotate-180" : ""}`} fill="none">
            <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="2" />
          </svg>
        </button>

        <div id="mix-details" className={`${expanded ? "block" : "hidden"} lg:block`}>
          <dl className="mt-4 grid grid-cols-3 gap-4 border-t border-line pt-4 lg:mt-6">
            <Reading
              label="Weather"
              value={weather ? `${Math.round(weather.temperatureC)}°C` : null}
              detail={weather ? sentenceCase(weather.condition) : ""}
            />
            <Reading label="Air quality" value={hasAqi ? `AQI ${Math.round(air!.usAqi!)}` : null} detail={hasAqi ? airQualityLabel(air!.usAqi!) : ""} />
            <Reading
              label="Traffic"
              value={recipe.traffic ? `${Math.round(recipe.traffic.congestion * 100)}%` : null}
              detail="of roads slowed"
            />
          </dl>

          <p className="mt-4 text-small text-muted" aria-live="polite">
            {dataMessage ?? "The music changes as these readings change."}
          </p>

          <WhyItSounds recipe={recipe} />

          {(observedAge || updatedAge) && (
            <p className="mt-3 text-caption text-muted">
              {observedAge && <>Weather observed {observedAge}. </>}
              {updatedAge && <>Readings refreshed {updatedAge}.</>}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
