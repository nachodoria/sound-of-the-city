"use client";

import { useState } from "react";
import { PixelPlanet } from "@/components/planet/PixelPlanet";
import { CitySearch } from "@/components/CitySearch";

export default function Home() {
  const [selectedCityId, setSelectedCityId] = useState<string | null>(null);

  return (
    <div className="fixed inset-0 bg-[#05060f] overflow-hidden select-none">
      {/* Floating Search Bar */}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 w-full max-w-md px-4">
        <CitySearch
          selectedCityId={selectedCityId}
          onSelectCity={(cityId) => setSelectedCityId(cityId)}
        />
      </div>

      {/* 3D Pixel Planet */}
      <PixelPlanet
        className="h-full w-full"
        selectedCityId={selectedCityId}
        onSelect={(p) => setSelectedCityId(p.city.id)}
      />
    </div>
  );
}
