# SKILL.state — Applied to Daily Agentic Coding

Faithful TypeScript implementation of Algorithm 1 from the paper + a pilot for coding agents.

## Paper in 30s

Replace `prompt = P + history[0..t] + O_t` (`O(T)` prompt, `O(T²)` total) with:

```
A_t = (P, Σ_t, O_t)           // only immutable spec + current structured state + latest obs
(R_t, ΔΣ_t, a_t) = LLM(A_t)   // CoT is transient
Σ_{t+1} = Σ_t ⊕ ΔΣ_t           // validated merge, null=delete, R_t discarded
```

Result: bounded `O(1)` prompt, `O(T)` cumulative tokens. Paper shows 16× token cut at T=100, 0-step recovery vs 5–8 for ReAct, robustness to 50 distractors/turn.

## Repo Map

```
skill-state/src/core/
  types.ts       — generic Σ, ΔΣ, Algorithm 1 types
  state.ts       — merge operator ⊕ with null-deletion + zod validation
  prompt.ts      — exact prompt templates from Appendix A (ReAct vs SKILL.state)
  runtime.ts     — SkillStateRuntime (Algorithm 1 loop) + metrics
  llm.ts         — LLM adapter interface (plug Gemini/Claude/GPT/Local)
  tokens.ts      — token estimator (for bench without API bill)

skill-state/src/skills/coding/
  skill.md       — P: immutable coding skill spec (instructions)
  schema.ts      — Σ schema (zod) — single static schema for all coding tasks
  schema.json    — JSON Schema export

skill-state/src/bench/
  warehouse.ts   — reproduces Table 1 scaling
  noise.ts       — Table 2 noise robustness
  curve.ts       — O(T²) vs O(T) curve logger

skill-state/src/examples/
  coding-trace.ts — end-to-end live trace: bug-fix task with explicit Σ
```

## Daily-Use Recipe (3 tiers)

### Tier 1 — Prompt-only (use today, no code)

Paste into any agent skill (`AGENT.md` / `SKILL.md`):

```md
Skill Execution State:
```json
{"goal":"...","active_files":[],"tested_hypotheses":[],"findings":[],"test_status":{}}
```
Latest Observation: {last_tool_output}

Rules:
1. Reasoning will be discarded — project everything future-relevant into `state_patch`.
2. Next action must be single tool call.
3. Respond as: ```json {"state_patch": {...}, "action": "Read(foo.ts:12-80)"}```
```

The agent now *must* maintain `Σ`; history is not re-injected.

### Tier 2 — Harness wrapper (this repo)

```ts
import { SkillStateRuntime } from "./src/core/runtime.js";
import { codingSkill } from "./src/skills/coding/skill.js";
import { codingStateSchema, initialCodingState } from "./src/skills/coding/schema.js";

const rt = new SkillStateRuntime({
  skill: codingSkill,            // P
  schema: codingStateSchema,     // validates ΔΣ
  initialState: initialCodingState("Fix login 500 on empty email"),
  llm: myLLM,                    // implements generate(P, Σ, O) -> (R, ΔΣ, action)
  tools: { Read, Grep, Bash },   // executes a_t, returns O_{t+1}
});

await rt.run({ maxSteps: 60 });
// rt.metrics -> avgPrompt, totalTokens, curve for comparison
// rt.state   -> final Σ (sufficient statistic, no history needed)
```

Plug your LLM: implement `LLMAdapter.generate(prompt: string): Promise<{ reasoning: string, state_patch: Record<string, unknown>, action: string }>` .

### Tier 3 — Full OpenCode/Claude integration

Wrap the agent loop: before each LLM call construct `P+Σ+O` only (drop transcript). After call validate `ΔΣ`, apply `⊕`, log `Σ` trace. Keep `Σ` in `.skill-state/trace.jsonl` for audit. This gives LangGraph-like `state` but without the transcript doubling.

## Schema Design Principle (paper §3.1)

> Schema authored once per *domain*, not per task.

CTF used one 5-field schema for 100 tasks. Our coding schema is one schema for all bug-fix / feature / review tasks. Fields are *sufficient statistics* — if you didn't write it to `Σ`, it's gone.

## Limitations (§7)

Do **not** use SKILL.state when:
1. No fixed schema can be defined ahead of time.
2. Earlier `O_t` relevance only becomes clear later (you would have had to commit it blindly).
3. Trajectory *is* the deliverable (audit/debug provenance).

Use `summary + Σ` hybrid there.

## Running

```bash
bun install
bun run demo         # Table 1 reproduction (simulated LLM, no API key)
bun run demo:noise   # Table 2
bun run demo:bench   # token-curve JSON + ASCII plot
bun run skill:example
```
