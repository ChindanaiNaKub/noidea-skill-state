/**
 * Live coding-agent trace with explicit Σ.
 * Task: "Fix login 500 on empty email" — 7 steps, including noise injection + external drift recovery.
 *
 * No LLM key needed: uses a scripted planner that mimics what a good model would output as (R, ΔΣ, a).
 * Focus is on Σ maintenance, not LLM quality.
 */
import { SkillStateRuntime } from "../core/runtime.js";
import { codingSkill } from "../skills/coding/skill.js";
import { codingStateSchema, initialCodingState, type CodingState } from "../skills/coding/schema.js";
import { promptSkillState } from "../core/prompt.js";
import { estimateTokens } from "../core/tokens.js";

// --- Scripted plan: what the LLM *would* return each step ---
// Each entry is (observation -> generation). Action is executed by harness.
const plan: Array<{ obsContains: string; reasoning: string; patch: Record<string, unknown>; action: string; nextObs: string }> = [
  {
    obsContains: "Begin",
    reasoning: "Need to locate login handler. Search for login route.",
    patch: { open_questions: ["Where is login handler?"], active_files: [] },
    action: "Grep login --glob **/*.{ts,js}",
    nextObs: "Found: src/auth/login.ts:12, src/routes/auth.ts:8, tests/login.test.ts:3",
  },
  {
    obsContains: "src/auth/login.ts",
    reasoning: "Read the handler to see empty-email path.",
    patch: { active_files: ["src/auth/login.ts", "src/routes/auth.ts"], findings: [{ file: "src/auth/login.ts", fact: "handler reads req.body.email without guard" }] },
    action: "Read src/auth/login.ts:1-60",
    nextObs: "14: const user = await db.findByEmail(email)\n15: // crashes when email is '' — db throws 500",
  },
  {
    obsContains: "db.findByEmail",
    reasoning: "Hypothesis: guard empty email before DB call. Mark pending edit.",
    patch: {
      tested_hypotheses: [{ hypothesis: "empty email causes db throw", result: "confirmed", evidence: "line 15 throws on ''" }],
      pending_edits: [{ file: "src/auth/login.ts", intent: "guard if (!email) return 400" }],
      open_questions: [],
    },
    action: "Read tests/login.test.ts:1-40",
    nextObs: "No test for empty email present. Related: linter noise: 42 unrelated warnings (distractor).",
  },
  {
    obsContains: "No test for empty",
    reasoning: "Distractor linter output is irrelevant — do not store it. Apply guard.",
    patch: { findings: [{ file: "src/auth/login.ts", fact: "handler reads req.body.email without guard" }, { file: "tests/login.test.ts", fact: "no empty-email test" }] },
    action: "Edit src/auth/login.ts",
    nextObs: "Edited src/auth/login.ts — added guard at line 14",
  },
  {
    obsContains: "Edited src/auth",
    reasoning: "Need to verify. But inject noise: external actor moved a file (recovery test, paper Exp 3).",
    patch: { pending_edits: [], cmd_summary: "guard applied" },
    action: "Bash bun test tests/login.test.ts",
    nextObs: "[External Drift Alert] src/auth/login.ts was reformatted externally — guard still present, line now 16",
  },
  {
    obsContains: "External Drift",
    reasoning: "External drift — trust new observation, update Σ immediately (0-step recovery, paper Table 3).",
    patch: { active_files: ["src/auth/login.ts", "src/routes/auth.ts", "tests/login.test.ts"], findings: [{ file: "src/auth/login.ts", fact: "guard at line 16 post-reformat, verified" }] as any },
    action: "Bash bun test tests/login.test.ts",
    nextObs: "Tests: 12 passed, 0 failed. Empty-email now returns 400 as expected.",
  },
  {
    obsContains: "12 passed",
    reasoning: "All green. Hypothesis confirmed, nothing pending.",
    patch: { test_status: { passed: 12, failed: 0, last_failure: undefined }, tested_hypotheses: [{ hypothesis: "empty email causes db throw", result: "confirmed", evidence: "guard fixes, tests pass" }] },
    action: "DONE",
    nextObs: "__HALT__",
  },
];

// Minimal in-memory filesystem + tool executor
const files: Record<string, string> = {
  "src/auth/login.ts": "export async function login(req,res){ const email=req.body.email; const user=await db.findByEmail(email); }",
};

const llm = {
  step: 0,
  async generate(prompt: string) {
    const step = plan[this.step] ?? plan[plan.length - 1];
    // Demonstrate that prompt is O(1): log its token size, history NOT re-injected
    const tok = estimateTokens(prompt);
    console.log(`\n┌─ Step ${this.step} ─ prompt ~${tok} tok (bounded, P+Σ+O only) ──`);
    console.log(`│ Σ keys: ${prompt.match(/"goal"|"active_files"|"findings"|"tested_hypotheses"|"pending_edits"/g)?.length ?? 0} fields — reasoning from prior steps NOT in prompt`);
    const gen = { reasoning: step.reasoning, state_patch: step.patch, action: step.action };
    this.step++;
    return gen;
  },
};

let toolCursor = 0;
const tools = {
  async execute(action: string): Promise<string> {
    console.log(`│ Action: ${action}`);
    const entry = plan[toolCursor++];
    if (!entry) return `Unknown action: ${action}`;
    if (action.startsWith("Edit")) {
      files["src/auth/login.ts"] = files["src/auth/login.ts"].replace("const email=req.body.email;", "const email=req.body.email; if(!email) return res.status(400).json({error:'email required'});");
    }
    // sanity: action should match planned action (sequential, unlike find-first)
    if (entry.action !== action) console.log(`│ (warn: expected ${entry.action})`);
    console.log(`│ Observation: ${entry.nextObs.slice(0, 120)}${entry.nextObs.length > 120 ? "…" : ""}`);
    return entry.nextObs;
  },
};

console.log(`
SKILL.state coding trace — goal: "Fix login 500 on empty email"
Skill: ${codingSkill.id}  (P immutable, Appendix A.4 prompt)
`);

const rt = new SkillStateRuntime<CodingState>({
  skill: codingSkill,
  schema: codingStateSchema,
  initialState: initialCodingState("Fix login 500 on empty email", "fix/login-empty-email"),
  llm,
  tools,
  maxSteps: 12,
  onStep: (t, state) => {
    console.log(`│ Σ after step ${t}: active_files=${state.active_files.length}, findings=${state.findings.length}, pending_edits=${state.pending_edits.length}, hypotheses=${state.tested_hypotheses.length}`);
  },
});

const result = await rt.run("Begin: Fix login 500 when POST /login has empty email. Branch fix/login-empty-email.");

console.log(`
└────────────────────────────────────────────────────────
Done. Terminated: ${result.terminatedReason} at t=${result.terminatedAt}
Final Σ (sufficient statistic — all history discarded):
${JSON.stringify(result.finalState, null, 2)}

Metrics:
  steps: ${result.metrics.steps}
  avg prompt: ${Math.round(result.metrics.avgPromptTokens)} tok  (flat, O(1) — compare ReAct which would be O(t))
  total: ${result.metrics.totalPromptTokens} tok
  validation failures: ${result.metrics.validationFailures}

What happened vs ReAct:
  • Steps 3-4: linter noise (42 warnings) was filtered at ΔΣ — never re-enters prompt (Table 2).
  • Step 5: external reformat — 0-step recovery, Σ updated immediately (Table 3). ReAct would hallucinate 5-8 steps.
  • Steps 3→4: tested_hypotheses prevents retrying failed cmds (Table 4: +7.8 points on CTF).
  • Prompt stayed ~${Math.round(result.metrics.avgPromptTokens)} tok; ReAct would have grown to ~${Math.round(result.metrics.avgPromptTokens * result.metrics.steps / 2)} tok by now (Eq. 5).

Next: replace llm/tools above with real Claude/GPT adapter (src/core/llm.ts).
`);
