"use client";

import { useEffect, useRef, useState } from "react";
import { createPixelPlanet, type PixelPlanet as Planet, type PlanetPoint, type City } from "./createPixelPlanet";

export type { PlanetPoint, City };

type Props = {
  /** Folder with models/, shaders/, data/. Default "/planet/" (served from public/planet/). */
  assetBase?: string;
  /** Pointer moved onto a city marker (p.city set), off it, or off the planet (null). Use it for the audio preview. */
  onHover?: (p: PlanetPoint | null) => void;
  /** A city was clicked, tapped, or selected through selectedCityId. Use it to start the full soundtrack. */
  onSelect?: (p: PlanetPoint & { city: City }) => void;
  /** The selection was cleared: a click away from the cities or Escape. The planet zooms back out. */
  onDeselect?: () => void;
  /** Select a city from outside (search box, deep link); null clears it. The planet zooms in on it. */
  selectedCityId?: string | null;
  /** Today's Tone cities (up to two): their tag says "Today's Tone" when hovered or selected. */
  featuredCityIds?: string[];
  /** Minutes from now; 0 is live. */
  timeOffset?: number;
  className?: string;
};

/** Pixel-art Earth whose day and night sides follow the real sun. Fills its parent. */
export function PixelPlanet({ assetBase, onHover, onSelect, onDeselect, selectedCityId, featuredCityIds, timeOffset = 0, className }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const planet = useRef<Planet | null>(null);
  const handlers = useRef({ onHover, onSelect, onDeselect });
  handlers.current = { onHover, onSelect, onDeselect };
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");

  useEffect(() => {
    if (!host.current) return;
    let p: Planet;
    try {
      p = createPixelPlanet(host.current, {
        assetBase,
        onHover: (pt) => handlers.current.onHover?.(pt),
        onSelect: (pt) => handlers.current.onSelect?.(pt),
        onDeselect: () => handlers.current.onDeselect?.(),
        onError: () => setState("failed"),
      });
    } catch {
      setState("failed"); // no WebGL
      return;
    }
    planet.current = p;
    p.ready.then(() => setState("ready"), () => setState("failed"));
    return () => { p.dispose(); planet.current = null; };
  }, [assetBase]);

  useEffect(() => { planet.current?.setTimeOffset(timeOffset); }, [timeOffset]);
  useEffect(() => { if (selectedCityId !== undefined) planet.current?.select(selectedCityId); }, [selectedCityId]);
  const featuredKey = (featuredCityIds ?? []).join(",");
  useEffect(() => { planet.current?.setFeatured(featuredKey ? featuredKey.split(",") : []); }, [featuredKey, state]);

  return (
    <div ref={host} className={className} aria-busy={state === "loading"} data-state={state}
      style={{ position: "relative", width: "100%", height: "100%", background: "#05060f" }} />
  );
}
