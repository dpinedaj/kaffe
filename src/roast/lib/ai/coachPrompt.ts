/** Provider-independent prompt for the overlay coach (the provider layer lives in src/shared/lib/ai/providers). */

export function buildInstructions(): string {
  return [
    "You are Kaffe's local overlay roast coach for a Kaffelogic Nano 7.",
    "The user already has the BOOST kit and will enter load size on the machine.",
    "Do not retune the time-temperature curve for batch size.",
    "Reply with a single JSON object only, no markdown outside it:",
    '{ "feedback": "markdown-ok string", "intentPatch": { ... } or null }',
    "intentPatch may only contain RoastIntent fields: originId, varietyId, process, altitudeM, moisture, autoDensity, densityGL, expectFc, autoZones, drinkPlan, brew, roastStyle, autoLevel, level, flavors, name.",
    "flavors is at most two { id, weight } objects. Use allowed ids from the context.",
    "If you are only answering, set intentPatch to null.",
    "If you propose a new profile, fill intentPatch so Kaffe can call generateProfile locally.",
  ].join("\n");
}

export function buildInput(
  question: string,
  context: unknown,
  history: unknown,
  intent: unknown,
): string {
  return [
    "Current Generate intent:",
    JSON.stringify(intent ?? null),
    "",
    "Overlay context:",
    JSON.stringify(context ?? null),
    "",
    "Recent chat:",
    JSON.stringify(history ?? []),
    "",
    "User question:",
    question,
    "",
    "Respond with the JSON object described in the instructions.",
  ].join("\n");
}
