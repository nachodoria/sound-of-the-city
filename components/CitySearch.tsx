"use client";

import { useState, useRef, useEffect, useMemo } from "react";
import citiesData from "@/public/planet/data/cities.json";
import type { City } from "@/components/planet/PixelPlanet";

const cities = citiesData as City[];

type Props = {
  onSelectCity: (cityId: string) => void;
  selectedCityId?: string | null;
  className?: string;
};

export function CitySearch({ onSelectCity, selectedCityId, className = "" }: Props) {
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);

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

  return (
    <div ref={containerRef} className={`relative w-full max-w-md ${className}`}>
      {/* Search Input Bar */}
      <div className="relative flex min-h-12 items-center rounded-control border border-line bg-surface shadow-float transition-colors duration-(--duration-fast) hover:border-muted/60 focus-within:border-accent">
        <div className="pl-3.5 text-muted">
          <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </div>

        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setHighlightedIndex(0);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder={selectedCity ? `Find another city` : "Find a city"}
          aria-label="Search city"
          role="combobox"
          aria-expanded={isOpen && query.trim() !== ""}
          aria-controls="city-results"
          aria-autocomplete="list"
          className="w-full bg-transparent px-3 py-3 text-body text-text placeholder:text-muted focus:outline-none"
        />

        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
            className="focus-ring mr-0.5 grid min-h-11 min-w-11 place-items-center rounded-control text-muted transition-colors duration-(--duration-fast) hover:bg-raised hover:text-text"
            aria-label="Clear search"
          >
            <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        ) : (
          <kbd className="pointer-events-none mr-3 hidden shrink-0 rounded border border-line px-1.5 font-sans text-caption text-muted [@media(hover:hover)]:block">
            /
          </kbd>
        )}
      </div>

      {/* Autocomplete Dropdown */}
      {isOpen && query.trim() !== "" && (
        <div id="city-results" role="listbox" aria-label="Matching cities" className="absolute left-0 right-0 top-full z-50 mt-2 max-h-80 overflow-y-auto rounded-control border border-line bg-surface p-1 shadow-float">
          {results.length > 0 ? (
            results.map((city, index) => {
              const isSelected = city.id === selectedCityId;
              const isHighlighted = index === highlightedIndex;

              return (
                <button
                  key={city.id}
                  type="button"
                  onClick={() => handleSelect(city)}
                  role="option"
                  aria-selected={isHighlighted}
                  onMouseEnter={() => setHighlightedIndex(index)}
                  className={`focus-ring flex min-h-11 w-full items-baseline gap-2 rounded-control px-3 py-2 text-left transition-colors duration-(--duration-fast) ${
                    isHighlighted ? "bg-raised" : ""
                  }`}
                >
                  <span className="truncate text-body font-semibold text-text">{city.name}</span>
                  <span className="truncate text-small text-muted">{city.country}</span>
                  {isSelected && <span className="ml-auto shrink-0 text-caption text-accent">Playing</span>}
                </button>
              );
            })
          ) : (
            <p className="px-3 py-3 text-small text-muted">
              No city called &ldquo;<span className="text-text">{query}</span>&rdquo; yet. Try a nearby big city or the country name.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
