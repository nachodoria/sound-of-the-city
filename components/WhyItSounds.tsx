"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { GENRES, SAMPLES } from "@/components/soundscape/bands";
import { getSoundEngine } from "@/components/soundscape/engine";
import type { MixLayerId, MixMeterId, RecipeFactor, SoundRecipe } from "@/components/soundscape/recipe";

type Selection =
  | { type: "factor"; id: RecipeFactor["id"] }
  | { type: "part"; id: MixLayerId }
  | { type: "meter"; id: MixMeterId }
  | null;

type BandLayer = {
  id: MixLayerId;
  label: string;
  role: string;
};

type MeterItem = {
  id: MixMeterId;
  label: string;
  value: number;
};

const EMPTY_MUTED: ReadonlySet<MixLayerId> = new Set();

function SpeakerIcon({ muted }: { muted: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor">
      {muted ? (
        <path d="M7.5 2.5 4 5.5H1.5v5H4l3.5 3V2.5Zm2.2 3.1 1.6 1.6 1.6-1.6 1 1-1.6 1.6 1.6 1.6-1 1-1.6-1.6-1.6 1.6-1-1 1.6-1.6-1.6-1.6 1-1Z" />
      ) : (
        <path d="M7.5 2.5 4 5.5H1.5v5H4l3.5 3V2.5Zm3 2.2a4.5 4.5 0 0 1 0 6.6l-.9-.9a3.2 3.2 0 0 0 0-4.8l.9-.9Z" />
      )}
    </svg>
  );
}

/** Interactive "Why it sounds like this" explorer: cross-highlights readings, band layers and mix meters, with live layer muting. */
export function WhyItSounds({ recipe }: { recipe: SoundRecipe }) {
  const engine = getSoundEngine();
  const mutedLayers = useSyncExternalStore(engine.subscribe, engine.getMutedLayers, () => EMPTY_MUTED);
  const [selection, setSelection] = useState<Selection>(null);

  const layers = useMemo<BandLayer[]>(() => {
    const list: BandLayer[] = [
      { id: "chords", label: SAMPLES[recipe.band.chords].label, role: "Chords" },
      { id: "bass", label: SAMPLES[recipe.band.bass].label, role: "Bassline" },
      { id: "lead", label: SAMPLES[recipe.band.lead].label, role: "Melody" },
    ];
    if (GENRES[recipe.band.genre].drums) {
      list.push({ id: "drums", label: "Drums", role: "Rhythm" });
    }
    if (recipe.rain > 0 || recipe.mood.family === "Rain") {
      list.push({ id: "rain", label: "Rain", role: "Weather texture" });
    }
    if (recipe.wind > 0.2) {
      list.push({ id: "wind", label: "Wind", role: "Weather texture" });
    }
    if (recipe.textures.sea > 0.05) {
      list.push({ id: "sea", label: "Sea", role: "City texture" });
    }
    if (recipe.textures.hum > 0.05) {
      list.push({ id: "hum", label: "City hum", role: "City texture" });
    }
    return list;
  }, [recipe]);

  const meters = useMemo<MeterItem[]>(() => {
    const list: MeterItem[] = [];
    if (recipe.traffic) list.push({ id: "traffic", label: "Traffic", value: recipe.traffic.congestion });
    list.push(
      { id: "energy", label: "Energy", value: recipe.energy },
      { id: "brightness", label: "Brightness", value: recipe.brightness },
      { id: "grit", label: "Grit", value: recipe.grit },
      { id: "wetness", label: "Wetness", value: recipe.wetness },
    );
    return list;
  }, [recipe]);

  const activeFactor = selection?.type === "factor"
    ? recipe.factors.find((f) => f.id === selection.id) ?? null
    : null;

  const isFactorHighlighted = (factor: RecipeFactor) => {
    if (!selection) return false;
    if (selection.type === "factor") return factor.id === selection.id;
    if (selection.type === "part") return factor.parts.includes(selection.id);
    return factor.meters.includes(selection.id);
  };

  const isPartHighlighted = (id: MixLayerId) => {
    if (!selection) return false;
    if (selection.type === "part") return id === selection.id;
    if (selection.type === "factor") return activeFactor?.parts.includes(id) ?? false;
    return false;
  };

  const isMeterHighlighted = (id: MixMeterId) => {
    if (!selection) return false;
    if (selection.type === "meter") return id === selection.id;
    if (selection.type === "factor") return activeFactor?.meters.includes(id) ?? false;
    return false;
  };

  const toggleSelection = (next: Exclude<Selection, null>) => {
    setSelection((current) => (current && current.type === next.type && current.id === next.id ? null : next));
  };

  return (
    <details className="disclosure group mt-4 border-t border-line">
      <summary className="focus-ring -mx-2 flex min-h-12 items-center justify-between gap-3 rounded-control px-2 text-small font-semibold transition-colors duration-(--duration-fast) hover:bg-raised">
        Why it sounds like this
        <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4 transition-transform duration-(--duration-base) group-open:rotate-180" fill="none">
          <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="2" />
        </svg>
      </summary>

      <div className="space-y-5 pb-1 pt-2">
        <div className="flex items-center justify-between gap-3">
          <p className="text-caption text-muted">
            Select a reading, part or meter to trace how it shapes the mix.
          </p>
          {selection && (
            <button
              type="button"
              onClick={() => setSelection(null)}
              className="focus-ring shrink-0 rounded-control px-2 py-1 text-caption font-semibold text-accent transition-colors duration-(--duration-fast) hover:bg-raised"
            >
              Clear
            </button>
          )}
        </div>

        <ul className="space-y-1.5" aria-label="Readings and traits shaping the mix">
          {recipe.factors.map((factor) => {
            const highlighted = isFactorHighlighted(factor);
            const expanded = selection?.type === "factor" && selection.id === factor.id;
            const dimmed = selection !== null && !highlighted;

            return (
              <li key={factor.id}>
                <button
                  type="button"
                  aria-pressed={expanded}
                  onClick={() => toggleSelection({ type: "factor", id: factor.id })}
                  className={`focus-ring w-full rounded-control border px-3 py-2 text-left transition-all duration-(--duration-fast) ${
                    highlighted
                      ? "border-accent bg-raised text-text"
                      : "border-line/70 bg-surface text-text hover:border-line hover:bg-raised/70"
                  } ${dimmed ? "opacity-50" : "opacity-100"}`}
                >
                  <span className="flex items-baseline justify-between gap-2 text-small">
                    <span className="flex min-w-0 items-center gap-2 font-semibold">
                      <span
                        aria-hidden="true"
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${highlighted ? "bg-accent" : factor.category === "city" ? "bg-muted/70" : "bg-line"}`}
                      />
                      <span className="truncate">{factor.label}</span>
                    </span>
                    <span className="shrink-0 text-caption text-muted">{factor.effect}</span>
                  </span>
                  <span className="mt-0.5 block pl-3.5 text-caption text-muted">{factor.input}</span>
                  {expanded && (
                    <span className="mt-2 block border-t border-line/70 pt-2 pl-3.5 text-caption text-text">
                      {factor.detail}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>

        <div>
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-small font-semibold">In the band</h2>
            {mutedLayers.size > 0 && (
              <button
                type="button"
                onClick={engine.resetMutedLayers}
                className="focus-ring rounded-control px-2 py-0.5 text-caption font-semibold text-accent transition-colors duration-(--duration-fast) hover:bg-raised"
              >
                Unmute all
              </button>
            )}
          </div>
          <ul className="mt-2 space-y-1" aria-label="Instruments and parts in this city's mix">
            {layers.map((layer) => {
              const highlighted = isPartHighlighted(layer.id);
              const muted = mutedLayers.has(layer.id);
              const dimmed = selection !== null && !highlighted && selection.type !== "meter";

              return (
                <li
                  key={layer.id}
                  className={`flex items-center gap-2 rounded-control border px-2 py-1 transition-all duration-(--duration-fast) ${
                    highlighted ? "border-accent bg-raised" : "border-transparent hover:bg-raised/60"
                  } ${dimmed ? "opacity-50" : "opacity-100"}`}
                >
                  <button
                    type="button"
                    aria-pressed={selection?.type === "part" && selection.id === layer.id}
                    onClick={() => toggleSelection({ type: "part", id: layer.id })}
                    className={`focus-ring flex min-w-0 flex-1 items-baseline justify-between gap-3 rounded-control py-1 text-left text-small ${
                      muted ? "line-through opacity-60" : ""
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2 capitalize">
                      <span
                        aria-hidden="true"
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${highlighted ? "bg-accent" : "bg-transparent"}`}
                      />
                      <span className="truncate">{layer.label}</span>
                    </span>
                    <span className="shrink-0 text-caption text-muted">{layer.role}</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={muted}
                    aria-label={`${muted ? "Unmute" : "Mute"} ${layer.label} (${layer.role})`}
                    title={muted ? `Unmute ${layer.label}` : `Mute ${layer.label}`}
                    onClick={() => engine.toggleLayer(layer.id)}
                    className={`focus-ring inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-control border transition-colors duration-(--duration-fast) ${
                      muted
                        ? "border-accent/70 bg-accent/15 text-accent"
                        : "border-transparent text-muted hover:bg-raised hover:text-text"
                    }`}
                  >
                    <SpeakerIcon muted={muted} />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="space-y-1.5">
          <h2 className="text-small font-semibold">Shape of the mix</h2>
          {meters.map((meter) => {
            const percent = Math.round(Math.min(1, Math.max(0, meter.value)) * 100);
            const highlighted = isMeterHighlighted(meter.id);
            const selected = selection?.type === "meter" && selection.id === meter.id;
            const dimmed = selection !== null && !highlighted && selection.type !== "part";

            return (
              <button
                key={meter.id}
                type="button"
                aria-pressed={selected}
                onClick={() => toggleSelection({ type: "meter", id: meter.id })}
                className={`focus-ring grid w-full grid-cols-[6.5rem_1fr_2.5rem] items-center gap-3 rounded-control border px-2 py-1.5 text-left transition-all duration-(--duration-fast) ${
                  highlighted ? "border-accent bg-raised" : "border-transparent hover:bg-raised/60"
                } ${dimmed ? "opacity-50" : "opacity-100"}`}
              >
                <span className={`text-small ${highlighted ? "font-semibold text-text" : "text-muted"}`}>
                  {meter.label}
                </span>
                <span
                  className="h-1.5 overflow-hidden rounded-full bg-raised"
                  role="meter"
                  aria-label={meter.label}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={percent}
                >
                  <span
                    className={`block h-full rounded-full transition-colors duration-(--duration-fast) ${
                      highlighted ? "bg-accent" : "bg-text/80"
                    }`}
                    style={{ width: `${percent}%` }}
                  />
                </span>
                <span className={`text-right text-small tabular-nums ${highlighted ? "text-text" : "text-muted"}`}>
                  {percent}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </details>
  );
}
