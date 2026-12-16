import { describe, expect, it } from "vitest";
import { HOME_SCENE, homeLayout } from "./homeScene";

describe("home screen tower layout", () => {
  it("fills a tall phone with three game-sized floors under the crane", () => {
    const l = homeLayout(220, 520);
    expect(l.floors).toBe(3);
    expect(l.bh).toBeGreaterThan(50);
    expect(l.bw / l.bh).toBeCloseTo(420 / 250, 6); // the floor painting's own proportions
  });
  it("never lets the hanging floor touch the logo or the tower on any height", () => {
    for (let room = 60; room <= 520; room += 7) {
      const logoBottom = 200, l = homeLayout(logoBottom, logoBottom + room);
      const hookTop = l.hangY - l.bh / 2 - l.slingGap - l.hookHeight;
      const towerTop = l.baseY - l.floors * l.bh;
      expect(hookTop).toBeGreaterThanOrEqual(logoBottom + HOME_SCENE.logoGap - 0.001);
      expect(l.floors).toBeGreaterThanOrEqual(1);
      expect(l.floors).toBeLessThanOrEqual(HOME_SCENE.maxFloors);
      if (room >= 190) expect(towerTop - (l.hangY + l.bh / 2)).toBeGreaterThan(l.bh * 0.5);
    }
  });
  it("shrinks floors, not the gap, on short phones", () => {
    const l = homeLayout(245, 400);
    expect(l.bh).toBe(HOME_SCENE.minFloor);
    expect(l.floors).toBeLessThan(3);
  });
});
