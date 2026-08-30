/**
 * SKILL.state — Runtime (Algorithm 1, §3.2)
 *
 * 1: P, Σ₀
 * 2: for t=0..T
 * 3:   O_t
 * 4:   prompt (P, Σ_t, O_t)
 * 5:   (R_t, ΔΣ_t, a_t) = LLM
 * 6:   validate ΔΣ_t
 * 7:   Σ_{t+1} = Σ_t ⊕ ΔΣ_t
 * 8:   execute a_t
 */
import type { LLMAdapter, Observation, RuntimeOptions, RuntimeResult, ToolExecutor } from "./types.js";
import { promptSkillState } from "./prompt.js";
import { validatedMerge, stateTokenEstimate } from "./state.js";
import { estimateTokens } from "./tokens.js";

export class SkillStateRuntime<S extends Record<string, unknown>> {
  private skill: RuntimeOptions<S>["skill"];
  private state: S;
  private metrics: { steps: number; promptTokensPerStep: number[]; stateSizePerStep: number[]; validationFailures: number };
  private trace: Array<{ t: number; state: S; observation: Observation; generation: import("./types.js").Generation }>;

  constructor(private opts: RuntimeOptions<S>) {
    this.skill = opts.skill;
    this.state = structuredClone(opts.initialState) as S;
    this.metrics = { steps: 0, promptTokensPerStep: [], stateSizePerStep: [], validationFailures: 0 };
    this.trace = [];
  }

  get currentState(): S {
    return this.state;
  }

  async run(seedObservation: Observation = "Begin."): Promise<RuntimeResult<S>> {
    const { llm, tools, schema, maxSteps = 100, onStep } = this.opts;
    let obs: Observation = seedObservation;
    let terminatedReason: RuntimeResult<S>["terminatedReason"] = "maxSteps";
    let t = 0;

    for (; t < maxSteps; t++) {
      const prompt = promptSkillState(this.skill.instructions, this.state, obs);
      const promptTokens = estimateTokens(prompt);
      this.metrics.promptTokensPerStep.push(promptTokens);
      this.metrics.stateSizePerStep.push(stateTokenEstimate(this.state));

      let gen: import("./types.js").Generation;
      try {
        gen = await llm.generate(prompt);
      } catch (e) {
        // LLM failure -> halt, keep Σ intact (§7 rollback semantics)
        this.metrics.validationFailures++;
        break;
      }

      // §3.2 + §7: validate ΔΣ_t before applying ⊕ ; invalid -> rollback, retry signal as observation
      const merged = validatedMerge(this.state, gen.state_patch ?? {}, schema);
      if (!merged.ok) {
        this.metrics.validationFailures++;
        // Do not corrupt Σ; surface validation error as next O_t to let model repair (paper: rollback-retry)
        obs = `[State Validation Error — patch rejected, Σ unchanged]: ${merged.error}\nPrevious reasoning was discarded. Fix your state_patch JSON.`;
        // still count step but do not advance state; let next iteration retry
        this.trace.push({ t, state: structuredClone(this.state) as S, observation: obs, generation: gen });
        onStep?.(t, structuredClone(this.state) as S, obs, gen, promptTokens);
        continue;
      }

      // Commit: R_t discarded, only Σ_{t+1} retained
      this.state = merged.state;
      this.trace.push({ t, state: structuredClone(this.state) as S, observation: obs, generation: gen });
      onStep?.(t, structuredClone(this.state) as S, obs, gen, promptTokens);
      this.metrics.steps++;

      const action = (gen.action ?? "").trim();
      if (!action || action.toLowerCase() === "done" || action.toLowerCase() === "halt") {
        terminatedReason = "noAction";
        break;
      }

      // Execute a_t -> O_{t+1}
      try {
        obs = await tools.execute(action);
      } catch (e) {
        obs = `[Tool Error executing "${action}"]: ${e instanceof Error ? e.message : String(e)}`;
      }

      // Halt sentinel from env (e.g. task success)
      if (obs === "__HALT__") {
        terminatedReason = "toolHalt";
        break;
      }
    }

    const totalPromptTokens = this.metrics.promptTokensPerStep.reduce((a, b) => a + b, 0);
    const avgPromptTokens = totalPromptTokens / Math.max(1, this.metrics.promptTokensPerStep.length);

    return {
      finalState: this.state,
      trace: this.trace,
      metrics: {
        steps: this.metrics.steps,
        avgPromptTokens,
        totalPromptTokens,
        promptTokensPerStep: this.metrics.promptTokensPerStep,
        stateSizePerStep: this.metrics.stateSizePerStep,
        validationFailures: this.metrics.validationFailures,
      },
      terminatedAt: t,
      terminatedReason,
    };
  }
}

/** Helper: deterministic simulated LLM for bench (no API key needed) */
export function makeSimulatedLLM(
  planner: (prompt: string, step: number) => import("./types.js").Generation
): LLMAdapter & { steps: number } {
  let steps = 0;
  return {
    get steps() {
      return steps;
    },
    async generate(prompt: string) {
      const g = planner(prompt, steps++);
      // enforce paper contract: reasoning discarded AFTER patch extraction — caller does not re-inject it
      if (!g.state_patch || typeof g.action !== "string") throw new Error("Simulated LLM must return {reasoning, state_patch, action}");
      return g;
    },
  };
}
