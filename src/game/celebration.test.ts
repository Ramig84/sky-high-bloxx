import { describe, expect, it } from "vitest";
import { CELEBRATION, confettiChip, roofFall, starCount } from "./celebration";

describe("district celebration timing", () => {
  it("drops the roof faster and faster until it is seated", () => {
    const c = CELEBRATION;
    expect(roofFall(0)).toBe(c.roofHeight);
    const early = roofFall(c.roofStart) - roofFall(c.roofStart + 0.1), late = roofFall(c.roofLands - 0.1) - roofFall(c.roofLands);
    expect(late).toBeGreaterThan(early * 3);
    expect(roofFall(c.roofLands)).toBe(0);
    expect(roofFall(9)).toBe(0);
  });
  it("counts up to exactly the earned stars and never past them", () => {
    for (const total of [0, 7, 19, 30]) {
      let last = 0;
      for (let t = 0; t < 4; t += 0.05) { const n = starCount(t, total); expect(n).toBeGreaterThanOrEqual(last); expect(n).toBeLessThanOrEqual(total); last = n; }
      expect(starCount(0, total)).toBe(0);
      expect(starCount(CELEBRATION.starsFrom + CELEBRATION.starsFor, total)).toBe(total);
    }
  });
  it("throws paper to both sides only after the roof lands, then lets all of it fall away", () => {
    const c = CELEBRATION;
    for (let i = 0; i < c.confetti; i++) expect(confettiChip(i, c.roofLands - 0.01)).toBeNull();
    let left = 0, right = 0, rising = 0;
    for (let i = 0; i < c.firstBurst; i++) {
      const p = confettiChip(i, c.roofLands + 0.5);
      if (!p) continue;
      if (p.x < 0) left++; else right++;
      if (p.y > 30) rising++;
    }
    expect(left).toBe(c.firstBurst / 2); expect(right).toBe(c.firstBurst / 2);
    expect(rising).toBe(c.firstBurst);
    for (let i = 0; i < c.confetti; i++) expect(confettiChip(i, c.secondBurst + c.chipLife + 0.3)).toBeNull();
  });
});
