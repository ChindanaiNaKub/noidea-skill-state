/**
 * SKILL.state — Core types
 * Faithful to paper §3: A_t = (P, Σ_t, O_t), (R_t, ΔΣ_t, a_t)
 */

export type StatePatch = Record<string, unknown | null>; // null = delete per §3.2

export type Generation = {
  reasoning: string; // R_t — transient, discarded after validation (§3.2)
  state_patch: StatePatch; // ΔΣ_t
  action: string; // a_t — single next tool command
};

export type SkillSpec = {
  id: string;
  name: string;
  instructions: string; // P — immutable procedural spec
};

export type Observation = string; // O_t — latest env output only

export type LLMAdapter = {
  /** Generate (R_t, ΔΣ_t, a_t) from prompt (P, Σ_t, O_t) */
  generate(prompt: string): Promise<Generation>;
};

export type ToolExecutor = {
  /** Execute a_t, return O_{t+1}. Throwing = error observation. */
  execute(action: string): Promise<string>;
};

export type RuntimeMetrics = {
  steps: number;
  avgPromptTokens: number;
  totalPromptTokens: number;
  promptTokensPerStep: number[];
  stateSizePerStep: number[];
  validationFailures: number;
};

export type RuntimeOptions<S> = {
  skill: SkillSpec;
  schema?: import("zod").ZodType<S>; // validates Σ after ⊕; undefined = no validation
  initialState: S;
  llm: LLMAdapter;
  tools: ToolExecutor;
  maxSteps?: number;
  onStep?: (t: number, state: S, obs: Observation, gen: Generation, promptTokens: number) => void;
};

export type RuntimeResult<S> = {
  finalState: S;
  trace: Array<{ t: number; state: S; observation: Observation; generation: Generation }>;
  metrics: RuntimeMetrics;
  terminatedAt: number;
  terminatedReason: "maxSteps" | "noAction" | "toolHalt";
};
