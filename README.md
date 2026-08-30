# SKILL.state for Daily Agentic Coding

> **Whiteboard, not notebook.** A TypeScript runtime that keeps agentic coding cheap and correct at step 100 — by keeping a tiny structured `Σ` instead of re-reading 100 messages.

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)
[![Paper: CC BY 4.0](https://img.shields.io/badge/paper-CC%20BY%204.0-blue.svg)](https://arxiv.org/html/2608.26263v1)
[![Bun](https://img.shields.io/badge/bun-%3E%3D1.0-black.svg)](https://bun.sh)

**Try in 30 seconds (no API key):**
```bash
bun install
bun run demo          # Table 1 — O(T²) vs O(T) scaling
bun run demo:noise    # Table 2 — stays 0.98 when ReAct drops to 0.53
bun run demo:bench    # ASCII curve + trace-curve.json
bun run skill:example # Live bug-fix trace (noise + external drift, 0-step recovery)
bun test              # 3/3 — merge ⊕, rollback, flat prompt invariant
```

---

## Why this exists (ELI5)

Normal agents carry a **giant notebook** — they re-read *everything* they ever saw before each step. At step 50 the notebook is huge, slow, and confused by old garbage.

This repo gives them a **tiny whiteboard** (`Σ`) instead:

```
Goal: fix login 500 | Files: login.ts | Fact: empty email crashes DB | Tests: 12 passed
```

Each step sees only `Instructions + Whiteboard + What just happened`. Thinking is thrown away, only the whiteboard update survives. That is `A_t = (P, Σ_t, O_t)` from the paper — bounded `O(1)` prompt, `O(T)` total tokens.

---

## What the paper proved

**Paper:** [SKILL.state: Scalable Long-Horizon Agent Skills](https://arxiv.org/html/2608.26263v1) — Badhe, Tiwari, Chung (Google, Aug 2026), `arXiv:2608.26263v1`, CC BY 4.0

| Horizon | ReAct (notebook) | SKILL.state (whiteboard) |
|---|---|---|
| T=100 | 36k avg / 1,245k total, 0.84 acc | **1,905 avg / 65k total, 0.94 acc (16.2× cheaper)** |
| T=200 | 6,175k total (Memory) | **122k total** |
| 50 distractors/turn | 0.53 | **0.98** — distractors filtered at `ΔΣ` |
| External edit (drift) | hallucinates 5–8 steps | **0 steps** — whiteboard updated immediately |
| CTF benchmark | 41.8% | **54.2% (+12.4)** |

This repo reproduces the curves without an LLM bill (`skill-state/src/bench/`).

---

## Repo map

```
skill-state/src/core/
  types.ts    — A_t, (R_t,ΔΣ_t,a_t) types (§3)
  state.ts    — Σ_{t+1}=Σ_t⊕ΔΣ_t with null-deletion + zod rollback (§7)
  prompt.ts   — Appendix A.1 ReAct vs A.4 SKILL.state prompts
  runtime.ts  — Algorithm 1 loop
  llm.ts      — LLMAdapter (plug Claude/Gemini/GPT)
  tokens.ts   — O(1) vs O(T) estimators

skill-state/src/skills/coding/
  skill.md    — P (immutable, once per domain — not per task, §3.1)
  schema.ts   — Σ schema (one schema for all coding tasks, like CTF's 5 fields for 100 tasks)

skill-state/src/bench/    — warehouse/noise/curve (Tables 1-2)
skill-state/src/examples/ — coding-trace.ts (live trace)
```

---

## Use it today (3 tiers)

### Tier 1 — No code. Use in any agent *right now*.

Paste into `AGENT.md` / `SKILL.md`:
```md
Skill Execution State: ```json {"goal":"...","active_files":[],"tested_hypotheses":[],"findings":[],"test_status":{}}```
Latest Observation: {last_tool_output}
Rules: reasoning will be discarded — put everything future-relevant in state_patch. Reply as ```json {"state_patch":{...},"action":"Read foo.ts:12-80"}```
```

### Tier 2 — Harness (this repo)

```ts
import { SkillStateRuntime } from "./skill-state/src/core/runtime.js";
import { codingSkill } from "./skill-state/src/skills/coding/skill.js";
import { codingStateSchema, initialCodingState } from "./skill-state/src/skills/coding/schema.js";

const rt = new SkillStateRuntime({
  skill: codingSkill, schema: codingStateSchema,
  initialState: initialCodingState("Fix login 500 on empty email"),
  llm: myLLM, // implements generate(prompt) -> {reasoning, state_patch, action}
  tools: { execute: (a) => runTool(a) }
});
await rt.run();
```

See `skill-state/src/core/llm.ts` for `makeClaudeAdapter()`.

### Tier 3 — OpenCode/Claude wrapper

Wrap the agent loop: build `P+Σ+O` only each turn (drop transcript), validate `ΔΣ`, discard `R_t`, append `Σ` to `.skill-state/trace.jsonl`.

---

## Credits & License

* **Idea / algorithm:** [Badhe et al. (2026), arXiv:2608.26263](https://arxiv.org/html/2608.26263v1), CC BY 4.0. This repo is an *independent implementation*, not affiliated with Google.
* **Code in this repo:** MIT — see [`LICENSE`](./LICENSE).
* **Cite:** see [`CITATION.md`](./CITATION.md) for BibTeX.

If you share/fork, keep the attribution line in `LICENSE`/`README`. That's all CC BY 4.0 requires.

## When NOT to use it

From paper §7: don't use when (1) no fixed schema can be defined, (2) an observation's relevance only becomes clear much later, or (3) the trajectory *is* the deliverable (auditing). Use a `summary + Σ` hybrid there.

---

## Publish to GitHub

```bash
git init && git add . && git commit -m "feat: SKILL.state whiteboard runtime"
gh repo create ChindanaiNaKub/noidea-skill-state --public --source=. --push
# or: git remote add origin https://github.com/ChindanaiNaKub/noidea-skill-state.git && git push -u origin main
```
