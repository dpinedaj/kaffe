import { describe, expect, it } from "vitest";
import { defaultIntent } from "../generate";
import { buildAgentPrompt, readCoachReply } from "./coachExport";

describe("copy for your agent round trip", () => {
  it("exports instructions + context, and a pasted reply yields the same patch as a live one", () => {
    const base = defaultIntent();
    const prompt = buildAgentPrompt({ question: "Sweeter please", context: { page: "studio" }, intent: base });
    expect(prompt).toContain("RoastIntent fields");
    expect(prompt).toContain('"page":"studio"');
    expect(prompt).toContain("Sweeter please");

    const reply = '```json\n{"feedback":"Go sweeter.","intentPatch":{"drinkPlan":"rtd","level":9,"bogus":1}}\n```';
    const { feedback, proposal } = readCoachReply(reply, base);
    expect(feedback).toBe("Go sweeter.");
    expect(proposal?.drinkPlan).toBe("rtd");
    expect(proposal?.level).toBe(6); // clamped like a live reply
    expect(proposal && "bogus" in proposal).toBe(false);
  });

  it("a reply without a patch proposes nothing", () => {
    expect(readCoachReply("Just text.", defaultIntent())).toEqual({ feedback: "Just text.", proposal: null });
  });

  it("uses a default question when none is typed", () => {
    expect(buildAgentPrompt({ context: null, intent: null })).toContain("suggest what to change");
  });
});
