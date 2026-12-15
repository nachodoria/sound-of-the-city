/**
 * Sets today's Tone on this machine, the same way the daily Lambda does, and writes infra/.out/tone.json.
 * It reads the live world.json from CloudFront and yesterday's picks from the last local run.
 *
 *   npm run tone:local -- --dry                      rank and pick only: no Bedrock, no AWS needed
 *   AWS_PROFILE=sound-of-the-city AWS_REGION=us-east-1 npm run tone:local   one real Bedrock request (~$0.002)
 *
 * To try it in the app, copy the file to public/tone.json and set NEXT_PUBLIC_TONE_URL=/tone.json in .env.local.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { WorldFile } from "../lambda/world-data/world";
import { runTone, type ToneFile } from "../lambda/daily-tone/tone";

const WORLD_URL = process.env.WORLD_DATA_URL ?? "https://dpx5vtpk0k5pa.cloudfront.net/world.json";
const OUT = path.join(__dirname, "..", ".out", "tone.json");
const dryRun = process.argv.includes("--dry");

async function main() {
  const world = (await (await fetch(WORLD_URL)).json()) as WorldFile;
  const previous = existsSync(OUT) ? (JSON.parse(readFileSync(OUT, "utf8")) as ToneFile) : null;
  const run = await runTone(world.places, previous, { dryRun });

  console.log("Picked:");
  for (const p of run.picks) console.log(`  ${p.cityId} (score ${p.score}): ${p.facts.join("; ")}`);
  if (run.errors.length) console.log("Errors:", run.errors);
  if (dryRun) return;
  console.log(`Bedrock: ${run.turns} request(s), ${run.inputTokens} input + ${run.outputTokens} output tokens`);
  if (!run.tone) return console.log("No Tone written.");
  mkdirSync(path.dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify(run.tone, null, 2) + "\n");
  for (const c of run.tone.cities) console.log(`\n${c.cityId}: ${c.title}\n  ${c.note}\n  ${c.evidence.join(" | ")}`);
  console.log(`\nWrote ${OUT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
