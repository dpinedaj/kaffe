/** The ⋯ menu asks the Brew page to open its Kitchen setup sheet (shared code never imports brew). */
export const KITCHEN_EVENT = "kaffe:kitchen-setup";

export function openKitchenSetup(): void {
  window.dispatchEvent(new CustomEvent(KITCHEN_EVENT));
}
