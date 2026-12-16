// Browser-safe first-time coaching: which tip is owed, in what order, and what it says.
// Tips only describe the game; they never change rules, timing, rewards or progress.
import type { LevelSpec } from "./levels";

export type CoachCue = "drop" | "balance" | "wind" | "slide" | "slip";
export const COACH_CUES: readonly CoachCue[] = ["drop", "balance", "wind", "slide", "slip"];
/** Seconds a timed tip stays readable; the drop tip instead stays until the first release. */
export const CUE_SECONDS = 5;
export const CUE_LEAVE_MS = 280;

export const COACH_COPY: Record<CoachCue, { title: string; body: string }> = {
  drop: { title: "Tap anywhere", body: "Release the floor when it swings over the tower." },
  balance: { title: "Tower is leaning", body: "Watch the Balance bar. Land the next floors back over the middle before it tips." },
  wind: { title: "Wind ahead", body: "Wind pushes falling floors sideways. The painted arrow shows which way." },
  slide: { title: "Sliding crane", body: "The whole crane travels side to side. Wait until it passes over the tower." },
  slip: { title: "Slick rooftops", body: "Rain makes off-centre floors slide outward. Land close to the middle." },
};

const KEY = "bloxx-coach";
const isCue = (value: unknown): value is CoachCue => typeof value === "string" && (COACH_CUES as readonly string[]).includes(value);

export function loadCoachSeen(): Set<CoachCue> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) || "[]");
    return new Set(Array.isArray(saved) ? saved.filter(isCue) : []);
  } catch { return new Set(); }
}
export function markCoachSeen(cue: CoachCue) {
  const seen = loadCoachSeen();
  if (seen.has(cue)) return;
  seen.add(cue);
  try { localStorage.setItem(KEY, JSON.stringify(COACH_CUES.filter(c => seen.has(c)))); } catch { /* tips simply repeat */ }
}
export function resetCoach() { try { localStorage.removeItem(KEY); } catch { /* nothing saved */ } }

/** Tips owed when a run begins, in teaching order. Space Climb keeps only the basic drop tip. */
export function startCues(spec: Pick<LevelSpec, "wind" | "slide" | "slip">, endless: boolean, seen: ReadonlySet<CoachCue>): CoachCue[] {
  const owed: CoachCue[] = ["drop"];
  if (!endless) {
    if (spec.wind > 0) owed.push("wind");
    if (spec.slide > 0) owed.push("slide");
    if (spec.slip > 0) owed.push("slip");
  }
  return owed.filter(cue => !seen.has(cue));
}

/** Adds a tip to the waiting line once; seen or already waiting tips are ignored. */
export function offerCue(queue: readonly CoachCue[], cue: CoachCue, seen: ReadonlySet<CoachCue>): readonly CoachCue[] {
  return seen.has(cue) || queue.includes(cue) ? queue : [...queue, cue];
}
/** The leaning tip is owed the first time the tower leaves "stable". */
export const leanCueOwed = (previous: string, state: string) => previous === "stable" && state !== "stable";
