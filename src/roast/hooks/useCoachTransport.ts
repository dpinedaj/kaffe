import type { CoachTransportState } from "../../shared/lib/ai/coachTypes";
import { useCoachTransport as useSharedCoachTransport } from "../../shared/hooks/useCoachTransport";
import { byokTransport } from "../lib/ai/coachTransport";

/** Which model answers: the dev server when configured, otherwise the key saved in this browser. Shared by Coach and Live. */
export function useCoachTransport(): CoachTransportState {
  return useSharedCoachTransport((cfg) => byokTransport(cfg));
}
