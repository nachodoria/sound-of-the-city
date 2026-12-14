// Simulates 24 hours of songs for a few cities under the same weather and measures how distinct they are.
// Usage: node scripts/sound/simulate-cities.mjs [repoRoot] [--rain] [--json]
//   repoRoot: another checkout to compare (e.g. an older version), defaults to this repo.
// Between-city distance must clearly exceed within-city (hour to hour) distance.
import { createJiti } from "jiti";
import path from "node:path";
import { readFileSync } from "node:fs";

const args = process.argv.slice(2);
const root = path.resolve(args.find((a) => !a.startsWith("--")) ?? ".");
const rainy = args.includes("--rain");
const jiti = createJiti(import.meta.url, { alias: { "@": root } });
const { createSoundRecipe } = await jiti.import(path.join(root, "components/soundscape/recipe.ts"));
const cities = JSON.parse(readFileSync(path.join(root, "public/planet/data/cities.json"), "utf8"));

const CITY_IDS = ["busan", "osaka", "tokyo", "lagos", "reykjavik"];
const DAY = Date.UTC(2026, 11, 16); // a Wednesday

function weatherAt(isDay) {
  return rainy
    ? { condition: "Rain", code: 63, isDay, temperatureC: 12, humidity: 90, cloudCover: 100, precipitationMm: 2.5, snowfallCm: 0, windKmh: 14, gustKmh: 22 }
    : { condition: "Partly cloudy", code: 2, isDay, temperatureC: 18, humidity: 60, cloudCover: 40, precipitationMm: 0, snowfallCm: 0, windKmh: 10, gustKmh: 15 };
}

function localHour(city, date) {
  return Number(new Intl.DateTimeFormat("en-US", { timeZone: city.tz, hour: "numeric", hourCycle: "h23" }).format(date));
}

/** 24 songs per city, one per local hour 0–23, all under the same weather (day from 7 to 18 local). */
const songs = {};
for (const id of CITY_IDS) {
  const city = cities.find((c) => c.id === id);
  songs[id] = [];
  for (let h = 0; h < 24; h++) {
    const date = new Date(DAY + h * 3_600_000);
    const lh = localHour(city, date);
    const r = createSoundRecipe(city, weatherAt(lh >= 7 && lh < 19), { usAqi: 40 }, null, date);
    songs[id][lh] = r;
  }
}

const CAT = ["genreLabel", "scaleName", "feel", "harmony", "chords", "bass", "lead", "motif", "prog", "tonic"];
const NUM = { tempo: 100, swing: 0.67, density: 1, space: 1, width: 1, sea: 1, hum: 1 };
function features(r) {
  return {
    genreLabel: r.genreLabel,
    scaleName: r.scale,
    feel: r.feel ?? "n/a",
    harmony: r.harmony ?? "n/a",
    chords: r.band.chords,
    bass: r.band.bass,
    lead: r.band.lead,
    motif: r.phrase ? `${r.phrase[0].at % 16}:${r.phrase.slice(0, 4).map((h) => h.dur).join("-")}` : "n/a",
    prog: r.progression.join(""),
    tonic: String(r.key.pitchClass),
    tempo: r.tempo,
    swing: r.swing ?? 0,
    density: r.density ?? 1,
    space: r.space ?? 0.5,
    width: r.width ?? 0,
    sea: r.textures?.sea ?? 0,
    hum: r.textures?.hum ?? 0,
  };
}
function distance(a, b) {
  const fa = features(a), fb = features(b);
  let d = 0;
  for (const k of CAT) d += fa[k] === fb[k] ? 0 : 1;
  for (const [k, span] of Object.entries(NUM)) d += Math.min(1, Math.abs(fa[k] - fb[k]) / span);
  return d / (CAT.length + Object.keys(NUM).length);
}
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

const within = {};
for (const id of CITY_IDS) {
  const ds = [];
  for (let i = 0; i < 24; i++) for (let j = i + 1; j < 24; j++) ds.push(distance(songs[id][i], songs[id][j]));
  within[id] = mean(ds);
}
const between = [];
const pairs = {};
for (let a = 0; a < CITY_IDS.length; a++) for (let b = a + 1; b < CITY_IDS.length; b++) {
  const ds = [];
  for (let h = 0; h < 24; h++) ds.push(distance(songs[CITY_IDS[a]][h], songs[CITY_IDS[b]][h]));
  pairs[`${CITY_IDS[a]}–${CITY_IDS[b]}`] = mean(ds);
  between.push(...ds);
}

// Blind identification: describe each song without its city, then guess the city from the other 23 hours
// (nearest average distance). Accuracy near 20% would mean the cities can't be told apart.
let correct = 0, total = 0;
for (const id of CITY_IDS) for (let h = 0; h < 24; h++) {
  let best = null, bestD = Infinity;
  for (const other of CITY_IDS) {
    const ds = songs[other].filter((_, k) => !(other === id && k === h)).map((s) => distance(songs[id][h], s));
    const d = mean(ds);
    if (d < bestD) { bestD = d; best = other; }
  }
  total++;
  if (best === id) correct++;
}

const describe = (r) => `${r.genreLabel} in ${r.key.name}, ${r.feel ?? "straight"} feel, ${r.tempo} BPM, ${r.band.chords}/${r.band.bass}/${r.band.lead}${r.textures?.sea > 0.05 ? ", sea" : ""}${r.textures?.hum > 0.2 ? ", city hum" : ""}`;

console.log(`\n${rainy ? "RAIN" : "Partly cloudy"}, root ${path.relative(process.cwd(), root) || "."}\n`);
console.log("Same local hour, side by side (09:00 and 21:00):");
console.table(CITY_IDS.flatMap((id) => [9, 21].map((h) => ({ city: id, hour: h, ...Object.fromEntries(["genreLabel", "scaleName", "feel", "harmony", "chords", "bass", "lead", "motif", "prog", "tempo"].map((k) => [k, features(songs[id][h])[k]])) }))));
console.log("Within-city distance (hour to hour):", Object.fromEntries(Object.entries(within).map(([k, v]) => [k, v.toFixed(3)])));
console.log("Between-city distance (same hour):", Object.fromEntries(Object.entries(pairs).map(([k, v]) => [k, v.toFixed(3)])));
console.log(`Mean within ${mean(Object.values(within)).toFixed(3)} vs between ${mean(between).toFixed(3)} → ratio ${(mean(between) / mean(Object.values(within))).toFixed(2)}`);
const genreCount = {};
for (const id of CITY_IDS) for (const r of songs[id]) genreCount[r.genreLabel] = (genreCount[r.genreLabel] ?? 0) + 1;
console.log("Genres across all 120 songs (live weather should lead):", Object.fromEntries(Object.entries(genreCount).sort((a, b) => b[1] - a[1])));
console.log(`Blind identification: ${correct}/${total} hours guessed the right city (${Math.round((correct / total) * 100)}%, chance is 20%)`);
console.log("\nBlind one-liners (city hidden), 15:00:");
for (const id of CITY_IDS) console.log(`  ? ${describe(songs[id][15])}   ← ${id}`);
