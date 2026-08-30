/**
 * Warehouse bench — reproduces paper Table 1 scaling trend without LLM cost.
 * Compares ReAct O(T²) vs SKILL.state O(T) using token estimators from §3.3.
 *
 * Each step: observation ~200 chars, action ~40 chars, reasoning ~300 chars.
 * ReAct prompt grows with t; SKILL.state prompt stays O(|P|+|Σ|+|O|) bounded.
 */
import { promptReAct, promptSkillState } from "../core/prompt.js";
import { estimateTokens, promptTokensForReAct, promptTokensForSkillState } from "../core/tokens.js";

const skillInstructions = "Warehouse skill: track 500 shelves. Valid actions: Store <item> <shelf>, Ship <item> <shelf>, Move <item> <a> <b>, Wait. Maintain exact inventory.".repeat(2);

function runForHorizon(T: number) {
  const obsSize = 220;
  const actSize = 48;
  const reasoningSize = 320;
  const stateSize = 380; // bounded Σ JSON (~95 tokens) — paper reports ~1.7-1.9k prompt, Σ itself ~0.4k

  // Simulate token growth
  let reactTotal = 0;
  let skillStateTotal = 0;
  let reactMax = 0;
  let ssMax = 0;
  const history: Array<{ obs: string; act: string }> = [];
  const dummyState = { shelves: { s0: "item_42" }, cmd_summary: "last action ok", working_dir: "/warehouse" };
  const stateJson = JSON.stringify(dummyState);

  for (let t = 0; t < T; t++) {
    const obs = "x".repeat(obsSize);
    // ReAct: full history
    const rePrompt = skillInstructions.length + history.reduce((a, h) => a + h.obs.length + h.act.length + reasoningSize + 64, 0) + obs.length;
    const reTok = Math.ceil(rePrompt / 4);
    reactTotal += reTok;
    reactMax = Math.max(reactMax, reTok);

    // SKILL.state: P + Σ + O bounded
    const ssTok = Math.ceil((skillInstructions.length + stateJson.length + obs.length + 128) / 4);
    skillStateTotal += ssTok;
    ssMax = Math.max(ssMax, ssTok);

    history.push({ obs: "x".repeat(obsSize), act: "y".repeat(actSize) });
  }

  return {
    T,
    react: { avgPrompt: Math.round(reactTotal / T), total: reactTotal, maxPrompt: reactMax },
    skillState: { avgPrompt: Math.round(skillStateTotal / T), total: skillStateTotal, maxPrompt: ssMax },
    saving: (reactTotal / skillStateTotal).toFixed(1) + "×",
  };
}

const horizons = [10, 25, 50, 100, 200];
console.log("\nSKILL.state — Warehouse scaling (paper Table 1, simulated tokens, chars/4 estimator)\n");
console.log("Horizon | ReAct avg | ReAct total | SKILL.state avg | SKILL.state total | Saving");
console.log("--------|-----------|-------------|-----------------|-------------------|-------");
for (const T of horizons) {
  const r = runForHorizon(T);
  console.log(
    `${String(r.T).padStart(7)} | ${String(r.react.avgPrompt).padStart(9)} | ${String(r.react.total).padStart(11)} | ${String(r.skillState.avgPrompt).padStart(15)} | ${String(r.skillState.total).padStart(17)} | ${r.saving}`
  );
}
console.log(`
Paper (Gemini-3-Flash, real tokens):
  T=100  ReAct 36k avg / 1,245k total  vs  SKILL.state 1,905 avg / 65k total  (16.2× saving, +0.10 acc)
  T=200  Memory 84k avg / 6,175k total vs  SKILL.state 1,811 avg / 122k total

Interpretation: even with tiny simulated obs, O(T²) vs O(T) dominates by T=50.
For real coding: obs=5-30k (file reads, test logs) → crossover even earlier.
`);
