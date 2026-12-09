// Adds the sound engine's per-city traits to public/planet/data/cities.json:
//   biome          one of the 10 biomes in docs/sound-design.md (hand-assigned below)
//   coastal        true when ocean is within ~40 km, read from the planet's own albedo texture
//   elevation      metres, from the Open-Meteo elevation API (free, no key)
//   densityPerKm2  people per km² in the urban core
//
// Density values are provisional estimates; the plan is to replace them with values sampled from the
// GHSL population grid (EU JRC, CC BY 4.0) so every city uses one definition.
//
// Run: npm run tag:cities   (needs network for the elevation lookup; re-running is safe)
import { readFileSync, writeFileSync } from "node:fs";
import { inflateSync } from "node:zlib";

const CITIES = "public/planet/data/cities.json";
const ALBEDO = "assets/planet/textures/earth_albedo.png";
const HIGHLAND_METRES = 2000;

/** Hand-assigned biomes, informed by each city's Köppen climate and surroundings. */
const BIOME = {
  rainforest: "medellin panama-city manaus abidjan kinshasa kampala colombo kuala-lumpur singapore jakarta hong-kong guangzhou taipei",
  savanna: "guatemala-city san-jose caracas asuncion brasilia dakar bamako accra lagos luanda nairobi johannesburg durban antananarivo mumbai bengaluru kolkata chennai dhaka bangkok hanoi ho-chi-minh-city",
  desert: "las-vegas phoenix lima baghdad riyadh dubai doha cairo marrakesh karachi",
  mediterranean: "los-angeles san-francisco santiago valparaiso marseille madrid barcelona seville valencia lisbon porto rome naples athens istanbul tel-aviv beirut casablanca algiers tunis cape-town perth",
  temperate: "new-york chicago houston seattle austin nashville new-orleans atlanta washington boston detroit toronto montreal vancouver buenos-aires montevideo sao-paulo london manchester liverpool edinburgh glasgow dublin paris lyon milan venice berlin hamburg munich cologne amsterdam brussels zurich vienna prague warsaw krakow budapest copenhagen stockholm belgrade bucharest sofia kyiv tbilisi shanghai beijing chengdu seoul busan tokyo osaka sydney melbourne brisbane auckland",
  steppe: "denver calgary guadalajara monterrey cordoba ankara amman tehran almaty tashkent delhi lahore ulaanbaatar",
  boreal: "anchorage oslo helsinki moscow saint-petersburg",
  polar: "reykjavik",
  highland: "mexico-city bogota quito cusco la-paz addis-ababa kathmandu",
  tropical: "miami honolulu havana kingston san-juan santo-domingo port-au-prince cartagena rio-de-janeiro salvador recife dar-es-salaam denpasar manila",
};

/** People per km², urban core. Provisional estimates (see header). */
const DENSITY = {
  "new-york": 11000, "los-angeles": 3300, chicago: 4600, houston: 1400, miami: 5000, "san-francisco": 7200,
  seattle: 3600, "las-vegas": 1800, denver: 1900, austin: 1200, nashville: 600, "new-orleans": 1500,
  atlanta: 1400, washington: 4400, boston: 5500, detroit: 1800, phoenix: 1200, honolulu: 2200, anchorage: 70,
  toronto: 4400, montreal: 4800, vancouver: 5700, calgary: 1600, "mexico-city": 6100, guadalajara: 6000,
  monterrey: 4000, havana: 2900, kingston: 2000, "san-juan": 2900, "santo-domingo": 10000,
  "port-au-prince": 9000, "guatemala-city": 5000, "san-jose": 5000, "panama-city": 2000, bogota: 13500,
  medellin: 7000, cartagena: 3500, caracas: 4500, quito: 4000, lima: 3200, cusco: 2500, "la-paz": 2500,
  santiago: 8000, valparaiso: 3000, "buenos-aires": 14000, cordoba: 2300, montevideo: 2500, asuncion: 4500,
  "sao-paulo": 7400, "rio-de-janeiro": 5300, salvador: 4100, recife: 7000, brasilia: 500, manaus: 2000,
  london: 5700, manchester: 4800, liverpool: 4400, edinburgh: 1900, glasgow: 3500, dublin: 4800,
  paris: 15000, marseille: 3600, lyon: 8000, madrid: 5400, barcelona: 16000, seville: 4900, valencia: 5900,
  lisbon: 5100, porto: 5700, rome: 2200, milan: 7700, naples: 8000, venice: 2500, berlin: 4100,
  hamburg: 2400, munich: 4700, cologne: 2600, amsterdam: 5000, brussels: 7400, zurich: 4700, vienna: 4600,
  prague: 2700, warsaw: 3500, krakow: 2400, budapest: 3300, copenhagen: 7000, stockholm: 5000, oslo: 1600,
  helsinki: 3000, reykjavik: 480, athens: 7500, belgrade: 3500, bucharest: 7800, sofia: 3500, kyiv: 3500,
  moscow: 4900, "saint-petersburg": 3800, istanbul: 8000, ankara: 3500, "tel-aviv": 8500, beirut: 15000,
  amman: 4000, baghdad: 8000, tehran: 11000, riyadh: 3000, dubai: 3500, doha: 3000, tbilisi: 2500,
  almaty: 3000, tashkent: 7000, cairo: 19000, casablanca: 14000, marrakesh: 4500, algiers: 7000,
  tunis: 8000, dakar: 12000, bamako: 7000, accra: 8000, abidjan: 7000, lagos: 13000, kinshasa: 10000,
  luanda: 7000, "addis-ababa": 6000, nairobi: 6000, kampala: 8500, "dar-es-salaam": 5000,
  johannesburg: 3000, "cape-town": 1500, durban: 1600, antananarivo: 12000, mumbai: 24000, delhi: 12000,
  bengaluru: 10000, kolkata: 24000, chennai: 20000, karachi: 15000, lahore: 10000, dhaka: 30000,
  kathmandu: 20000, colombo: 13000, bangkok: 5000, hanoi: 8000, "ho-chi-minh-city": 9000,
  "kuala-lumpur": 7000, singapore: 8000, jakarta: 15000, denpasar: 6000, manila: 42000, "hong-kong": 25000,
  shanghai: 15000, beijing: 10000, guangzhou: 9000, chengdu: 8000, taipei: 9600, seoul: 16000, busan: 4400,
  tokyo: 15000, osaka: 12000, ulaanbaatar: 2000, sydney: 2100, melbourne: 1600, brisbane: 1000,
  perth: 1000, auckland: 1300,
};

/** Coastal overrides where ~20 km texture pixels get it wrong. */
const COASTAL_OVERRIDE = { venice: true, "panama-city": true, "hong-kong": true, singapore: true };

function decodePalettePng(path) {
  const data = readFileSync(path);
  let offset = 8;
  let width = 0;
  let height = 0;
  let palette = [];
  const idat = [];
  while (offset < data.length) {
    const length = data.readUInt32BE(offset);
    const type = data.toString("latin1", offset + 4, offset + 8);
    const chunk = data.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      width = chunk.readUInt32BE(0);
      height = chunk.readUInt32BE(4);
      if (chunk[8] !== 8 || chunk[9] !== 3) throw new Error(`${path} must be an 8-bit palette PNG`);
    } else if (type === "PLTE") {
      for (let i = 0; i < chunk.length; i += 3) palette.push([chunk[i], chunk[i + 1], chunk[i + 2]]);
    } else if (type === "IDAT") {
      idat.push(chunk);
    }
    offset += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const pixels = new Uint8Array(width * height);
  let prev = new Uint8Array(width);
  for (let y = 0, o = 0; y < height; y++) {
    const filter = raw[o++];
    const line = Uint8Array.from(raw.subarray(o, o + width));
    o += width;
    for (let x = 0; x < width; x++) {
      const a = x > 0 ? line[x - 1] : 0;
      const b = prev[x];
      const c = x > 0 ? prev[x - 1] : 0;
      if (filter === 1) line[x] = (line[x] + a) & 255;
      else if (filter === 2) line[x] = (line[x] + b) & 255;
      else if (filter === 3) line[x] = (line[x] + ((a + b) >> 1)) & 255;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        line[x] = (line[x] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255;
      }
    }
    pixels.set(line, y * width);
    prev = line;
  }
  return { width, height, palette, pixels };
}

const isOcean = ([r, g, b]) => b > 150 && b > r + 60 && b > g + 30;

async function fetchElevations(cities) {
  const result = [];
  for (let i = 0; i < cities.length; i += 100) {
    const batch = cities.slice(i, i + 100);
    const url = new URL("https://api.open-meteo.com/v1/elevation");
    url.searchParams.set("latitude", batch.map((c) => c.lat).join(","));
    url.searchParams.set("longitude", batch.map((c) => c.lon).join(","));
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Elevation lookup failed: ${response.status}`);
    const { elevation } = await response.json();
    if (!Array.isArray(elevation) || elevation.length !== batch.length) throw new Error("Unexpected elevation response");
    result.push(...elevation);
  }
  return result;
}

const cities = JSON.parse(readFileSync(CITIES, "utf8"));
const biomeOf = new Map();
for (const [biome, ids] of Object.entries(BIOME)) {
  for (const id of ids.split(" ")) {
    if (biomeOf.has(id)) throw new Error(`${id} has two biomes`);
    biomeOf.set(id, biome);
  }
}
const missing = cities.filter((c) => !biomeOf.has(c.id) || DENSITY[c.id] === undefined).map((c) => c.id);
if (missing.length) throw new Error(`Missing biome or density for: ${missing.join(", ")}`);

const albedo = decodePalettePng(ALBEDO);
const elevations = await fetchElevations(cities);
const counts = {};

const tagged = cities.map((city, index) => {
  const px = Math.floor(((city.lon + 180) / 360) * albedo.width);
  const py = Math.floor(((90 - city.lat) / 180) * albedo.height);
  let coastal = false;
  for (let dy = -2; dy <= 2 && !coastal; dy++) {
    for (let dx = -2; dx <= 2 && !coastal; dx++) {
      const y = Math.min(albedo.height - 1, Math.max(0, py + dy));
      const x = (px + dx + albedo.width) % albedo.width;
      coastal = isOcean(albedo.palette[albedo.pixels[y * albedo.width + x]]);
    }
  }
  coastal = COASTAL_OVERRIDE[city.id] ?? coastal;
  const elevation = Math.round(elevations[index]);
  const biome = elevation >= HIGHLAND_METRES ? "highland" : biomeOf.get(city.id);
  counts[biome] = (counts[biome] ?? 0) + 1;
  const { id, name, country, lat, lon, tz } = city;
  return { id, name, country, lat, lon, tz, biome, coastal, elevation, densityPerKm2: DENSITY[city.id] };
});

writeFileSync(CITIES, `[\n${tagged.map((c) => JSON.stringify(c)).join(",\n")}\n]\n`);
console.log(`Tagged ${tagged.length} cities. Coastal: ${tagged.filter((c) => c.coastal).length}.`, counts);
