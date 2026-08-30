import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import type { SkillSpec } from "../../core/types.js";

const here = dirname(fileURLToPath(import.meta.url));
const instructions = readFileSync(join(here, "skill.md"), "utf-8");

export const codingSkill: SkillSpec = {
  id: "coding",
  name: "Daily Coding (SKILL.state pilot)",
  instructions,
};
