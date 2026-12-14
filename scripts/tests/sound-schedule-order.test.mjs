import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(resolve(repoRoot, "package.json"));

// The project has no TS test runner; load the pure composer modules with the installed TypeScript compiler.
require.extensions[".ts"] = (mod, filename) => {
  const source = readFileSync(filename, "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    fileName: filename,
  }).outputText;
  mod._compile(output, filename);
};

const { Composer } = require(resolve(repoRoot, "components/soundscape/composer.ts"));
const { createSoundRecipe } = require(resolve(repoRoot, "components/soundscape/recipe.ts"));
const cities = require(resolve(repoRoot, "public/planet/data/cities.json"));
const Tone = await import(pathToFileURL(resolve(repoRoot, "node_modules/tone/build/esm/index.js")).href);
const city = cities.find((entry) => entry.id === "london");

function hatScheduleFor(congestion) {
  const recipe = createSoundRecipe(
    city,
    null,
    null,
    { speedRatio: 0.1, congestion, heavy: 0.5, jam: 0.2 },
    new Date("2026-12-14T08:00:00Z"),
    { moodId: "rainy-cafe" },
  );
  const steps = new Composer(recipe).bar(4).filter((event) => event.part === "hat").map((event) => event.step);
  return { steps, sixteenth: 60 / recipe.tempo / 4 };
}

test("busy-road hi-hat fills satisfy Tone's increasing timeline", () => {
  for (const congestion of [0.3, 1]) {
    const { steps, sixteenth } = hatScheduleFor(congestion);
    const timeline = new Tone.Timeline({ increasing: true });
    assert.doesNotThrow(() => {
      for (const step of steps) timeline.add({ time: step * sixteenth });
    }, `hat times must be monotonic at congestion ${congestion}`);
  }
});
