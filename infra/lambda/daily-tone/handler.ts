/**
 * Runs once a day from EventBridge Scheduler (no public URL, so nobody else can make it call Bedrock). Reads the
 * latest world.json and yesterday's tone.json from the bucket, sets today's Tone and writes tone.json next to
 * world.json, where CloudFront serves it. If anything fails, yesterday's file stays and the app hides it after 36 h.
 */
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import type { WorldFile } from "../world-data/world";
import { runTone, type ToneFile } from "./tone";

const s3 = new S3Client({});
const BUCKET = process.env.BUCKET_NAME!;
const WORLD_KEY = process.env.WORLD_KEY ?? "world.json";
const TONE_KEY = process.env.TONE_KEY ?? "tone.json";

async function readJson<T>(key: string): Promise<T | null> {
  try {
    const res = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: key }));
    return JSON.parse(await res.Body!.transformToString()) as T;
  } catch (e) {
    if ((e as { name?: string }).name !== "NoSuchKey") console.warn(JSON.stringify({ msg: `could not read ${key}`, error: String(e) }));
    return null;
  }
}

export async function handler(): Promise<{ cities: string[] }> {
  const started = Date.now();
  const [world, previous] = await Promise.all([readJson<WorldFile>(WORLD_KEY), readJson<ToneFile>(TONE_KEY)]);
  if (!world?.places) throw new Error("world.json is missing, so there is nothing to rank");

  const run = await runTone(world.places, previous?.version === 1 ? previous : null);
  const log = {
    picks: run.picks.map((p) => `${p.cityId} (${p.score})`), turns: run.turns,
    inputTokens: run.inputTokens, outputTokens: run.outputTokens, errors: run.errors, ms: Date.now() - started,
  };
  if (!run.tone) {
    console.warn(JSON.stringify({ msg: "no Tone today, keeping the last file", ...log }));
    return { cities: [] };
  }

  await s3.send(new PutObjectCommand({
    Bucket: BUCKET, Key: TONE_KEY,
    Body: JSON.stringify(run.tone),
    ContentType: "application/json",
    CacheControl: "public, max-age=300",
  }));
  console.log(JSON.stringify({ msg: "tone.json written", cities: run.tone.cities.map((c) => c.cityId), ...log }));
  return { cities: run.tone.cities.map((c) => c.cityId) };
}
