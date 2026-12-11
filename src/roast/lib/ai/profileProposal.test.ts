import { describe, expect, it } from "vitest";
import { buildChatInstructions, parseProfileBlocks, parseProfileProposals, proposalRows, splitProposals } from "./profileProposal";
import { buildChatInput } from "../../../shared/lib/ai/coachChat";

/** A kaffe-profile block; JSON bodies get "v": 1 unless they already carry a version. */
const fence = (body: string) => {
  let out = body;
  try {
    const o = JSON.parse(body) as Record<string, unknown>;
    if (o && typeof o === "object" && !Array.isArray(o) && !("v" in o)) out = JSON.stringify({ v: 1, ...o });
  } catch {
    /* keep the raw text */
  }
  return "```kaffe-profile\n" + out + "\n```";
};

describe("profile proposals", () => {
  it("an empty sources list is no sources, not a broken block", () => {
    expect(parseProfileBlocks(fence('{"v":1,"roastStyle":"light","sources":[]}'))).toHaveLength(1);
    expect(parseProfileBlocks(fence('{"v":1,"roastStyle":"light","sources":[]}'), { requireSources: true })).toHaveLength(0);
  });
  it("reads a valid block", () => {
    const text = `Try this.\n${fence('{"roastStyle":"light","drinkPlan":"rtd","level":1.8}')}\nDone.`;
    expect(parseProfileProposals(text)).toEqual([{ roastStyle: "light", drinkPlan: "rtd", level: 1.8 }]);
  });
  it("skips invalid JSON, non-objects and empty objects", () => {
    expect(parseProfileProposals(fence("{nope"))).toEqual([]);
    expect(parseProfileProposals(fence("[1,2]"))).toEqual([]);
    expect(parseProfileProposals(fence("{}"))).toEqual([]);
  });
  it("drops unknown keys and bad enum values", () => {
    const [p] = parseProfileProposals(fence('{"level":2,"hack":1,"process":"bogus"}'));
    expect(p).toEqual({ level: 2 });
  });
  it("clamps out-of-range numbers", () => {
    const [p] = parseProfileProposals(fence('{"level":99,"altitudeM":10,"expectFc":500,"moisture":1}'));
    expect(p).toEqual({ level: 6, altitudeM: 400, expectFc: 220, moisture: 8 });
  });
  it("keeps at most two flavors and at most three proposals", () => {
    const f = fence('{"flavors":[{"id":"lightSweet","weight":1},{"id":"deepSweet","weight":1},{"id":"x","weight":1}]}');
    const [p] = parseProfileProposals(f);
    expect(p.flavors!.length).toBeLessThanOrEqual(2);
    expect(parseProfileProposals([1, 2, 3, 4, 5].map(() => fence('{"level":2}')).join("\n"))).toHaveLength(3);
  });
  it("accepts v 1 and skips other or missing versions", () => {
    expect(parseProfileProposals(fence('{"v":1,"level":2}'))).toEqual([{ level: 2 }]);
    expect(parseProfileProposals(fence('{"v":2,"level":2}'))).toEqual([]);
    expect(parseProfileProposals("```kaffe-profile\n{\"level\":2}\n```")).toEqual([]);
  });
  it("builds the prompt from the skill instructions it is given", () => {
    expect(buildChatInstructions(["EXTRA-SKILL"])).toContain("EXTRA-SKILL");
    expect(buildChatInstructions(["EXTRA-SKILL"])).not.toContain("kaffe-profile");
    expect(buildChatInstructions()).toContain('"v": 1');
  });
  it("ignores other fences", () => {
    expect(parseProfileProposals("```json\n{\"level\":2}\n```")).toEqual([]);
  });
  it("splits proposals out of the prose", () => {
    const r = splitProposals(`Before.\n${fence('{"level":2}')}\nAfter.`);
    expect(r.text).not.toContain("kaffe-profile");
    expect(r.text).toContain("Before.");
    expect(r.proposals).toHaveLength(1);
    expect(proposalRows(r.proposals[0])).toEqual([["level", "2"]]);
  });
  it("prompt names the fence; input lists attachments", () => {
    expect(buildChatInstructions()).toContain("kaffe-profile");
    // A crafted body (objects where strings belong) is skipped, never thrown on.
    const hostile = buildChatInput("q", [{ kind: { toString: 1 }, label: 2, context: null }, null, "x"], []);
    expect(hostile).toContain("Attachment (?): ");
    expect(hostile).toContain("User question:\nq");
    const input = buildChatInput("why?", [{ kind: "studio", label: "L", context: '{"a":1}' }], []);
    expect(input).toContain("Attachment (studio): L");
    expect(input).toContain("why?");
  });
});
