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
      <div className="pixel-panel relative flex items-center bg-[#07111c] transition-colors focus-within:border-cyan-300 focus-within:ring-2 focus-within:ring-cyan-300/50 motion-reduce:transition-none">
        <div className="pl-3.5 text-cyan-300">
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
          placeholder={selectedCity ? `Selected: ${selectedCity.name}, ${selectedCity.country}` : "Locate a city (e.g. Tokyo, Paris)..."}
          aria-label="Search city"
          className="w-full bg-transparent px-3 py-3 font-terminal text-xl leading-6 text-slate-50 placeholder:text-slate-400 focus:outline-none"
        />

        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
            className="grid min-h-11 min-w-11 place-items-center text-slate-300 hover:bg-slate-800 hover:text-cyan-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-200"
            aria-label="Clear search"
          >
            <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        ) : (
          <div className="pointer-events-none hidden shrink-0 border-l-2 border-dashed border-slate-700 px-3 font-terminal text-lg text-slate-300 sm:block">
            ⌘K
          </div>
        )}
      </div>

      {/* Autocomplete Dropdown */}
      {isOpen && query.trim() !== "" && (
        <div className="pixel-panel absolute left-0 right-0 top-full z-50 mt-2 max-h-80 overflow-y-auto bg-[#07111c] py-1">
          {results.length > 0 ? (
            results.map((city, index) => {
              const isSelected = city.id === selectedCityId;
              const isHighlighted = index === highlightedIndex;

              return (
                <button
                  key={city.id}
                  type="button"
                  onClick={() => handleSelect(city)}
                  onMouseEnter={() => setHighlightedIndex(index)}
                  className={`flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 px-4 py-2 text-left font-terminal text-xl leading-6 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-200 motion-reduce:transition-none ${
                    isHighlighted ? "bg-cyan-300 text-slate-950" : "text-slate-100 hover:bg-slate-800 hover:text-cyan-100"
                  }`}
                >
                  <div className="flex items-center space-x-2.5 min-w-0">
                    <svg aria-hidden="true" className={`h-4 w-4 shrink-0 ${isHighlighted ? "text-slate-950" : isSelected ? "text-cyan-300" : "text-slate-400"}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                    <span className="truncate font-medium">{city.name}</span>
                    <span className={`truncate text-base ${isHighlighted ? "text-slate-800" : "text-slate-400"}`}>({city.country})</span>
                  </div>

                  <span className={`ml-2 shrink-0 border-2 px-2 py-1 font-terminal text-base leading-4 ${isHighlighted ? "border-slate-700 bg-cyan-100 text-slate-900" : "border-slate-700 bg-slate-900 text-slate-300"}`}>
                    {city.tz.split("/")[1]?.replace(/_/g, " ") || city.tz}
                  </span>
                </button>
              );
            })
          ) : (
            <div className="px-4 py-3 text-center font-terminal text-lg text-slate-300">
              No cities found matching &quot;<span className="text-slate-200 font-medium">{query}</span>&quot;
            </div>
          )}
        </div>
      )}
    </div>
  );
}
