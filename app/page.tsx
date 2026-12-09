"use client";

import { useEffect, useMemo, useState } from "react";
import { PixelPlanet, type City } from "@/components/planet/PixelPlanet";
import { CitySearch } from "@/components/CitySearch";
import { SoundscapePanel } from "@/components/SoundscapePanel";
import { getSoundEngine } from "@/components/soundscape/engine";
import citiesData from "@/public/planet/data/cities.json";

const cities = citiesData as City[];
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
  places: Record<string, { weather: Weather | null; air: { usAqi: number | null } | null }>;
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

  // Closing the city view stops the music.
  useEffect(() => {
    if (!selectedCityId) void getSoundEngine().stop();
  }, [selectedCityId]);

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
        onSelect={(point) => setSelectedCityId(point.city.id)}
        onDeselect={() => setSelectedCityId(null)}
      />

      {selectedCity ? (
        <div className="absolute bottom-4 left-4 z-20 w-[calc(100%-2rem)] sm:bottom-6 sm:left-6 sm:w-auto">
          <SoundscapePanel
            city={selectedCity}
            weather={selectedWeather}
            air={selectedAir}
            generatedAt={world?.generatedAt}
            dataMessage={dataMessage}
          />
        </div>
      ) : (
        <p className="pointer-events-none absolute bottom-6 left-1/2 z-10 -translate-x-1/2 rounded-full border border-slate-700/70 bg-slate-950/70 px-4 py-2 text-center text-xs text-slate-300 backdrop-blur-md">
          Select a city to see and hear its current conditions
        </p>
      )}
    </div>
  );
}
