// Exports a compact summary of every city's DNA (components/soundscape/cityDna.ts) for the music director agent.
// The agent reads this instead of hand-written city profiles, so every city is covered and nothing is a preset.
// Usage (repo root): node scripts/sound/export-city-dna.mjs
// Writes infra/lambda/daily-tone/city-dna.json. Re-run after changing cityDna.ts or traditions.ts.
import { createJiti } from "jiti";
import path from "node:path";
import { readFileSync, writeFileSync } from "node:fs";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const jiti = createJiti(import.meta.url, { alias: { "@": root } });
const { cityDna } = await jiti.import(path.join(root, "components/soundscape/cityDna.ts"));
const cities = JSON.parse(readFileSync(path.join(root, "public/planet/data/cities.json"), "utf8"));

const round = (n) => Math.round(n * 100) / 100;
/** Weights as shares of the pool (top few), so the agent reads "62% city pop" instead of raw weights. */
const shares = (w, top = 4) => {
  const total = Object.values(w).reduce((a, b) => a + b, 0) || 1;
  return Object.fromEntries(Object.entries(w).sort((a, b) => b[1] - a[1]).slice(0, top).map(([k, v]) => [k, round(v / total)]));
};

const out = {};
for (const city of cities) {
  const d = cityDna(city);
  // Only what the director uses, kept small: it is sent to Bedrock on every run
  const mid = (r) => round((r[0] + r[1]) / 2);
  out[city.id] = {
    name: city.name,
    country: city.country,
    region: d.region,
    coastal: city.coastal,
    genres: shares(d.genres, 3),
    feel: shares(d.feel, 2),
    harmony: shares(d.harmony, 2),
    lead: shares(d.lead, 3),
    pace: mid(d.pace),
    space: mid(d.space),
    traits: d.traits.filter((t) => !t.startsWith("its name")).map((t) => t.split(" → ")[1] ?? t),
  };
}
const file = path.join(root, "infra/lambda/daily-tone/city-dna.json");
writeFileSync(file, JSON.stringify(out) + "\n");
console.log(`Wrote ${Object.keys(out).length} city DNA summaries to ${path.relative(root, file)} (${Math.round(JSON.stringify(out).length / 1024)} KB)`);
