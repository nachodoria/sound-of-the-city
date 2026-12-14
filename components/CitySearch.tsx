"use client";

import { useState, useRef, useEffect, useMemo } from "react";
import citiesData from "@/public/planet/data/cities.json";
import type { City } from "@/components/planet/PixelPlanet";
import { sunAltitude } from "@/components/planet/sun";

const cities = citiesData as City[];

/** Turn a pixel drawing ("#" = on) into one SVG path, one 1x1 square per pixel. */
function pixelPath(rows: string[]): string {
  let d = "";
  rows.forEach((row, y) => [...row].forEach((cell, x) => { if (cell === "#") d += `M${x} ${y}h1v1h-1z`; }));
  return d;
}

const ICONS = {
  search: { size: 12, d: pixelPath([
    "..####......", ".#....#.....", "#......#....", "#......#....", "#......#....", "#......#....",
    ".#....#.....", "..####......", "......##....", ".......##...", "........##..", ".........##.",
  ]) },
  clear: { size: 8, d: pixelPath(["#......#", ".#....#.", "..#..#..", "...##...", "...##...", "..#..#..", ".#....#.", "#......#"]) },
  sun: { size: 9, d: pixelPath(["....#....", ".#.....#.", "...###...", "..#####..", "#.#####.#", "..#####..", "...###...", ".#.....#.", "....#...."]) },
  moon: { size: 9, d: pixelPath(["..####...", ".###.....", "###......", "###......", "###......", "###......", "###......", ".###.....", "..####..."]) },
};

function PixelIcon({ name, className = "" }: { name: keyof typeof ICONS; className?: string }) {
  const icon = ICONS[name];
  return (
    <svg aria-hidden="true" viewBox={`0 0 ${icon.size} ${icon.size}`} className={className} fill="currentColor" shapeRendering="crispEdges">
      <path d={icon.d} />
    </svg>
  );
}

/** The city's local time and whether the sun is up there right now, for the result list. */
function localClock(city: City, now: Date) {
  return {
    time: new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit", timeZone: city.tz }).format(now),
    isDay: sunAltitude(now, city.lat, city.lon) > 0,
  };
}

type Props = {
  onSelectCity: (cityId: string) => void;
  selectedCityId?: string | null;
  className?: string;
};

export function CitySearch({ onSelectCity, selectedCityId, className = "" }: Props) {
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [focused, setFocused] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Filter and rank cities matching query. Normalize accents so typing "Sao Paulo"
  // still finds "São Paulo".
  const results = useMemo(() => {
    const normalize = (value: string) =>
      value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const trimmed = normalize(query.trim());
    if (!trimmed) return [];

    const matched = cities.filter((city) => {
      const name = normalize(city.name);
      const country = normalize(city.country);
      return name.includes(trimmed) || country.includes(trimmed);
    });

    // Rank name prefix matches above country matches, then alphabetize.
    matched.sort((a, b) => {
      const aName = normalize(a.name);
      const bName = normalize(b.name);
      const aCountry = normalize(a.country);
      const bCountry = normalize(b.country);

      const aNameStart = aName.startsWith(trimmed);
      const bNameStart = bName.startsWith(trimmed);
      if (aNameStart !== bNameStart) return aNameStart ? -1 : 1;

      const aCountryStart = aCountry.startsWith(trimmed);
      const bCountryStart = bCountry.startsWith(trimmed);
      if (aCountryStart !== bCountryStart) return aCountryStart ? -1 : 1;

      return a.name.localeCompare(b.name);
    });

    return matched.slice(0, 8);
  }, [query]);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Global hotkey (Cmd+K / Ctrl+K or /) to focus search
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (
        (e.key === "k" && (e.metaKey || e.ctrlKey)) ||
        (e.key === "/" && document.activeElement?.tagName !== "INPUT")
      ) {
        e.preventDefault();
        inputRef.current?.focus();
        setIsOpen(true);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Find currently selected city name for display if input is empty
  const selectedCity = useMemo(() => {
    return cities.find((c) => c.id === selectedCityId);
  }, [selectedCityId]);

  const handleSelect = (city: City) => {
    onSelectCity(city.id);
    setQuery("");
    setIsOpen(false);
    inputRef.current?.blur();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      setIsOpen(true);
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightedIndex((prev) => (results.length > 0 ? (prev + 1) % results.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightedIndex((prev) => (results.length > 0 ? (prev - 1 + results.length) % results.length : 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (results[highlightedIndex]) {
        handleSelect(results[highlightedIndex]);
      }
    } else if (e.key === "Escape") {
      setIsOpen(false);
      inputRef.current?.blur();
    }
  };

  // Not typing and a city is playing: the bar shows which station you're tuned to instead of a placeholder.
  const showTuned = !!selectedCity && !focused && !query;
  const now = new Date();

  return (
    <div ref={containerRef} className={`relative w-full max-w-md drop-shadow-float ${className}`}>
      <div className="pixel-frame [--frame:var(--color-line)] hover:[--frame:var(--color-muted)] focus-within:[--frame:var(--color-accent)]">
        <div className="pixel-fill relative flex min-h-12 items-center">
          <PixelIcon name="search" className={`ml-4 h-4 w-4 shrink-0 transition-colors duration-(--duration-fast) ${focused ? "text-accent" : "text-muted"}`} />

          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setHighlightedIndex(0);
              setIsOpen(true);
            }}
            onFocus={() => {
              setFocused(true);
              setIsOpen(true);
            }}
            onBlur={() => setFocused(false)}
            onKeyDown={handleKeyDown}
            placeholder={showTuned ? "" : selectedCity ? "Find another city" : "Find a city"}
            aria-label="Search city"
            role="combobox"
            aria-expanded={isOpen && query.trim() !== ""}
            aria-controls="city-results"
            aria-autocomplete="list"
            className="w-full bg-transparent px-3 py-3 text-body text-text caret-accent placeholder:text-muted focus:outline-none"
          />

          {showTuned && (
            <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-11 right-12 flex items-center gap-2.5">
              <span className="on-air h-2 w-2 shrink-0 bg-accent" />
              <span className="truncate font-pixel text-lead leading-none text-text">{selectedCity.name}</span>
              <span className="truncate text-small text-muted">{selectedCity.country}</span>
            </span>
          )}

          {query ? (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
              className="focus-ring mr-0.5 grid min-h-11 min-w-11 shrink-0 place-items-center text-muted transition-colors duration-(--duration-fast) hover:text-text"
              aria-label="Clear search"
            >
              <PixelIcon name="clear" className="h-3 w-3" />
            </button>
          ) : (
            <kbd className="pointer-events-none mr-3 hidden shrink-0 border border-line px-1.5 font-pixel text-small leading-5 text-muted [@media(hover:hover)]:block">
              /
            </kbd>
          )}
        </div>
      </div>

      {isOpen && query.trim() !== "" && (
        <div className="pixel-frame absolute left-0 right-0 top-full z-50 mt-2">
          <div id="city-results" role="listbox" aria-label="Matching cities" className="pixel-fill max-h-80 overflow-y-auto p-1">
            {results.length > 0 ? (
              results.map((city, index) => {
                const isSelected = city.id === selectedCityId;
                const isHighlighted = index === highlightedIndex;
                const clock = localClock(city, now);

                return (
                  <button
                    key={city.id}
                    type="button"
                    onClick={() => handleSelect(city)}
                    role="option"
                    aria-selected={isHighlighted}
                    onMouseEnter={() => setHighlightedIndex(index)}
                    className={`focus-ring relative flex min-h-12 w-full items-center gap-3 py-2 pl-4 pr-3 text-left transition-colors duration-(--duration-fast) ${
                      isHighlighted ? "bg-raised" : ""
                    }`}
                  >
                    {/* The highlighted row gets an amber pixel bar, like a station marker on a dial */}
                    <span aria-hidden="true" className={`absolute inset-y-2 left-1 w-1 ${isHighlighted ? "bg-accent" : "bg-transparent"}`} />
                    <span className="min-w-0 flex-1 truncate">
                      <span className="text-body font-semibold text-text">{city.name}</span>
                      <span className="ml-2 text-small text-muted">{city.country}</span>
                    </span>
                    {isSelected ? (
                      <span className="shrink-0 text-caption text-accent">Playing</span>
                    ) : (
                      <span className="flex shrink-0 items-center gap-1.5 text-small tabular-nums text-muted">
                        <PixelIcon name={clock.isDay ? "sun" : "moon"} className={`h-3 w-3 ${clock.isDay ? "text-warn" : "text-muted"}`} />
                        {clock.time}
                        <span className="sr-only">{clock.isDay ? ", daytime" : ", night"}</span>
                      </span>
                    )}
                  </button>
                );
              })
            ) : (
              <p className="px-4 py-3 text-small text-muted">
                No city called &ldquo;<span className="text-text">{query}</span>&rdquo; yet. Try a nearby big city or the country name.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
