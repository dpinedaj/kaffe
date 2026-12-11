import type { CoachSkill, SkillArea } from "./types";

const skills = new Map<string, CoachSkill>();

/** Each area registers its own skills; registering the same id again replaces it. */
export function registerSkills(list: CoachSkill[]): void {
  for (const s of list) skills.set(s.id, s);
}

export const allSkills = (): CoachSkill[] => [...skills.values()];

/** Skills shown for an area: its own and the ones for both. */
export function skillsForArea(area: Exclude<SkillArea, "both">): CoachSkill[] {
  return allSkills().filter((s) => s.area === area || s.area === "both");
}

export const skillById = (id: string | undefined): CoachSkill | null => (id ? (skills.get(id) ?? null) : null);
