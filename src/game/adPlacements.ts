import { LEVELS_PER_DISTRICT } from "./levels";
export type AdPlacement = "extra-life" | "continue" | "five-levels";
export const AD_PLACEMENTS: Record<AdPlacement, { title: string; offer: string }> = {
  "extra-life": { title: "Extra life", offer: "Watch an ad for +1 life" },
  continue: { title: "Continue your tower", offer: "Watch an ad to continue" },
  "five-levels": { title: "Level-break ad", offer: "Ad break after five levels" },
};
export function fiveLevelOffer(level: number, won: boolean, endless: boolean, daily: boolean) {
  return won && !endless && !daily && (level + 1) % 5 === 0;
}
export function extraLifeOffer(lives: number, over: boolean, won: boolean) {
  return lives === 0 && over && !won;
}
/** A district's final level holds its break until the celebration has played, so the reward moment is never interrupted. */
export function levelBreakAdMoment(level: number, won: boolean, endless: boolean, daily: boolean): "level-clear" | "after-celebration" | null {
  if (!fiveLevelOffer(level, won, endless, daily)) return null;
  return (level + 1) % LEVELS_PER_DISTRICT === 0 ? "after-celebration" : "level-clear";
}
