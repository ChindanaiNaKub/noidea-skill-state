/**
 * SKILL.state — Prompt templates, verbatim from Appendix A
 * A.1 Prompt (ReAct), A.4 SKILL.state, plus A.3 Stateful for comparison.
 */

export function promptReAct(skillInstructions: string, history: Array<{ obs: string; response: string }>, observation: string): string {
  const hist = history.map((h) => `Observation: ${h.obs}\nReasoning & Action: ${h.response}`).join("\n\n");
  return `Instructions:
${skillInstructions}

History:
${hist || "(no prior history)"}

Latest Observation: ${observation}
Generate your next reasoning and action (format 'Action: <cmd>'):
`;
}

export function promptMemory(skillInstructions: string, summary: string, recent: Array<{ obs: string; response: string }>, observation: string): string {
  const rec = recent.map((h) => `Observation: ${h.obs}\nResponse: ${h.response}`).join("\n\n");
  return `Instructions:
${skillInstructions}

Summarized History:
${summary || "(empty)"}

Recent History:
${rec || "(no recent history)"}

Latest Observation: ${observation}
Generate your next reasoning and action (format 'Action: <cmd>'):
`;
}

export function promptStateful(skillInstructions: string, state: unknown, history: Array<{ obs: string; response: string }>, observation: string): string {
  const hist = history.map((h) => `Observation: ${h.obs}\nResponse: ${h.response}`).join("\n\n");
  return `Instructions:
${skillInstructions}

Current State:
${JSON.stringify(state, null, 2)}

History:
${hist || "(no history)"}

Latest Observation: ${observation}
Update the state if necessary, provide reasoning, and output 'Action: <cmd>'.
To update state, use the format: StateUpdate: {"key": "value"}
`;
}

/** Appendix A.4 — the SKILL.state prompt */
export function promptSkillState(skillInstructions: string, state: unknown, observation: string): string {
  return `Instructions:
${skillInstructions}

Skill Execution State:
\`\`\`json
${JSON.stringify(state)}
\`\`\`
Latest Observation: ${observation}

Provide your response with:

1. Step-by-step reasoning (will be discarded after execution)

2. A JSON block fenced with \`\`\`json ... \`\`\` containing both your State Patch and your Action. The JSON block MUST have exactly these two keys: { "state_patch": { <dict: your state updates, set keys to null to delete> }, "action": "<string: the exact command you want to execute>" }
`;
}
