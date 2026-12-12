import { describe, expect, it } from "vitest";
import { defaultIntent } from "../../../shared/lib/roastIntent";
import { parseRoastChecks } from "./checkProposal";
import { validateProfile } from "./profileCheck";
import { parseProfileBlocks } from "./profileProposal";
import { ROAST_AREA } from "./skills";
import { composeSystem } from "../../../shared/lib/ai/skills/contract";
import { routeFromReply } from "../../../shared/lib/ai/skills/repair";

const fence = (tag: string, o: unknown) => "```" + tag + "\n" + JSON.stringify(o) + "\n```";
const SRC = [{ title: "Page", url: "https://example.com/r" }];

describe("kaffe-profile validation", () => {
  it("is ok for a reasonable roast", () => {
    const [p] = parseProfileBlocks(fence("kaffe-profile", { v: 1, roastStyle: "light", level: 1.6, expectFc: 206 }));
    expect(validateProfile(p, defaultIntent())).toEqual({ status: "ok", reasons: [] });
  });
  it("warns about clamped values", () => {
    const [p] = parseProfileBlocks(fence("kaffe-profile", { v: 1, level: 99, process: "bogus" }));
    expect(p.adjusted).toEqual(expect.arrayContaining(["level", "process"]));
    const v = validateProfile(p, defaultIntent());
    expect(v.status).toBe("warn");
    expect(v.reasons[0].key).toBe("coach.check.adjusted");
  });
  it("warns about a first crack outside the model's window", () => {
    const [p] = parseProfileBlocks(fence("kaffe-profile", { v: 1, expectFc: 192 }));
    expect(validateProfile(p, defaultIntent()).reasons.map((r) => r.key)).toContain("coach.check.expectFc");
  });
  it("whitelists fields and needs sources for research", () => {
    const [p] = parseProfileBlocks(fence("kaffe-profile", { v: 1, level: 2, hack: 1, sources: SRC }));
    expect(Object.keys(p.intent)).toEqual(["level"]);
    expect(p.sources).toEqual(SRC);
    expect(parseProfileBlocks(fence("kaffe-profile", { v: 1, level: 2 }), { requireSources: true })).toEqual([]);
    expect(parseProfileBlocks(fence("kaffe-profile", { v: 1, level: 2, sources: [{ title: "x", url: "file:///etc" }] }), { requireSources: true })).toEqual([]);
    expect(parseProfileBlocks(fence("kaffe-profile", { v: 1, level: 2, sources: SRC }), { requireSources: true })).toHaveLength(1);
  });
  it("strips other versions", () => {
    expect(parseProfileBlocks(fence("kaffe-profile", { v: 2, level: 2 }))).toEqual([]);
  });
});

describe("kaffe-check (roast)", () => {
  const check = { v: 1, diagnosis: "RoR crashed.", change: { field: "level", from: 1.8, to: 99 }, why: "Finish sooner." };
  it("maps a Generate field to a clamped patch", () => {
    const [c] = parseRoastChecks(fence("kaffe-check", check));
    expect(c.intent).toEqual({ level: 6 });
  });
  it("is advice only for other fields", () => {
    const [c] = parseRoastChecks(fence("kaffe-check", { ...check, change: { field: "airflow", to: "less" } }));
    expect(c.intent).toBeNull();
  });
  it("needs version 1 and a diagnosis", () => {
    expect(parseRoastChecks(fence("kaffe-check", { ...check, v: 3 }))).toEqual([]);
    expect(parseRoastChecks(fence("kaffe-check", { ...check, diagnosis: " " }))).toEqual([]);
  });
});

describe("roast area", () => {
  it("counts every readable block, whatever the skill", () => {
    expect(ROAST_AREA.countValid(fence("kaffe-profile", { v: 1, level: 2 }))).toBe(1);
    expect(ROAST_AREA.countValid(fence("kaffe-check", { v: 1, diagnosis: "x", change: { field: "level", to: 2 } }))).toBe(1);
    expect(ROAST_AREA.countValid(fence("kaffe-profile", { v: 2, level: 2 }))).toBe(0);
    expect(ROAST_AREA.countValid("prose")).toBe(0);
  });
  it("a block that lists sources must list valid ones", () => {
    expect(ROAST_AREA.countValid(fence("kaffe-profile", { v: 1, level: 2, sources: [{ title: "x", url: "javascript:1" }] }))).toBe(0);
  });
  it("routes a reply to the skill its block belongs to", () => {
    const design = routeFromReply(fence("kaffe-profile", { v: 1, level: 2 }), ROAST_AREA);
    expect(design.skill?.id).toBe("design-roast");
    const research = routeFromReply(fence("kaffe-profile", { v: 1, level: 2, sources: SRC }), ROAST_AREA);
    expect(research.skill?.id).toBe("research");
    const compare = routeFromReply(fence("kaffe-check", { v: 1, diagnosis: "x", change: { field: "level", to: 2 } }), ROAST_AREA);
    expect(compare.skill?.id).toBe("compare-roasts");
    expect(routeFromReply("just prose", ROAST_AREA)).toEqual({ skill: null, fenced: 0, valid: 0, issues: [] });
  });
  it("offers every roast skill in the prompt", () => {
    const system = composeSystem({ base: ROAST_AREA.base, locale: "en", skills: ROAST_AREA.skills });
    for (const id of ["design-roast", "compare-roasts", "research"]) expect(system).toContain(id);
  });
});
