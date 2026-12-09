// Runs the world data job on this machine against the real Open-Meteo APIs, without AWS, and writes
// infra/.out/world.json. Run it again to see the keep-the-last-value fallback read the previous file.
//
//   npm run world:local           (from infra/)

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { collect } from "../lambda/world-data/collect";
import type { WorldFile } from "../lambda/world-data/world";

async function main() {
  const out = path.join(__dirname, "..", ".out", "world.json");
  const previous = await readFile(out, "utf8").then((s) => JSON.parse(s) as WorldFile).catch(() => null);
  const started = Date.now();
  const r = await collect(previous);
  await mkdir(path.dirname(out), { recursive: true });
  await writeFile(out, JSON.stringify(r.world, null, 2));
  const sample = Object.entries(r.world.places).slice(0, 3)
    .map(([id, p]) => `${id}: ${p.weather?.condition}, ${p.weather?.temperatureC}°C, US AQI ${p.air?.usAqi}`);
  console.log(`Wrote ${out} in ${Date.now() - started} ms`);
  console.log(`${Object.keys(r.world.places).length} places, fresh weather ${r.freshWeather}, fresh air ${r.freshAir}`);
  console.log(sample.join("\n"));
  if (r.errors.length) console.log("Errors:\n" + r.errors.join("\n"));
}

main().catch((e) => { console.error(e); process.exit(1); });
