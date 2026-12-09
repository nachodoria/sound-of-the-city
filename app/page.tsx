"use client";

import { PixelPlanet } from "@/components/planet/PixelPlanet";

export default function Home() {
  return (
    <div className="fixed inset-0 bg-black">
      <PixelPlanet className="h-full w-full" />
    </div>
  );
}
