/**
 * Minimal token estimator — avoids pulling tiktoken for bench.
 * Paper metrics: Avg Prompt Size + Total Tokens Consumed.
 * We estimate via chars/4, consistent across baselines for relative O(T²) vs O(T) comparison.
 */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export function promptTokensForReAct(skillInstructions: string, history: Array<{ obs: string; act: string }>, latestObs: string): number {
  // P + all history + O_t (grows O(t)) — Appendix A.1
  let s = skillInstructions.length + latestObs.length;
  for (const h of history) s += h.obs.length + h.act.length + 32; // framing overhead
  return Math.ceil(s / 4);
}

export function promptTokensForSkillState(skillInstructions: string, state: unknown, latestObs: string): number {
  // O(|P|+|Σ|+|O|) — bounded (§3.3, Eq. 6)
  return Math.ceil((skillInstructions.length + JSON.stringify(state).length + latestObs.length + 64) / 4);
}
