"use client";

import { useMemo, useRef, useState } from "react";
import type { City } from "@/components/planet/types";
import { sunAltitude } from "@/components/planet/sun";
import { moveSavedCity, toggleSavedCity, useSavedCities } from "@/components/listeningRouteStore";

type Route = {
  id: string;
  name: string;
  description: string;
  cityIds: string[];
};

type Props = {
  cities: City[];
  places: Record<string, { weather: { precipitationMm: number } | null } | undefined>;
  selectedCityId: string | null;
  onSelectCity: (cityId: string) => void;
};

function RouteIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4" fill="currentColor" shapeRendering="crispEdges">
      <path d="M2 2h2v2H2zm10 0h2v2h-2zM2 12h2v2H2zm2-9h6v2H4zm6 1h2v6h-2zM4 11h6v2H4z" />
    </svg>
  );
}

export function ListeningRoutes({ cities, places, selectedCityId, onSelectCity }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const savedCityIds = useSavedCities();
  const [activeRoute, setActiveRoute] = useState<Route | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const cityById = useMemo(() => new Map(cities.map((city) => [city.id, city])), [cities]);
  const savedCities = savedCityIds.map((id) => cityById.get(id)).filter((city): city is City => !!city);

  const themedRoutes = useMemo<Route[]>(() => {
    const coastal = cities
      .filter((city) => city.coastal)
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, 8);
    const rainy = cities
      .filter((city) => (places[city.id]?.weather?.precipitationMm ?? 0) >= 0.2)
      .sort((a, b) => (places[b.id]?.weather?.precipitationMm ?? 0) - (places[a.id]?.weather?.precipitationMm ?? 0))
      .slice(0, 8);
    const night = cities
      .filter((city) => sunAltitude(new Date(), city.lat, city.lon) < -6)
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, 8);

    return [
      { id: "coast", name: "Coastal drift", description: "Sea-air soundscapes from cities by the water.", cityIds: coastal.map((city) => city.id) },
      { id: "night", name: "Night radio", description: "Tune in where the sun has gone down.", cityIds: night.map((city) => city.id) },
      { id: "rain", name: "Rain right now", description: "Cities where rain is shaping the music right now.", cityIds: rainy.map((city) => city.id) },
    ];
  }, [cities, places]);

  const startRoute = (route: Route) => {
    if (route.cityIds.length === 0) return;
    setActiveRoute(route);
    setActiveIndex(0);
    onSelectCity(route.cityIds[0]);
  };

  const selectStop = (index: number) => {
    if (!activeRoute || index < 0 || index >= activeRoute.cityIds.length) return;
    setActiveIndex(index);
    onSelectCity(activeRoute.cityIds[index]);
  };

  const currentStop = activeRoute ? cityById.get(activeRoute.cityIds[activeIndex]) : null;

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`Open saved cities and listening routes. ${savedCities.length} saved.`}
        onClick={() => dialogRef.current?.showModal()}
        className="focus-ring inline-flex min-h-12 shrink-0 items-center gap-2 rounded-control border border-line bg-surface px-3 text-small font-semibold text-text shadow-float transition-colors duration-(--duration-fast) hover:bg-raised"
      >
        <RouteIcon />
        <span className="hidden sm:inline">My routes</span>
        <span className="inline-flex min-w-6 items-center justify-center rounded-full bg-raised px-1.5 py-0.5 text-caption tabular-nums text-muted">{savedCities.length}</span>
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby="routes-title"
        onClick={(event) => {
          if (event.target === event.currentTarget) dialogRef.current?.close();
        }}
        className="fixed inset-y-0 right-0 m-0 ml-auto h-full max-h-none w-[min(28rem,100vw)] max-w-none overflow-y-auto border-l border-line bg-surface p-0 text-text shadow-float backdrop:bg-ink/75"
      >
        <div className="flex min-h-full flex-col px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5 sm:px-6 sm:pt-7">
          <header className="flex items-start justify-between gap-4 border-b border-line pb-4">
            <div>
              <h2 id="routes-title" className="font-pixel text-lead text-text">Saved cities & routes</h2>
              <p className="mt-1 text-small text-muted">Keep a personal setlist, or take a themed tour.</p>
            </div>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="focus-ring grid min-h-11 min-w-11 shrink-0 place-items-center rounded-control text-lead text-muted transition-colors duration-(--duration-fast) hover:bg-raised hover:text-text"
              aria-label="Close saved cities and routes"
            >
              <span aria-hidden="true">×</span>
            </button>
          </header>

          {activeRoute && (
            <section aria-labelledby="active-route-title" className="mt-5 border-b border-line pb-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-caption font-semibold uppercase tracking-wide text-accent">Now touring</p>
                  <h3 id="active-route-title" className="mt-1 text-body font-semibold">{activeRoute.name}</h3>
                  <p className="mt-1 text-small text-muted">
                    Stop {activeIndex + 1} of {activeRoute.cityIds.length}{currentStop ? ` · ${currentStop.name}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveRoute(null)}
                  className="focus-ring rounded-control px-2 py-1 text-small text-muted transition-colors duration-(--duration-fast) hover:bg-raised hover:text-text"
                >
                  End route
                </button>
              </div>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  disabled={activeIndex === 0}
                  onClick={() => selectStop(activeIndex - 1)}
                  className="focus-ring min-h-11 flex-1 rounded-control border border-line px-3 text-small font-semibold text-text transition-colors duration-(--duration-fast) hover:bg-raised disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Previous stop
                </button>
                <button
                  type="button"
                  disabled={activeIndex >= activeRoute.cityIds.length - 1}
                  onClick={() => selectStop(activeIndex + 1)}
                  className="focus-ring min-h-11 flex-1 rounded-control bg-accent px-3 text-small font-semibold text-accent-ink transition-colors duration-(--duration-fast) hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next stop
                </button>
              </div>
              <ol className="mt-3 max-h-40 space-y-1 overflow-y-auto" aria-label={`${activeRoute.name} stops`}>
                {activeRoute.cityIds.map((id, index) => {
                  const city = cityById.get(id);
                  if (!city) return null;
                  const current = index === activeIndex;
                  return (
                    <li key={id}>
                      <button
                        type="button"
                        aria-current={current ? "step" : undefined}
                        onClick={() => selectStop(index)}
                        className={`focus-ring flex min-h-10 w-full items-center gap-3 rounded-control px-3 text-left text-small transition-colors duration-(--duration-fast) ${current ? "bg-raised text-text" : "text-muted hover:bg-raised hover:text-text"}`}
                      >
                        <span className="w-5 shrink-0 text-caption tabular-nums">{String(index + 1).padStart(2, "0")}</span>
                        <span className="min-w-0 flex-1 truncate">{city.name}, {city.country}</span>
                        {current && <span className="text-caption text-accent">Listening</span>}
                      </button>
                    </li>
                  );
                })}
              </ol>
            </section>
          )}

          <section aria-labelledby="saved-title" className="mt-5">
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <h3 id="saved-title" className="text-body font-semibold">My setlist</h3>
                <p className="mt-1 text-small text-muted">Saved on this device, in your chosen order.</p>
              </div>
              <button
                type="button"
                disabled={savedCities.length === 0}
                onClick={() => startRoute({ id: "favorites", name: "My setlist", description: "Your saved cities.", cityIds: savedCities.map((city) => city.id) })}
                className="focus-ring min-h-10 shrink-0 rounded-control bg-accent px-3 text-small font-semibold text-accent-ink transition-colors duration-(--duration-fast) hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-40"
              >
                Play setlist
              </button>
            </div>

            {savedCities.length === 0 ? (
              <p className="mt-3 rounded-control border border-dashed border-line px-4 py-4 text-small text-muted">
                No saved cities yet. Open a city and tap the star to add it here.
              </p>
            ) : (
              <ol className="mt-3 space-y-1.5" aria-label="Saved cities in listening order">
                {savedCities.map((city, index) => (
                  <li key={city.id} className="flex items-center gap-1 rounded-control border border-line/70 px-2 py-1.5">
                    <button
                      type="button"
                      onClick={() => onSelectCity(city.id)}
                      className={`focus-ring min-h-10 min-w-0 flex-1 truncate rounded-control px-2 text-left text-small transition-colors duration-(--duration-fast) hover:bg-raised ${selectedCityId === city.id ? "font-semibold text-accent" : "text-text"}`}
                    >
                      {city.name}<span className="text-muted">, {city.country}</span>
                    </button>
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => moveSavedCity(city.id, -1)}
                      aria-label={`Move ${city.name} earlier in the setlist`}
                      className="focus-ring grid h-9 w-9 shrink-0 place-items-center rounded-control text-muted transition-colors duration-(--duration-fast) hover:bg-raised hover:text-text disabled:opacity-30"
                    >
                      <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none"><path d="m3 10 5-5 5 5" stroke="currentColor" strokeWidth="2" /></svg>
                    </button>
                    <button
                      type="button"
                      disabled={index === savedCities.length - 1}
                      onClick={() => moveSavedCity(city.id, 1)}
                      aria-label={`Move ${city.name} later in the setlist`}
                      className="focus-ring grid h-9 w-9 shrink-0 place-items-center rounded-control text-muted transition-colors duration-(--duration-fast) hover:bg-raised hover:text-text disabled:opacity-30"
                    >
                      <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none"><path d="m3 6 5 5 5-5" stroke="currentColor" strokeWidth="2" /></svg>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleSavedCity(city.id)}
                      aria-label={`Remove ${city.name} from saved cities`}
                      className="focus-ring grid h-9 w-9 shrink-0 place-items-center rounded-control text-muted transition-colors duration-(--duration-fast) hover:bg-raised hover:text-error"
                    >
                      <span aria-hidden="true">×</span>
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section aria-labelledby="discover-title" className="mt-6 border-t border-line pt-5">
            <h3 id="discover-title" className="text-body font-semibold">Themed tours</h3>
            <p className="mt-1 text-small text-muted">Routes are built from city traits and the latest local readings.</p>
            <ul className="mt-3 space-y-2">
              {themedRoutes.map((route) => (
                <li key={route.id} className="rounded-control border border-line/70 p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-small font-semibold text-text">{route.name}</p>
                      <p className="mt-0.5 text-caption text-muted">{route.description}</p>
                    </div>
                    <span className="shrink-0 text-caption tabular-nums text-muted">{route.cityIds.length} stops</span>
                  </div>
                  <button
                    type="button"
                    disabled={route.cityIds.length === 0}
                    onClick={() => startRoute(route)}
                    className="focus-ring mt-3 min-h-10 w-full rounded-control border border-line px-3 text-small font-semibold text-text transition-colors duration-(--duration-fast) hover:bg-raised disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {route.cityIds.length === 0 ? "No stops available right now" : `Start ${route.name}`}
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <p className="mt-auto pt-6 text-caption text-muted">Each stop plays that city&apos;s current live-data soundscape. Move through the route at your own pace.</p>
        </div>
      </dialog>
    </>
  );
}
