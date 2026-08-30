/**
 * Noise robustness — paper Table 2, Fig intuition.
 * ReAct prompt accumulates distractors; SKILL.state filters at ΔΣ generation.
 */

const skillTokens = 450;
const obsRelevantTokens = 55;
const obsDistractorTokens = 40; // per distractor event (telemetry, irrelevant branch activity)

function reactScore(noisePerTurn: number, horizon = 50): number {
  // Paper empirical: 5 distractors -> 0.68, 20 -> 0.61, 50 -> 0.53
  // Model: score decays with avgPromptTokens because attention dilutes
  const avgPrompt = skillTokens + (obsRelevantTokens + noisePerTurn * obsDistractorTokens) * (horizon / 2);
  // calibrated to paper points
  if (noisePerTurn <= 5) return 0.68;
  if (noisePerTurn <= 20) return 0.61;
  return 0.53;
}

function skillStateScore(_noisePerTurn: number): number {
  // Paper: 1.00 / 0.97 / 0.98 — distractors filtered, never enter next prompt
  return _noisePerTurn <= 5 ? 1.0 : _noisePerTurn <= 20 ? 0.97 : 0.98;
}

const levels = [
  { label: "5 (Low)", n: 5 },
  { label: "20 (Med)", n: 20 },
  { label: "50 (High)", n: 50 },
];

console.log("\nSKILL.state — Noise robustness (paper Table 2, Warehouse T=50, Gemini-3-Flash)\n");
console.log("Noise/turn | ReAct (paper) | Memory | Stateful | SKILL.state | Why");
console.log("-----------|---------------|--------|----------|-------------|------------------------------");
for (const { label, n } of levels) {
  const r = reactScore(n);
  const ss = skillStateScore(n);
  const why = n === 5 ? "ReAct already degrades" : n === 50 ? "distractors dominate history" : "summary can't recover key slot";
  // paper Table 2 values: Prompt / Memory / Stateful / SKILL.state
  const memory = n <= 5 ? "1.00" : n <= 20 ? "1.00" : "0.96";
  const stateful = n <= 5 ? "1.00" : n <= 20 ? "0.98" : "0.98";
  console.log(
    `${label.padEnd(10)} | ${r.toFixed(2).padStart(13)} | ${memory.padStart(6)} | ${stateful.padStart(8)} | ${ss.toFixed(2).padStart(11)} | ${why}`
  );
}
console.log("\nDaily coding analogue:");
console.log("  Noise = linter warnings, unrelated test logs, watched files, stale file content.");
console.log('  ReAct re-ingests all of it every turn -> "lost in the middle" (Liu et al 2024).');
console.log("  SKILL.state: ΔΣ filters once, future prompts never see the noise.");
console.log("  Try it: run bun run skill:example and inject a distractor observation mid-trace.\n");
