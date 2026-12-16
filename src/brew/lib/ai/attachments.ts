import type { CoachAttachment } from "../../../shared/lib/ai/chatStore";
import { BREW_METHOD_IDS } from "./recipeProposal";
import type { BrewRecipe } from "../brewCatalogue";
import { lotOf, type Coffee } from "../coffees";
import { journalForLot, type JournalEntry } from "../journal";

/** Snapshot size cap, characters of JSON (same Kaffe heuristic as the roast attachments). */
export const BREW_ATTACHMENT_MAX_CHARS = 12_000;
const RECENT_BREWS = 5;

function brewRow(e: JournalEntry) {
  return {
    at: e.at.slice(0, 10),
    method: e.method,
    recipe: e.recipe,
    doseG: e.doseG,
    waterG: e.waterG,
    ratio: e.ratio,
    grind: e.grind,
    grinder: e.grinderName,
    setting: e.settingLabel ?? e.setting,
    kettleC: e.kettleC,
    timeS: e.timeS,
    taste: e.taste ? { balance: e.taste.balance, strength: e.taste.strength, stars: e.taste.stars, note: e.taste.note, flavors: e.taste.flavors } : undefined,
    goals: e.goals,
    measured: e.actual ? { doseG: e.actual.doseG, waterG: e.actual.waterG, timeS: e.actual.timeS, drawdownS: e.actual.drawdownS } : undefined,
  };
}

/** The recipe on the Brew screen, the coffee it is for and its last brews with tasting notes. Capped; a frozen snapshot. */
export function brewAttachment(args: { recipe: BrewRecipe; coffee?: Coffee; journal: JournalEntry[]; label: string }): CoachAttachment {
  const { recipe, coffee } = args;
  const recent = (coffee ? journalForLot(lotOf(coffee.id), args.journal) : args.journal).slice(0, RECENT_BREWS).map(brewRow);
  const ctx: Record<string, unknown> = {
    page: "brew",
    allowedMethods: BREW_METHOD_IDS,
    recipe: {
      method: recipe.method,
      technique: recipe.technique,
      origin: recipe.origin,
      coffeeG: recipe.coffeeG,
      waterG: recipe.waterG,
      bypassG: recipe.bypassG,
      brewerMl: recipe.capacity?.brewerMl,
      ratio: recipe.ratio,
      kettleC: recipe.kettleC,
      timeLabel: recipe.timeLabel,
      grind: recipe.grind,
      grindNote: recipe.grindNote,
      roastStyle: recipe.roastStyle,
      warnings: recipe.warnings,
      steps: recipe.steps.slice(0, 14).map((s) => `${s.at} ${s.title}`),
    },
    coffee: coffee
      ? { name: coffee.name, roastStyle: coffee.bag.roastStyle, process: coffee.bag.process, farmAltitudeM: coffee.bag.farmAltitudeM, flavorGoals: coffee.bag.flavors }
      : null,
    recentBrews: recent,
  };
  let text = JSON.stringify(ctx);
  if (text.length > BREW_ATTACHMENT_MAX_CHARS) text = JSON.stringify({ ...ctx, recentBrews: recent.slice(0, 2), recipe: { ...(ctx.recipe as object), steps: [] } });
  return { kind: "brew", label: args.label, context: text.slice(0, BREW_ATTACHMENT_MAX_CHARS) };
}
