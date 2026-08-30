/**
 * SKILL.state — State merge operator ⊕  (Paper §3.2, Eq. 4)
 * Σ_{t+1} = Σ_t ⊕ ΔΣ_t  with null-deletion semantics.
 * Also: zod validation with rollback on invalid patch (paper §7).
 */
import type { StatePatch } from "./types.js";

export function mergeState<S extends Record<string, unknown>>(
  state: S,
  patch: StatePatch
): S {
  const next: Record<string, unknown> = { ...state };
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) delete next[k];
    else next[k] = v;
  }
  return next as S;
}

/** Validate then merge. Returns { ok, state, error }. Invalid patch does NOT corrupt Σ (§7). */
export function validatedMerge<S extends Record<string, unknown>>(
  state: S,
  patch: StatePatch,
  schema?: import("zod").ZodType<S>
): { ok: true; state: S } | { ok: false; error: string; state: S } {
  const candidate = mergeState(state, patch);
  if (!schema) return { ok: true, state: candidate };
  const parsed = schema.safeParse(candidate);
  if (parsed.success) return { ok: true, state: parsed.data };
  return { ok: false, error: parsed.error.message, state };
}

/** Shallow JSON size as proxy for |Σ| (prompt contribution O(|Σ|), §3.3) */
export function stateTokenEstimate(state: unknown): number {
  const s = JSON.stringify(state);
  // ~4 chars per token heuristic (paper uses tokenizer; this is bench proxy)
  return Math.ceil(s.length / 4);
}
