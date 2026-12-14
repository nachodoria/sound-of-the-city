import { inflateSync } from "node:zlib";
import type { City, Traffic } from "./world";

// TomTom Traffic Flow raster tiles: free up to 200,000 tiles a month, no credit card (docs.tomtom.com/pricing).
// One 512 px tile per place per hourly run is 164 × 24 × 31 ≈ 122,000 a month.
//
// A tile in the "relative0" style colours every major road by its current speed against its free-flow speed.
// We count the road pixels of each colour inside a circle around the city centre and turn them into
// one city-wide number. That covers far more road than a single point query (the 20,000-a-month
// Flow Segment API), and costs one request per city.

const ZOOM = 10; // a tile is about 39 km wide at the equator, 28 km in Paris, so the city fits in it
const TILE_PX = 512;
const RADIUS_KM = 12;
/** Fewer road pixels than this means the tile has no traffic coverage for this place. */
const MIN_ROAD_PX = 150;
const CONCURRENCY = 8;

/** relative0 legend: speed as a share of free-flow speed. Main, outline and dash colours per band. */
const BANDS: { ratio: number; band: "free" | "slow" | "heavy" | "jam" | "closed"; colors: number[] }[] = [
  { ratio: 0.875, band: "free", colors: [0x2eab30, 0x245723] }, // ≥ 0.75
  { ratio: 0.55, band: "slow", colors: [0xf1bf40, 0xe87b3d, 0xf1a828] }, // 0.35–0.75
  { ratio: 0.25, band: "heavy", colors: [0xf18237, 0xdf4b15, 0xec6736] }, // 0.15–0.35
  { ratio: 0.075, band: "jam", colors: [0xe70704, 0xa50704, 0xcc0704] }, // < 0.15
  { ratio: 0, band: "closed", colors: [0xc1272d] },
];
const PALETTE = BANDS.flatMap((b, i) => b.colors.map((c) => ({ i, r: c >> 16, g: (c >> 8) & 255, b: c & 255 })));
/** Squared RGB distance under which an anti-aliased pixel still counts as a legend colour. */
const MATCH = 40 * 40;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Web Mercator tile and the pixel of a place inside it. */
export function tileFor(lat: number, lon: number, zoom = ZOOM) {
  const n = 2 ** zoom;
  const x = ((lon + 180) / 360) * n;
  const s = Math.sin((lat * Math.PI) / 180);
  const y = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n;
  const tx = Math.floor(x), ty = Math.floor(y);
  const kmPerPx = (40075 * Math.cos((lat * Math.PI) / 180)) / n / TILE_PX;
  return { x: tx, y: ty, px: (x - tx) * TILE_PX, py: (y - ty) * TILE_PX, kmPerPx };
}

/** Decode an 8-bit, non-interlaced PNG (truecolour, truecolour + alpha, or palette) to RGBA. */
export function decodePng(buf: Buffer): { width: number; height: number; rgba: Uint8Array } {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error("not a PNG");
  let pos = 8, width = 0, height = 0, depth = 0, type = 0, interlace = 0;
  let palette: Buffer | null = null, alpha: Buffer | null = null;
  const idat: Buffer[] = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const kind = buf.toString("ascii", pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (kind === "IHDR") {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4);
      depth = data[8]; type = data[9]; interlace = data[12];
    } else if (kind === "PLTE") palette = data;
    else if (kind === "tRNS") alpha = data;
    else if (kind === "IDAT") idat.push(data);
    else if (kind === "IEND") break;
    pos += 12 + len;
  }
  const channels = ({ 2: 3, 3: 1, 6: 4 } as Record<number, number>)[type];
  if (depth !== 8 || !channels || interlace) throw new Error(`unsupported PNG (depth ${depth}, type ${type}, interlace ${interlace})`);
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const px = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const out = y * stride;
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? px[out + i - channels] : 0;
      const b = y > 0 ? px[out - stride + i] : 0;
      const c = y > 0 && i >= channels ? px[out - stride + i - channels] : 0;
      let v = line[i];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      px[out + i] = v & 255;
    }
  }
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    if (type === 3) {
      const k = px[i];
      rgba.set([palette![k * 3], palette![k * 3 + 1], palette![k * 3 + 2], alpha && k < alpha.length ? alpha[k] : 255], i * 4);
    } else {
      const k = i * channels;
      rgba.set([px[k], px[k + 1], px[k + 2], channels === 4 ? px[k + 3] : 255], i * 4);
    }
  }
  return { width, height, rgba };
}

/** Count legend-coloured road pixels within RADIUS_KM of the place and summarise them. */
export function readTile(png: Buffer, at: { px: number; py: number; kmPerPx: number }, time: string): Traffic | null {
  const { width, height, rgba } = decodePng(png);
  const scale = width / TILE_PX; // in case TomTom sends another size
  const r = RADIUS_KM / at.kmPerPx * scale;
  const cx = at.px * scale, cy = at.py * scale;
  const counts = BANDS.map(() => 0);
  for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(height, Math.ceil(cy + r)); y++) {
    for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(width, Math.ceil(cx + r)); x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) continue;
      const k = (y * width + x) * 4;
      if (rgba[k + 3] < 160) continue;
      let best = -1, bestD = MATCH;
      for (const c of PALETTE) {
        const d = (rgba[k] - c.r) ** 2 + (rgba[k + 1] - c.g) ** 2 + (rgba[k + 2] - c.b) ** 2;
        if (d < bestD) { bestD = d; best = c.i; }
      }
      if (best >= 0) counts[best]++;
    }
  }
  const road = counts.reduce((a, b) => a + b, 0);
  if (road < MIN_ROAD_PX) return null;
  const share = (band: string) => round(counts[BANDS.findIndex((b) => b.band === band)] / road);
  const speedRatio = round(counts.reduce((sum, n, i) => sum + n * BANDS[i].ratio, 0) / road);
  return {
    time,
    speedRatio,
    congestion: round(1 - share("free")),
    free: share("free"), slow: share("slow"), heavy: share("heavy"), jam: share("jam"), closed: share("closed"),
    roadPixels: road,
  };
}

const round = (v: number) => Math.round(v * 1000) / 1000;

async function getTile(url: string, attempts = 3): Promise<Buffer> {
  let last: unknown;
  for (let i = 0; i < attempts; i++) {
    if (i > 0) await sleep(1000 * 3 ** (i - 1));
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
      if (res.ok) return Buffer.from(await res.arrayBuffer());
      const body = (await res.text()).slice(0, 200);
      last = new Error(`HTTP ${res.status} from TomTom: ${body}`);
      if (res.status !== 429 && res.status < 500) break; // a bad key or request won't get better
    } catch (e) {
      last = e;
    }
  }
  throw last;
}

export type FetchedTraffic = { values: Map<string, Traffic>; noCoverage: string[]; errors: string[] };

/** One flow tile per place, a few at a time. A place without roads on its tile is listed in noCoverage. */
export async function fetchTraffic(places: City[], key: string): Promise<FetchedTraffic> {
  const values = new Map<string, Traffic>(), noCoverage: string[] = [], errors: string[] = [];
  const time = new Date().toISOString();
  let next = 0;
  const worker = async () => {
    while (next < places.length) {
      const p = places[next++];
      const t = tileFor(p.lat, p.lon);
      const url = `https://api.tomtom.com/traffic/map/4/tile/flow/relative0/${ZOOM}/${t.x}/${t.y}.png?tileSize=${TILE_PX}&key=${encodeURIComponent(key)}`;
      try {
        const traffic = readTile(await getTile(url), t, time);
        if (traffic) values.set(p.id, traffic);
        else noCoverage.push(p.id);
      } catch (e) {
        // Never log the URL: it carries the key
        errors.push(`${p.id}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  // A wrong or exhausted key fails every place the same way: report it once
  if (errors.length === places.length) return { values, noCoverage, errors: [`all places: ${errors[0].split(": ").slice(1).join(": ")}`] };
  return { values, noCoverage, errors };
}
