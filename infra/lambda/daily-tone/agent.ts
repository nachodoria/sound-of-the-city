/**
 * The Tone agent: one Bedrock Converse request a day for the two cities that changed the most. Their briefs (live
 * conditions, City DNA and the facts rank.ts found) go in the request, and the model must answer through the
 * submit_tone tool, so a normal day is exactly one request. A direction that fails validation gets one more turn.
 * It never writes notes: the browser's composer does, and live data still leads (see direction.ts and song.ts).
 */
import {
  BedrockRuntimeClient, ConverseCommand,
  type ContentBlock, type ConverseCommandOutput, type Message, type Tool, type ToolResultContentBlock,
} from "@aws-sdk/client-bedrock-runtime";
import cityDnaJson from "./city-dna.json";
import { DIRECTION_SCHEMA, parseDirection, type Direction } from "./direction";
import type { Ranked } from "./rank";
import type { Place } from "../world-data/world";

/** Nova 2 Lite: the cheapest model that stayed factual in our tests (Nova Micro and Nova Lite v1 made facts up). */
export const DEFAULT_MODEL_ID = "us.amazon.nova-2-lite-v1:0";
/** The first answer plus one retry for rejected cities, never more */
const MAX_TURNS = 2;
const MAX_TOKENS = 1200;

export type ToneInput = {
  picks: Ranked[];
  places: Record<string, Place>;
  modelId?: string;
  client?: BedrockRuntimeClient;
};

export type ToneResult = {
  directions: Record<string, Direction>;
  turns: number;
  inputTokens: number;
  outputTokens: number;
};

export const CITY_DNA = cityDnaJson as Record<string, Record<string, unknown> & { name: string; country: string }>;

// Short on purpose: every token here is paid for every day.
const SYSTEM = `You set "Today's Tone" in "Sound of the City": once a day, the two cities whose weather changed the most get a headline, one line of liner notes and gentle nudges to their song. You don't write music; you nudge the odds the engine already uses. The Tone lasts 24 hours.
Rules:
1. Live conditions lead. Nudges must agree with the weather and air; never make a storm calm or bad air fresh.
2. The city's DNA chooses within that: lean on its usual genres, feel, harmony and lead. Nudges are gentle (0.7–1.5).
3. Tell the change, using only the given facts (the "changed" list first). Never invent numbers, events or weather: no mist, fog or drizzle unless the brief says so, and heavy rain is not drizzle.
4. No clock times or parts of the day. No stereotypes or claims about local culture.
5. Title ≤ 60 chars, no city name. Note: one sentence ≤ 200 chars. Evidence: up to 3 short plain facts, copied from the brief.
Answer with submit_tone, one direction per city.`;

const TOOLS: Tool[] = [{
  toolSpec: {
    name: "submit_tone",
    description: "One direction per city. Returns accepted and rejected.",
    inputSchema: { json: { type: "object", properties: { directions: { type: "array", items: DIRECTION_SCHEMA } }, required: ["directions"] } },
  },
}];

/** Everything the agent needs about one city, in one compact object (about 250 tokens). */
function cityBrief(pick: Ranked, places: Record<string, Place>) {
  const p = places[pick.cityId];
  const w = p?.weather;
  return {
    cityId: pick.cityId,
    changed: pick.facts,
    now: w ? { sky: w.condition, day: w.isDay, tempC: Math.round(w.temperatureC), rainMm: w.precipitationMm, windKmh: Math.round(w.windKmh) } : "missing",
    airUsAqi: p?.air?.usAqi ?? "missing",
    dna: CITY_DNA[pick.cityId],
  };
}

/** Throws only if Bedrock itself fails; the caller then keeps yesterday's tone.json. */
export async function setTone(input: ToneInput): Promise<ToneResult> {
  const client = input.client ?? new BedrockRuntimeClient({ maxAttempts: 4, retryMode: "adaptive" });
  const wanted = new Set(input.picks.map((p) => p.cityId));
  const directions: Record<string, Direction> = {};
  const messages: Message[] = [{
    role: "user",
    content: [{ text: `Set today's Tone for these cities. Briefs:\n${JSON.stringify(input.picks.map((p) => cityBrief(p, input.places)))}` }],
  }];
  let turns = 0, inputTokens = 0, outputTokens = 0;
  let force = true;

  while (turns < MAX_TURNS && Object.keys(directions).length < wanted.size) {
    turns++;
    const request = (forced: boolean) => new ConverseCommand({
      modelId: input.modelId ?? DEFAULT_MODEL_ID,
      system: [{ text: SYSTEM }],
      messages,
      toolConfig: { tools: TOOLS, ...(forced ? { toolChoice: { tool: { name: "submit_tone" } } } : {}) },
      inferenceConfig: { maxTokens: MAX_TOKENS, temperature: 0.6 },
    });
    let res: ConverseCommandOutput;
    try {
      res = await client.send(request(force));
    } catch (e) {
      // A model that can't be forced to one tool: ask normally once (the prompt still says to answer with it)
      if (!(force && (e as { name?: string }).name === "ValidationException")) throw e;
      force = false;
      res = await client.send(request(false));
    }
    inputTokens += res.usage?.inputTokens ?? 0;
    outputTokens += res.usage?.outputTokens ?? 0;
    const reply = res.output?.message;
    if (!reply) break;
    messages.push(reply);

    const results: ContentBlock[] = [];
    for (const block of reply.content ?? []) {
      const use = block.toolUse;
      if (!use?.toolUseId || use.name !== "submit_tone") continue;
      const accepted: string[] = [];
      const rejected: { cityId: unknown; reason: string }[] = [];
      const raw = (use.input as { directions?: unknown } | undefined)?.directions;
      for (const d of Array.isArray(raw) ? raw : []) {
        const cityId = (d as { cityId?: unknown })?.cityId;
        if (typeof cityId !== "string" || !wanted.has(cityId)) { rejected.push({ cityId, reason: "not one of today's cities" }); continue; }
        const parsed = parseDirection(d);
        const name = CITY_DNA[cityId]?.name;
        if (!parsed) { rejected.push({ cityId, reason: "needs a title and a note" }); continue; }
        if (name && parsed.title.toLowerCase().includes(name.toLowerCase())) { rejected.push({ cityId, reason: "title must not name the city" }); continue; }
        directions[cityId] = parsed;
        accepted.push(cityId);
      }
      const json = { accepted, rejected, stillMissing: [...wanted].filter((id) => !directions[id]) };
      results.push({ toolResult: { toolUseId: use.toolUseId, content: [{ json } as ToolResultContentBlock] } });
    }
    if (Object.keys(directions).length >= wanted.size) break;
    messages.push(results.length
      ? { role: "user", content: results }
      : { role: "user", content: [{ text: `Answer with submit_tone for: ${[...wanted].filter((id) => !directions[id]).join(", ")}.` }] });
    force = true;
  }

  return { directions, turns, inputTokens, outputTokens };
}
