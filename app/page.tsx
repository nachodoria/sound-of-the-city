"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { PixelPlanet, type City } from "@/components/planet/PixelPlanet";
import { CitySearch } from "@/components/CitySearch";
import { SoundscapePanel } from "@/components/SoundscapePanel";
import { getSoundEngine } from "@/components/soundscape/engine";
import { createSoundRecipe, type TrafficInput } from "@/components/soundscape/recipe";
import { parseTone, type Tone } from "@/components/soundscape/tone";
import citiesData from "@/public/planet/data/cities.json";

const cities = citiesData as City[];
const cityById = new Map(cities.map((city) => [city.id, city]));

/** Wait this long on a city before previewing it, so sweeping across the globe stays quiet. */
const HOVER_DWELL_MS = 250;
const HOVER_LEAVE_MS = 600;
// world.json is public data served by CloudFront (infra/, output WorldDataUrl), so its URL can live in code.
// Set NEXT_PUBLIC_WORLD_DATA_URL to point a build at another copy, like a local file in public/.
const worldDataUrl = process.env.NEXT_PUBLIC_WORLD_DATA_URL || "https://dpx5vtpk0k5pa.cloudfront.net/world.json";
// Today's Tone sits next to world.json (infra/, output ToneUrl), written once a day by the Bedrock job.
const toneUrl = process.env.NEXT_PUBLIC_TONE_URL || "https://dpx5vtpk0k5pa.cloudfront.net/tone.json";

type Weather = {
  time: string;
  condition: string;
  code: number;
  isDay: boolean;
  temperatureC: number;
  humidity: number;
  cloudCover: number;
  precipitationMm: number;
  snowfallCm: number;
  windKmh: number;
  gustKmh: number;
};

type WorldData = {
  version: 1;
  generatedAt: string;
  places: Record<string, { weather: Weather | null; air: { usAqi: number | null } | null; traffic?: TrafficInput | null }>;
};

function isWorldData(value: unknown): value is WorldData {
  if (!value || typeof value !== "object") return false;
  const data = value as Partial<WorldData>;
  return data.version === 1 && typeof data.generatedAt === "string" && !!data.places && typeof data.places === "object";
}

export default function Home() {
  const [selectedCityId, setSelectedCityId] = useState<string | null>(null);
  const [world, setWorld] = useState<WorldData | null>(null);
  const [worldStatus, setWorldStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    const controller = new AbortController();
    fetch(worldDataUrl, { signal: controller.signal, cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error(`Weather feed returned ${response.status}`);
        return response.json() as Promise<unknown>;
      })
      .then((data) => {
        if (!isWorldData(data)) throw new Error("Weather feed has an unsupported format");
        setWorld(data);
        setWorldStatus("ready");
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        console.warn("Could not load city weather", error);
        setWorldStatus("error");
      });
    return () => controller.abort();
  }, []);

  // Today's Tone is extra: if it is missing, old or broken, the app just doesn't show it
  const [tone, setTone] = useState<Tone | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch(toneUrl, { signal: controller.signal, cache: "no-store" })
      .then((response) => (response.ok ? (response.json() as Promise<unknown>) : null))
      .then((data) => setTone(parseTone(data, (id) => cityById.has(id))))
      .catch(() => undefined);
    return () => controller.abort();
  }, []);
  const toneFor = (cityId: string | null) => tone?.cities.find((c) => c.cityId === cityId) ?? null;

  const selectedCity = useMemo(
    () => cities.find((city) => city.id === selectedCityId) ?? null,
    [selectedCityId],
  );
  const selectedWeather = selectedCityId ? world?.places[selectedCityId]?.weather ?? null : null;
  const selectedAir = selectedCityId ? world?.places[selectedCityId]?.air ?? null : null;
  const selectedTraffic = selectedCityId ? world?.places[selectedCityId]?.traffic ?? null : null;

  // Closing the city view stops the music.
  useEffect(() => {
    if (!selectedCityId) void getSoundEngine().stop();
  }, [selectedCityId]);

  // Browsers only allow sound after a click, tap or key press: unlock audio on the first one.
  const engine = getSoundEngine();
  const audioUnlocked = useSyncExternalStore(engine.subscribe, engine.isUnlocked, () => false);
  useEffect(() => {
    // Download the synth engine early so the first click can start audio immediately.
    void engine.preload().catch(() => undefined);
  }, [engine]);
  useEffect(() => {
    if (audioUnlocked) return;
    const unlock = () => void engine.unlock().catch(() => undefined);
    const events = ["pointerdown", "keydown", "touchend"] as const;
    for (const type of events) window.addEventListener(type, unlock, { capture: true });
    return () => {
      for (const type of events) window.removeEventListener(type, unlock, { capture: true });
    };
  }, [engine, audioUnlocked]);

  // Hovering a city on the globe plays a quiet preview; clicking it turns it up (see SoundscapePanel).
  const [hoveredCityId, setHoveredCityId] = useState<string | null>(null);
  const worldRef = useRef(world);
  const toneRef = useRef(tone);
  useEffect(() => {
    worldRef.current = world;
    toneRef.current = tone;
  }, [world, tone]);
  useEffect(() => {
    if (selectedCityId) return;
    const timer = window.setTimeout(
      () => {
        const city = hoveredCityId ? cityById.get(hoveredCityId) : undefined;
        if (!city) {
          void engine.endPreview();
          return;
        }
        const place = worldRef.current?.places[city.id];
        const direction = toneRef.current?.cities.find((c) => c.cityId === city.id) ?? null;
        void engine.preview(createSoundRecipe(city, place?.weather ?? null, place?.air ?? null, place?.traffic ?? null, undefined, { direction })).catch(() => undefined);
      },
      hoveredCityId ? HOVER_DWELL_MS : HOVER_LEAVE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [hoveredCityId, selectedCityId, engine]);

  let dataMessage: string | undefined;
  if (worldStatus === "loading") {
    dataMessage = "Loading live readings…";
  } else if (worldStatus === "error") {
    dataMessage = "Live readings couldn't load, so this is a calm default mix. Reload the page to try again.";
  } else if (!selectedWeather) {
    dataMessage = "There's no live weather for this city right now, so this is a calm default mix.";
  }

  return (
    <div className="fixed inset-0 overflow-hidden bg-ink select-none">
      <PixelPlanet
        className="h-full w-full"
        selectedCityId={selectedCityId}
        featuredCityIds={tone?.cities.map((c) => c.cityId)}
        onHover={(point) => setHoveredCityId(point?.city?.id ?? null)}
        onSelect={(point) => setSelectedCityId(point.city.id)}
        onDeselect={() => setSelectedCityId(null)}
      />

      {/* Top bar: what this is, then the way to find a city */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-col gap-3 p-4 sm:p-6 lg:flex-row lg:items-start lg:justify-between lg:p-8">
        <div className={`max-w-[22rem] ${selectedCity ? "hidden lg:block" : ""}`}>
          <p className="font-pixel text-lead text-text lg:text-title">Sound of the City</p>
          <p className="mt-1 text-small text-balance text-muted">Every city plays live music made from its weather, air and traffic.</p>
          {tone && (
            <section aria-labelledby="todays-tone" className="pointer-events-auto mt-4">
              <h2 id="todays-tone" className="text-small text-muted">Today&apos;s Tone: the two cities that changed most</h2>
              <ul className="mt-2 flex flex-wrap gap-2">
                {tone.cities.map((c) => (
                  <li key={c.cityId}>
                    <button
                      type="button"
                      onClick={() => setSelectedCityId(c.cityId)}
                      aria-pressed={selectedCityId === c.cityId}
                      className="focus-ring flex min-h-11 flex-col items-start rounded-control border border-line bg-surface/90 px-3 py-1.5 text-left transition-colors duration-(--duration-fast) hover:bg-raised aria-pressed:border-accent"
                    >
                      <span className="text-small font-semibold text-text">{cityById.get(c.cityId)?.name}</span>
                      {c.why && <span className="text-small text-muted">{c.why}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <CitySearch
          className="pointer-events-auto lg:w-[22rem]"
          selectedCityId={selectedCityId}
          onSelectCity={setSelectedCityId}
        />
      </header>

      {selectedCity ? (
        <div className="absolute inset-x-0 bottom-0 z-20 flex justify-center lg:inset-x-auto lg:bottom-8 lg:left-8 lg:block">
          <SoundscapePanel
            city={selectedCity}
            weather={selectedWeather}
            air={selectedAir}
            traffic={selectedTraffic}
            generatedAt={world?.generatedAt}
            dataMessage={dataMessage}
            tone={toneFor(selectedCityId)}
          />
        </div>
      ) : (
        <div className="absolute inset-x-4 bottom-6 z-10 flex justify-center sm:bottom-8">
          {audioUnlocked ? (
            <p className="pointer-events-none rounded-full border border-line bg-surface/90 px-4 py-2 text-center text-small text-text">
              <span className="[@media(hover:hover)]:hidden">Tap a city to listen.</span>
              <span className="hidden [@media(hover:hover)]:inline">Hover a city to hear it. Click to stay and listen.</span>
            </p>
          ) : (
            // Browsers block sound until a click, tap or key press; this is the obvious one to make.
            <button
              type="button"
              onClick={() => void engine.unlock().catch(() => undefined)}
              className="focus-ring inline-flex min-h-12 items-center gap-2.5 rounded-control bg-accent px-5 text-body font-semibold text-accent-ink shadow-float transition-colors duration-(--duration-fast) ease-out hover:bg-accent-hover active:translate-y-px"
            >
              <svg aria-hidden="true" viewBox="0 0 16 16" fill="currentColor" className="h-4 w-4"><path d="M7.5 2.5 4 5.5H1.5v5H4l3.5 3V2.5Zm3 2.2a4.5 4.5 0 0 1 0 6.6l-.9-.9a3.2 3.2 0 0 0 0-4.8l.9-.9Z" /></svg>
              Turn on sound
            </button>
          )}
        </div>
      )}
    </div>
  );
}
