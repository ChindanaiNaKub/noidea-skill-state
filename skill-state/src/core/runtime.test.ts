import { describe, test, expect } from "bun:test";
import { SkillStateRuntime } from "./runtime.js";
import { z } from "zod";
import { mergeState, validatedMerge } from "./state.js";

const schema = z.object({ goal: z.string(), count: z.number().default(0), tag: z.string().optional() });

describe("merge operator ⊕", () => {
  test("null deletes", () => {
    expect(mergeState({ a: 1, b: 2 } as any, { b: null })).toEqual({ a: 1 });
  });
  test("validation rollback — invalid patch does not corrupt Σ (§7)", () => {
    const state = { goal: "x", count: 1 };
    const res = validatedMerge(state as any, { count: "not-a-number" as any }, schema as any);
    expect(res.ok).toBe(false);
    expect(res.state).toEqual(state); // Σ unchanged
  });
});

describe("SkillStateRuntime — reasoning discarded, Σ sufficient (§3.2)", () => {
  test("flat prompt — second prompt contains only latest O, not prior O nor prior reasoning", async () => {
    const prompts: string[] = [];
    const llm = {
      async generate(prompt: string) {
        prompts.push(prompt);
        return { reasoning: "this reasoning must be discarded", state_patch: { count: prompts.length }, action: prompts.length < 2 ? "Read foo" : "DONE" };
      },
    };
    const tools = { async execute(_a: string) { return "SECOND_OBS_FROM_TOOL"; } };
    const rt = new SkillStateRuntime({
      skill: { id: "t", name: "t", instructions: "Do thing" },
      schema,
      initialState: { goal: "g", count: 0 } as any,
      llm,
      tools,
      maxSteps: 5,
    });
    await rt.run("FIRST_OBS_SEED");
    // prompts[0] has seed obs, prompts[1] should have SECOND_OBS_FROM_TOOL but NOT FIRST_OBS_SEED
    expect(prompts[0]).toContain("FIRST_OBS_SEED");
    expect(prompts[1]).toContain("SECOND_OBS_FROM_TOOL");
    expect(prompts[1]).not.toContain("FIRST_OBS_SEED");
    expect(prompts[1]).not.toContain("this reasoning must be discarded");
    // prompt size stays bounded O(1) — Eq. 6, not O(t)
    const tok0 = prompts[0].length;
    const tok1 = prompts[1].length;
    expect(Math.abs(tok0 - tok1)).toBeLessThan(200); // ~flat, not doubling
  });
});
