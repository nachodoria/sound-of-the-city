import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { collect } from "./collect";
import type { WorldFile } from "./world";

const s3 = new S3Client({});
const BUCKET = process.env.BUCKET_NAME!;
const KEY = process.env.WORLD_KEY ?? "world.json";

async function readPrevious(): Promise<WorldFile | null> {
  try {
    const res = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: KEY }));
    const json = JSON.parse(await res.Body!.transformToString()) as WorldFile;
    return json?.version === 1 && json.places ? json : null;
  } catch (e) {
    // The first run has no file yet; anything else is logged, and the run carries on without fallbacks
    if ((e as { name?: string }).name !== "NoSuchKey") console.warn(JSON.stringify({ msg: "could not read previous world.json", error: String(e) }));
    return null;
  }
}

/** Runs every hour from EventBridge Scheduler. */
export async function handler(): Promise<{ freshWeather: number; freshAir: number }> {
  const started = Date.now();
  const { world, freshWeather, freshAir, errors } = await collect(await readPrevious());

  // Nothing fresh at all: fail the run (the schedule retries it) and leave the last good file in place
  if (freshWeather === 0 && freshAir === 0) {
    throw new Error(`No conditions fetched: ${errors.join(" | ")}`);
  }

  await s3.send(new PutObjectCommand({
    Bucket: BUCKET, Key: KEY,
    Body: JSON.stringify(world),
    ContentType: "application/json",
    CacheControl: "public, max-age=300",
  }));

  const summary = {
    msg: "world.json written",
    places: Object.keys(world.places).length, freshWeather, freshAir,
    errors, ms: Date.now() - started,
  };
  if (errors.length) console.warn(JSON.stringify(summary));
  else console.log(JSON.stringify(summary));
  return { freshWeather, freshAir };
}
