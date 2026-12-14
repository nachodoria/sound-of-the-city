import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { GetParameterCommand, SSMClient } from "@aws-sdk/client-ssm";
import { collect } from "./collect";
import type { WorldFile } from "./world";

const s3 = new S3Client({});
const BUCKET = process.env.BUCKET_NAME!;
const KEY = process.env.WORLD_KEY ?? "world.json";
const TOMTOM_KEY_PARAM = process.env.TOMTOM_KEY_PARAM;
const ssm = new SSMClient({});

/** The TomTom key lives in SSM Parameter Store (SecureString), never in code or the function's settings. */
let tomtomKey: Promise<string | null> | undefined;
function readTomtomKey(): Promise<string | null> {
  tomtomKey ??= (async () => {
    if (!TOMTOM_KEY_PARAM) return null;
    try {
      const res = await ssm.send(new GetParameterCommand({ Name: TOMTOM_KEY_PARAM, WithDecryption: true }));
      return res.Parameter?.Value?.trim() || null;
    } catch (e) {
      // Not created yet: run without traffic rather than fail the weather
      console.warn(JSON.stringify({ msg: "no TomTom key, skipping traffic", param: TOMTOM_KEY_PARAM, error: (e as { name?: string }).name ?? String(e) }));
      tomtomKey = undefined; // look again next run
      return null;
    }
  })();
  return tomtomKey;
}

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
export async function handler(): Promise<{ freshWeather: number; freshAir: number; freshTraffic: number | null }> {
  const started = Date.now();
  const [previous, key] = await Promise.all([readPrevious(), readTomtomKey()]);
  const { world, freshWeather, freshAir, freshTraffic, noTrafficCoverage, errors } = await collect(previous, key);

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
    places: Object.keys(world.places).length, freshWeather, freshAir, freshTraffic,
    noTrafficCoverage: noTrafficCoverage.length, errors, ms: Date.now() - started,
  };
  if (errors.length) console.warn(JSON.stringify(summary));
  else console.log(JSON.stringify(summary));
  return { freshWeather, freshAir, freshTraffic };
}
