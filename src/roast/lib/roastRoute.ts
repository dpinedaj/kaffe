/** Roast workspace routes: three modes over one chart stage, plus the Library (temporarily its own page). */
export type RoastRoute = "plan" | "roast" | "review" | "library";

export const ROAST_ROUTES: readonly RoastRoute[] = ["plan", "roast", "review", "library"];

const LEGACY: Record<string, RoastRoute> = {
  studio: "plan",
  generate: "plan",
  live: "roast",
  overlay: "review",
};

/** Accepts new and old route names (saved values, links); anything else falls back to Plan. */
export function migrateRoastRoute(value: unknown): RoastRoute {
  if (typeof value !== "string") return "plan";
  const v = value.trim().toLowerCase();
  if ((ROAST_ROUTES as readonly string[]).includes(v)) return v as RoastRoute;
  return LEGACY[v] ?? "plan";
}

/** The screen name the Coach context and saved chats know (they predate the workspace). */
export function coachScreen(route: RoastRoute): "studio" | "overlay" | "library" | "live" {
  return route === "plan" ? "studio" : route === "review" ? "overlay" : route === "roast" ? "live" : "library";
}
