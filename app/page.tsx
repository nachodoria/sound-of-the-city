"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { PixelPlanet, type City } from "@/components/planet/PixelPlanet";
import { CitySearch } from "@/components/CitySearch";
import { SoundscapePanel } from "@/components/SoundscapePanel";
import { getSoundEngine } from "@/components/soundscape/engine";
import { createSoundRecipe, type TrafficInput } from "@/components/soundscape/recipe";
import citiesData from "@/public/planet/data/cities.json";

const cities = citiesData as City[];
const cityById = new Map(cities.map((city) => [city.id, city]));

/** Wait this long on a city before previewing it, so sweeping across the globe stays quiet. */
const HOVER_DWELL_MS = 250;
const HOVER_LEAVE_MS = 600;
// world.json is public data served by CloudFront (infra/, output WorldDataUrl), so its URL can live in code.
// Set NEXT_PUBLIC_WORLD_DATA_URL to point a build at another copy, like a local file in public/.
const worldDataUrl = process.env.NEXT_PUBLIC_WORLD_DATA_URL || "https://dpx5vtpk0k5pa.cloudfront.net/world.json";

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
  useEffect(() => {
    worldRef.current = world;
  }, [world]);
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
        void engine.preview(createSoundRecipe(city, place?.weather ?? null, place?.air ?? null, place?.traffic ?? null)).catch(() => undefined);
      },
      hoveredCityId ? HOVER_DWELL_MS : HOVER_LEAVE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [hoveredCityId, selectedCityId, engine]);

  let dataMessage: string | undefined;
  if (worldStatus === "loading") {
    dataMessage = "Loading current weather…";
  } else if (worldStatus === "error") {
    dataMessage = "Weather feed unavailable; playing a neutral soundscape. Configure NEXT_PUBLIC_WORLD_DATA_URL to connect it.";
  } else if (!selectedWeather) {
    dataMessage = "No current weather for this place; using a neutral soundscape.";
  }

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#05060f] select-none">
      <div className="absolute left-1/2 top-4 z-20 w-full max-w-md -translate-x-1/2 px-4">
        <CitySearch
          selectedCityId={selectedCityId}
          onSelectCity={setSelectedCityId}
        />
      </div>

      <PixelPlanet
        className="h-full w-full"
        selectedCityId={selectedCityId}
        onHover={(point) => setHoveredCityId(point?.city?.id ?? null)}
        onSelect={(point) => setSelectedCityId(point.city.id)}
        onDeselect={() => setSelectedCityId(null)}
      />

      {selectedCity ? (
        <div className="absolute inset-x-4 bottom-4 z-20 sm:inset-x-6 sm:bottom-6 lg:inset-x-8">
          <SoundscapePanel
            city={selectedCity}
            weather={selectedWeather}
            air={selectedAir}
            traffic={selectedTraffic}
            generatedAt={world?.generatedAt}
            dataMessage={dataMessage}
          />
        </div>
      ) : (
        audioUnlocked ? (
          <p className="pixel-panel pointer-events-none absolute bottom-6 left-1/2 z-10 -translate-x-1/2 bg-[#07111c] px-4 py-2 text-center font-terminal text-xl text-slate-100">
            Hover a city to hear a preview, click it to listen
          </p>
        ) : (
          // Browsers block sound until a click, tap or key press; this is the obvious one to make.
          <button
            type="button"
            onClick={() => void engine.unlock().catch(() => undefined)}
            className="absolute bottom-6 left-1/2 z-10 inline-flex min-h-14 -translate-x-1/2 items-center gap-2 border-2 border-cyan-100 bg-cyan-300 px-5 py-3 text-center font-display text-[8px] leading-5 text-slate-950 shadow-[4px_4px_0_#030914] transition-colors hover:bg-cyan-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-200 motion-reduce:transition-none"
          >
            <svg aria-hidden="true" viewBox="0 0 16 16" fill="currentColor" className="h-3.5 w-3.5"><path d="M7.5 2.5 4 5.5H1.5v5H4l3.5 3V2.5Zm3 2.2a4.5 4.5 0 0 1 0 6.6l-.9-.9a3.2 3.2 0 0 0 0-4.8l.9-.9Z" /></svg>
            Turn on sound, then hover a city
          </button>
        )
      )}
    </div>
  );
}
