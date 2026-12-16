import { beforeEach, describe, expect, it } from "vitest";
import { COACH_COPY, COACH_CUES, leanCueOwed, loadCoachSeen, markCoachSeen, offerCue, resetCoach, startCues } from "./coaching";
import { levelSpec } from "./levels";

beforeEach(() => localStorage.clear());

describe("first-time coaching", () => {
  it("teaches only the drop on a brand-new player's first level", () => {
    expect(startCues(levelSpec(0), false, new Set())).toEqual(["drop"]);
  });
  it("introduces each hazard in the district where it first appears", () => {
    const seen = new Set(["drop"] as const);
    expect(startCues(levelSpec(10), false, seen)).toEqual([]);          // Harbour: quicker crane only
    expect(startCues(levelSpec(20), false, seen)).toEqual(["wind"]);    // Market
    expect(startCues(levelSpec(40), false, seen)).toEqual(["wind", "slide"]); // Gardens
    expect(startCues(levelSpec(60), false, seen)).toEqual(["wind", "slide", "slip"]); // Rail Yard
  });
  it("never repeats a tip the player has already seen", () => {
    expect(startCues(levelSpec(60), false, new Set(COACH_CUES))).toEqual([]);
  });
  it("keeps Space Climb to the basic drop tip", () => {
    expect(startCues(levelSpec(60), true, new Set())).toEqual(["drop"]);
  });
  it("queues a tip once and ignores seen ones", () => {
    const queue = offerCue([], "balance", new Set());
    expect(queue).toEqual(["balance"]);
    expect(offerCue(queue, "balance", new Set())).toBe(queue);
    expect(offerCue([], "balance", new Set(["balance"] as const))).toEqual([]);
  });
  it("owes the leaning tip only when the tower first leaves stable", () => {
    expect(leanCueOwed("stable", "warning")).toBe(true);
    expect(leanCueOwed("stable", "danger")).toBe(true);
    expect(leanCueOwed("warning", "danger")).toBe(false);
    expect(leanCueOwed("stable", "stable")).toBe(false);
  });
  it("remembers seen tips across restarts and can show them again", () => {
    markCoachSeen("wind"); markCoachSeen("drop"); markCoachSeen("wind");
    expect([...loadCoachSeen()].sort()).toEqual(["drop", "wind"]);
    resetCoach();
    expect(loadCoachSeen().size).toBe(0);
  });
  it("recovers from damaged saved tips", () => {
    localStorage.setItem("bloxx-coach", "{broken");
    expect(loadCoachSeen().size).toBe(0);
    localStorage.setItem("bloxx-coach", JSON.stringify(["drop", "cheat", 7, null]));
    expect([...loadCoachSeen()]).toEqual(["drop"]);
  });
  it("has short phone-readable wording for every tip", () => {
    for (const cue of COACH_CUES) {
      expect(COACH_COPY[cue].title.length).toBeLessThanOrEqual(18);
      expect(COACH_COPY[cue].body.length).toBeLessThanOrEqual(90);
    }
  });
});
