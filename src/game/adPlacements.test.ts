import { describe, expect, it } from "vitest";
import { extraLifeOffer, fiveLevelOffer, levelBreakAdMoment } from "./adPlacements";
describe("final-life ad eligibility", () => {
  it("never offers after the first or second lost life", () => {
    expect(extraLifeOffer(2, false, false)).toBe(false);
    expect(extraLifeOffer(1, false, false)).toBe(false);
    expect(extraLifeOffer(3, false, false)).toBe(false);
  });
  it("offers only after the final life ends the run", () => {
    expect(extraLifeOffer(0, true, false)).toBe(true);
    expect(extraLifeOffer(0, false, false)).toBe(false);
    expect(extraLifeOffer(0, true, true)).toBe(false);
  });
});
describe("five-level rewarded ad position", () => {
  it("offers after campaign levels 5 and 10, not 4 or 6", () => {
    expect(fiveLevelOffer(4, true, false, false)).toBe(true);
    expect(fiveLevelOffer(9, true, false, false)).toBe(true);
    expect(fiveLevelOffer(3, true, false, false)).toBe(false);
    expect(fiveLevelOffer(5, true, false, false)).toBe(false);
  });
  it("does not offer on failed runs, daily challenge or Endless", () => {
    expect(fiveLevelOffer(4, false, false, false)).toBe(false);
    expect(fiveLevelOffer(4, true, true, false)).toBe(false);
    expect(fiveLevelOffer(4, true, false, true)).toBe(false);
  });
});
describe("level-break ad moment", () => {
  it("plays straight after clearing a mid-district fifth level", () => {
    expect(levelBreakAdMoment(4, true, false, false)).toBe("level-clear");
    expect(levelBreakAdMoment(14, true, false, false)).toBe("level-clear");
  });
  it("waits until after the district celebration on a district's final level", () => {
    expect(levelBreakAdMoment(9, true, false, false)).toBe("after-celebration");
    expect(levelBreakAdMoment(99, true, false, false)).toBe("after-celebration");
  });
  it("never plays on other levels, failed runs, District Tour or Space Climb", () => {
    expect(levelBreakAdMoment(3, true, false, false)).toBeNull();
    expect(levelBreakAdMoment(9, false, false, false)).toBeNull();
    expect(levelBreakAdMoment(9, true, true, false)).toBeNull();
    expect(levelBreakAdMoment(9, true, false, true)).toBeNull();
  });
});
