/**
 * O(T²) vs O(T) curve logger — outputs JSON for plotting + ASCII sparkline.
 */
import { writeFileSync } from "node:fs";

const Tmax = 200;
const skillBase = 520; // |P|+|Σ| base tokens
const obs = 60;
const reasoningOverhead = 95;
const obsWithNoise = 60;

let reactCurve: Array<{ t: number; avgPrompt: number; total: number; prompt: number }> = [];
let ssCurve: Array<{ t: number; avgPrompt: number; total: number; prompt: number }> = [];

let reactTotal = 0;
let ssTotal = 0;
let reactHistoryTokens = 0;

for (let t = 1; t <= Tmax; t++) {
  reactHistoryTokens += obs + reasoningOverhead + 15; // act size
  const reactPrompt = skillBase + reactHistoryTokens;
  reactTotal += reactPrompt;
  reactCurve.push({ t, prompt: reactPrompt, total: reactTotal, avgPrompt: Math.round(reactTotal / t) });

  const ssPrompt = skillBase + obsWithNoise; // bounded
  ssTotal += ssPrompt;
  ssCurve.push({ t, prompt: ssPrompt, total: ssTotal, avgPrompt: Math.round(ssTotal / t) });
}

// ASCII
function sparkline(vals: number[], width = 48, height = 8): string {
  const max = Math.max(...vals);
  const min = Math.min(...vals);
  const range = max - min || 1;
  const step = Math.max(1, Math.floor(vals.length / width));
  const sampled: number[] = [];
  for (let i = 0; i < vals.length; i += step) sampled.push(vals[i]);
  const rows: string[] = [];
  for (let r = height - 1; r >= 0; r--) {
    let line = "";
    for (const v of sampled) {
      const norm = (v - min) / range;
      line += norm * height > r ? "█" : norm * height > r - 0.5 ? "▄" : " ";
    }
    rows.push(line);
  }
  return rows.join("\n");
}

console.log("\nSKILL.state — Cumulative token curve  (simulated, chars/4)\n");
console.log("ReAct prompt/t (O(t), triangular):");
console.log(sparkline(reactCurve.map((c) => c.prompt)));
console.log("\nSKILL.state prompt/t (O(1), flat):");
console.log(sparkline(ssCurve.map((c) => c.prompt)));
console.log(`\nAt T=${Tmax}: ReAct total ~${reactTotal.toLocaleString()} tok  vs  SKILL.state ~${ssTotal.toLocaleString()} tok  (${(reactTotal / ssTotal).toFixed(1)}× saving)`);

const out = { meta: { skillBase, obs, reasoningOverhead, Tmax }, reactCurve, ssCurve };
writeFileSync("skill-state/trace-curve.json", JSON.stringify(out, null, 2));
console.log("\nWrote skill-state/trace-curve.json (plot with any chart tool)\n");
