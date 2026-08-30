/**
 * LLM adapter stubs — plug your provider.
 * Papers evals used Gemini-3-Flash / Gemma-4-31B / Qwen-3-8B at temp 0.
 * For daily use: wrap Anthropic/OpenAI/Google SDK here.
 */
import type { LLMAdapter } from "./types.js";

/** Example: Anthropic Claude adapter (fill in API key via env) */
export function makeClaudeAdapter(opts: { model?: string; maxTokens?: number; apiKey?: string } = {}): LLMAdapter {
  return {
    async generate(prompt: string) {
      // Lazy import to keep bench dependency-free
      const { default: Anthropic } = await import("@anthropic-ai/sdk").catch(() => {
        throw new Error("Install @anthropic-ai/sdk and set ANTHROPIC_API_KEY to use Claude adapter");
      });
      // @ts-ignore
      const client = new Anthropic({ apiKey: opts.apiKey ?? process.env.ANTHROPIC_API_KEY });
      const res = await client.messages.create({
        model: opts.model ?? "claude-sonnet-4-20250514",
        max_tokens: opts.maxTokens ?? 1024,
        temperature: 0,
        messages: [{ role: "user", content: prompt }],
      });
      const text = res.content
        .filter((b: any) => b.type === "text")
        .map((b: any) => b.text)
        .join("\n");

      // Expect ```json {"state_patch":..., "action":...}``` per Appendix A.4
      const m = text.match(/```json\s*([\s\S]*?)\s*```/);
      if (!m) throw new Error(`LLM did not return fenced json block. Raw:\n${text.slice(0, 2000)}`);
      const parsed = JSON.parse(m[1]);
      const reasoning = text.slice(0, text.indexOf("```json")).trim();
      if (!("state_patch" in parsed) || !("action" in parsed)) throw new Error(`JSON must have {state_patch, action}, got keys: ${Object.keys(parsed)}`);
      return { reasoning, state_patch: parsed.state_patch, action: parsed.action };
    },
  };
}

/** Deterministic mock for tests/demos */
export function makeMockLLM(sequence: Array<{ state_patch: Record<string, unknown>; action: string; reasoning?: string }>): LLMAdapter {
  let i = 0;
  return {
    async generate(_prompt: string) {
      const s = sequence[Math.min(i++, sequence.length - 1)];
      return { reasoning: s.reasoning ?? `mock step ${i}`, state_patch: s.state_patch, action: s.action };
    },
  };
}
