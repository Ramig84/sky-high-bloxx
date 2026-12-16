// Browser-safe layout for the home screen's living tower: fits game-sized floors and the
// crane between the logo and the Play sign on any phone height. Cosmetic only.
export type HomeLayout = { bh: number; bw: number; floors: number; baseY: number; hangY: number; hookHeight: number; slingGap: number };

export const HOME_SCENE = { minFloor: 34, maxFloor: 60, maxFloors: 3, signOverlap: 26, logoGap: 20, dropGap: 0.75, hook: 0.62, sling: 0.3, swingRate: 2.417, holdBeforeDrop: 1.2, reattach: 0.35, gravity: 1500 } as const;

/** `logoBottom` and `playTop` are screen positions; the tower stands behind the Play sign. */
export function homeLayout(logoBottom: number, playTop: number): HomeLayout {
  const c = HOME_SCENE, baseY = playTop + c.signOverlap, room = Math.max(0, baseY - logoBottom - c.logoGap);
  const crane = c.hook + c.sling, used = 1 + c.dropGap + crane; // hanging floor, clear air, hook
  const bh = Math.max(c.minFloor, Math.min(c.maxFloor, room / (c.maxFloors + used)));
  const floors = Math.max(1, Math.min(c.maxFloors, Math.floor(room / bh - used)));
  return { bh, bw: bh * 420 / 250, floors, baseY, hangY: logoBottom + c.logoGap + crane * bh + bh / 2, hookHeight: bh * c.hook, slingGap: bh * c.sling };
}
