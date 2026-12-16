import { describe, expect, it } from "vitest";
import { GameVfx, VFX, popProgress, rainSurfaceHit, releaseRecoil } from "./gameVfx";
const material = () => new Image();
describe("cosmetic world effects", () => {
  it("caps fracture particles and clears every effect on restart", () => {
    const fx = new GameVfx(false);
    for (let i = 0; i < 30; i++) fx.fracture(0, 50, 96, 1, material());
    expect(fx.counts()).toEqual({ chips: VFX.chips, blooms: VFX.blooms, pops: 0 });
    fx.perfect(0, 50, 96, 3, 75); fx.release(); fx.clear();
    expect(fx.counts()).toEqual({ chips: 0, blooms: 0, pops: 0 });
    expect(releaseRecoil(fx.releaseAge, false)).toBe(0);
  });
  it("expires every effect and freezes on a zero simulation step", () => {
    const fx = new GameVfx(false); fx.collision(0, 20, -1, material()); fx.perfect(0, 20, 96, 1, 25);
    const before = fx.counts(); fx.step(0); expect(fx.counts()).toEqual(before);
    fx.step(1); expect(fx.counts()).toEqual({ chips: 0, blooms: 0, pops: 0 });
  });
  it("keeps reduced-motion feedback quiet without recoil or flying particles", () => {
    const fx = new GameVfx(true); fx.fracture(0, 50, 96, -1, material()); fx.perfect(0, 50, 96, 2, 50); fx.splash(0, 0);
    expect(fx.counts()).toEqual({ chips: 0, blooms: 1, pops: 1 });
    expect(releaseRecoil(0.04, true)).toBe(0);
  });
  it("recoils only after release and settles within its bounded duration", () => {
    expect(releaseRecoil(0, false)).toBe(0);
    expect(releaseRecoil(0.04, false)).toBeLessThan(0);
    for (let t = 0; t < 0.4; t += 1 / 120) expect(Math.abs(releaseRecoil(t, false))).toBeLessThanOrEqual(5);
    expect(releaseRecoil(VFX.recoilTime, false)).toBe(0);
  });
  it("shows exact earned points locally without changing any reward", () => {
    const fx = new GameVfx(false); fx.perfect(0, 50, 96, 3, 75);
    expect(fx.counts().pops).toBe(1);
    expect(popProgress(0).alpha).toBe(0);
    expect(popProgress(0.1).alpha).toBe(1);
    expect(popProgress(VFX.popLife).alpha).toBe(0);
  });
  it("splashes only at a real downward roof crossing, never on screen wraps", () => {
    expect(rainSurfaceHit(20, 90, 22, 110, 0, 96, 100)).toBe(21);
    expect(rainSurfaceHit(120, 90, 122, 110, 0, 96, 100)).toBeNull();
    expect(rainSurfaceHit(20, 600, 22, 0, 0, 96, 100)).toBeNull();
    expect(rainSurfaceHit(390, 90, 0, 110, 0, 96, 100)).toBeNull();
  });
});

describe("painted effect rendering", () => {
  function context() {
    const calls = { images: [] as unknown[][], text: [] as unknown[][], positions: [] as number[][] };
    const ctx = new Proxy({ globalAlpha: 1,
      drawImage: (...args: unknown[]) => calls.images.push(args),
      fillText: (...args: unknown[]) => calls.text.push(args),
      translate: (x: number, y: number) => calls.positions.push([x, y]),
    }, { get: (target, key) => key in target ? Reflect.get(target, key) : () => {}, set: (target, key, value) => { Reflect.set(target, key, value); return true; } });
    return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
  }
  function decoded() {
    const image = new Image();
    Object.defineProperties(image, { complete: { value: true }, naturalWidth: { value: 192 }, naturalHeight: { value: 48 } });
    return image;
  }
  it("renders the awarded points and capped combo from the actual landing", () => {
    const fx = new GameVfx(false), { ctx, calls } = context(), art = decoded();
    fx.perfect(0, 50, 96, 12, 250); fx.step(0.1);
    fx.draw(ctx, art, art, 160, 568, y => 500 - y, "#302015", "#eee1c0", 320);
    expect(calls.text.map(c => c[0])).toEqual(["Perfect ×10", "+250"]);
    expect(calls.images.length).toBeGreaterThan(0);
    fx.clear(); calls.images.length = 0; calls.text.length = 0;
    fx.draw(ctx, art, art, 160, 568, y => 500 - y, "#302015", "#eee1c0", 320);
    expect(calls.images).toEqual([]); expect(calls.text).toEqual([]);
  });
  it("uses facade pigment for masonry and whole dust poses at the fracture", () => {
    const fx = new GameVfx(false), { ctx, calls } = context(), facade = decoded(), dust = decoded();
    fx.fracture(0, 50, 96, 1, facade); fx.step(0.1);
    fx.drawDust(ctx, dust, null, 160, y => 500 - y);
    fx.draw(ctx, dust, dust, 160, 568, y => 500 - y, "#302015", "#eee1c0", 320);
    expect(calls.images[0]?.[0]).toBe(dust);
    expect(calls.images.filter(c => c[0] === facade)).toHaveLength(12);
  });
  it("particle travel is identical at 30 and 120 updates per second", () => {
    const positions = [30, 120].map(rate => {
      const fx = new GameVfx(false), { ctx, calls } = context(), art = decoded();
      fx.collision(0, 50, 1, art);
      for (let i = 0; i < rate / 2; i++) fx.step(1 / rate);
      fx.draw(ctx, art, art, 160, 568, y => 500 - y, "#302015", "#eee1c0", 320);
      return calls.positions;
    });
    expect(positions[0]?.length).toBe(10);
    for (let i = 0; i < 10; i++) {
      expect(positions[0]?.[i]?.[0]).toBeCloseTo(positions[1]?.[i]?.[0] ?? NaN, 8);
      expect(positions[0]?.[i]?.[1]).toBeCloseTo(positions[1]?.[i]?.[1] ?? NaN, 8);
    }
  });
});
