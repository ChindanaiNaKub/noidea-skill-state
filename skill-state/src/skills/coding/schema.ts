/**
 * Coding domain Σ schema — authored ONCE per domain, reused for all tasks (§3.1)
 * Single static schema like CTF's 5-field schema for 100 tasks.
 */
import { z } from "zod";

export const hypothesisSchema = z.object({
  hypothesis: z.string(),
  result: z.enum(["confirmed", "revoked", "pending"]),
  evidence: z.string().optional(),
});

export const testStatusSchema = z.object({
  passed: z.number().int().min(0),
  failed: z.number().int().min(0),
  last_failure: z.string().optional(),
});

export const codingStateSchema = z.object({
  goal: z.string().min(1),
  branch: z.string().optional(),
  active_files: z.array(z.string()).default([]),
  findings: z.array(z.object({ file: z.string(), fact: z.string() })).default([]),
  tested_hypotheses: z.array(hypothesisSchema).default([]),
  pending_edits: z.array(z.object({ file: z.string(), intent: z.string() })).default([]),
  test_status: testStatusSchema.default({ passed: 0, failed: 0 }),
  open_questions: z.array(z.string()).default([]),
  // working_dir / cmd_summary equivalents for coding:
  working_dir: z.string().optional(),
  cmd_summary: z.string().max(500).optional(), // bounded — enforces O(1) Σ
});

export type CodingState = z.infer<typeof codingStateSchema>;

export function initialCodingState(goal: string, branch?: string): CodingState {
  return {
    goal,
    branch,
    active_files: [],
    findings: [],
    tested_hypotheses: [],
    pending_edits: [],
    test_status: { passed: 0, failed: 0 },
    open_questions: [],
  };
}

// Export JSON Schema for docs / validation interop (zod v3 compat)
export const codingStateJsonSchema = { _note: "use zod-to-json-schema if needed", schema: "codingStateSchema" } as const;
