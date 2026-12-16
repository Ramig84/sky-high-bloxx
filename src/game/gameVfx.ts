// Cosmetic world-space effects. Fixed pools prevent allocations during stepping/drawing.
export const VFX = { chips: 64, blooms: 12, pops: 4, puffs: 32, bursts: 4, chipLife: 0.8, bloomLife: 0.48, popLife: 0.95, puffLife: 0.72, burstLife: 0.58, recoilTime: 0.24, splashLife: 0.22, crackAt: 0.16 } as const;
export const DUST_POSES = 8;
type ChipKind = "stone" | "spark" | "rain";
type Chip = { active: boolean; kind: ChipKind; x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; angle: number; spin: number; image: HTMLImageElement | null; cell: number };
type Bloom = { active: boolean; x: number; y: number; age: number; width: number };
type Pop = { active: boolean; x: number; y: number; age: number; label: string; points: string };
type Puff = { active: boolean; x: number; y: number; vx: number; vy: number; age: number; size: number; side: number };
type Burst = { active: boolean; x: number; y: number; age: number; width: number };
const decoded = (i: HTMLImageElement | null | undefined): i is HTMLImageElement => !!i && i.complete && i.naturalWidth > 0;

export function releaseRecoil(age: number, reduced: boolean) {
  if (reduced || age <= 0 || age >= VFX.recoilTime) return 0;
  const t = age / VFX.recoilTime;
  return -5 * Math.sin(t * Math.PI * 2) * (1 - t) * (1 - t);
}
export function popProgress(age: number) {
  const t = Math.max(0, Math.min(1, age / VFX.popLife));
  // Overshoot on arrival, then settle: the word lands with the floor instead of fading in.
  const punch = t < 0.16 ? 0.7 + 0.5 * (t / 0.16) : 1 + 0.2 * Math.max(0, 1 - (t - 0.16) / 0.14);
  return { rise: 26 * t, alpha: Math.min(1, t * 12, (1 - t) * 4), scale: punch };
}
/** Whole authored dust pose for a puff of this age (delayed puffs wait at -1). */
export function puffPose(age: number): number {
  if (age < 0 || age >= VFX.puffLife) return -1;
  return Math.min(DUST_POSES - 1, Math.floor((age / VFX.puffLife) * DUST_POSES));
}
/** How far the two halves of a broken floor have parted, in pixels and radians. */
export function crackSpread(age: number, reduced: boolean) {
  const u = reduced ? 0 : Math.max(0, age - VFX.crackAt);
  return { gap: Math.min(40, u * 58), twist: Math.min(0.5, u * 0.9) };
}
export function rainSurfaceHit(oldX: number, oldY: number, x: number, y: number, left: number, right: number, surface: number) {
  if (y < oldY || x - oldX < -40 || Math.abs(x - oldX) > 80 || oldY > surface || y < surface) return null;
  const t = (surface - oldY) / Math.max(0.001, y - oldY);
  const hit = oldX + (x - oldX) * t;
  return hit >= left && hit <= right ? hit : null;
}

export class GameVfx {
  private readonly chips: Chip[] = Array.from({ length: VFX.chips }, () => ({ active: false, kind: "stone", x: 0, y: 0, vx: 0, vy: 0, age: 0, life: 0, size: 0, angle: 0, spin: 0, image: null, cell: 0 }));
  private readonly blooms: Bloom[] = Array.from({ length: VFX.blooms }, () => ({ active: false, x: 0, y: 0, age: 0, width: 0 }));
  private readonly pops: Pop[] = Array.from({ length: VFX.pops }, () => ({ active: false, x: 0, y: 0, age: 0, label: "", points: "" }));
  private readonly puffs: Puff[] = Array.from({ length: VFX.puffs }, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, age: 0, size: 0, side: 1 }));
  private readonly bursts: Burst[] = Array.from({ length: VFX.bursts }, () => ({ active: false, x: 0, y: 0, age: 0, width: 0 }));
  releaseAge: number = VFX.recoilTime;
  private cursor = 0;
  private bloomCursor = 0;
  private popCursor = 0;
  private puffCursor = 0;
  private burstCursor = 0;
  constructor(readonly reduced: boolean) {}
  clear() {
    for (const p of this.chips) p.active = false;
    for (const b of this.blooms) b.active = false;
    for (const p of this.pops) p.active = false;
    for (const p of this.puffs) p.active = false;
    for (const b of this.bursts) b.active = false;
    this.releaseAge = VFX.recoilTime;
  }
  release() { this.releaseAge = 0; }
  private chip(kind: ChipKind, x: number, y: number, vx: number, vy: number, size: number, image: HTMLImageElement | null, cell: number) {
    const p = this.chips[this.cursor++ % VFX.chips];
    if (!p) return;
    p.active = true; p.kind = kind; p.x = x; p.y = y; p.vx = vx; p.vy = vy;
    p.age = 0; p.life = kind === "rain" ? VFX.splashLife : VFX.chipLife;
    p.size = size; p.image = image; p.cell = cell; p.angle = cell * 1.7; p.spin = vx * 0.045;
  }
  /** One painted puff; `delay` holds it back so a group reads as a rolling billow, not one stamp. */
  private puff(x: number, y: number, vx: number, vy: number, size: number, delay = 0) {
    const p = this.puffs[this.puffCursor++ % VFX.puffs];
    if (!p) return;
    p.active = true; p.x = x; p.y = y; p.vx = this.reduced ? 0 : vx; p.vy = this.reduced ? 0 : vy;
    p.age = -delay; p.size = size; p.side = vx < 0 ? -1 : 1;
  }
  /** Dust squeezed out of the joint: it leaves both ends of the landed floor and rolls outward. */
  landing(x: number, y: number, width: number, perfect: boolean) {
    const force = perfect ? 1.3 : 1;
    for (const side of [-1, 1]) {
      this.puff(x + side * width * 0.44, y + 3, side * 78 * force, 9, width * 0.56 * force);
      if (this.reduced) continue;
      this.puff(x + side * width * 0.36, y + 1, side * 46 * force, 20, width * 0.4, 0.06);
      this.puff(x + side * width * 0.5, y + 2, side * 120 * force, 3, width * 0.3, 0.03);
    }
  }
  /** A falling floor sheds dust as it tumbles. */
  trail(x: number, y: number, size: number, direction: number) { if (!this.reduced) this.puff(x, y, direction * -14, 26, size); }
  fracture(x: number, y: number, width: number, direction: number, material: HTMLImageElement) {
    for (let i = 0; i < (this.reduced ? 2 : 6); i++)
      this.puff(x + (i / 5 - 0.5) * width, y + 2, (i % 2 ? 1 : -1) * (50 + i * 16) + direction * 30, 16 + (i % 3) * 14, width * (0.48 + (i % 3) * 0.1), i * 0.035);
    if (this.reduced) return;
    for (let i = 0; i < 18; i++) this.chip("stone", x + (i / 17 - 0.5) * width * 0.9, y,
      direction * (40 + i * 8) + (i % 2 ? 46 : -46), 80 + (i % 5) * 26, 4 + i % 4, material, i % 6);
  }
  /** A fallen floor hitting the street: a low burst of dust and masonry. */
  smash(x: number, y: number, width: number, material: HTMLImageElement) {
    for (let i = 0; i < (this.reduced ? 2 : 5); i++)
      this.puff(x + (i / 4 - 0.5) * width * 0.8, y + 4, (i - 2) * 58 || 20, 12 + (i % 2) * 22, width * (0.6 + (i % 2) * 0.16), i * 0.03);
    if (this.reduced) return;
    for (let i = 0; i < 12; i++) this.chip("stone", x + (i / 11 - 0.5) * width * 0.7, y + 4, (i - 5.5) * 34, 110 + (i % 4) * 40, 4 + i % 4, material, i % 6);
  }
  /** A floor breaking in two mid-fall: a small puff and chips from the crack. */
  crumble(x: number, y: number, width: number, material: HTMLImageElement) {
    if (this.reduced) return;
    this.puff(x, y, 12, 18, width * 0.5);
    for (let i = 0; i < 5; i++) this.chip("stone", x, y + (i - 2) * 6, (i - 2) * 38, 30 + i * 18, 3 + i % 3, material, i);
  }
  /** `y` is the top of the landed floor (for the words); the burst sits `floorHeight` lower, on the joint. */
  perfect(x: number, y: number, width: number, combo: number, points: number, floorHeight = 0) {
    const p = this.pops[this.popCursor++ % VFX.pops];
    if (p) { p.active = true; p.x = x; p.y = y; p.age = 0; p.label = `Perfect ×${Math.min(combo, 10)}`; p.points = `+${points}`; }
    this.sparkle(x, y - floorHeight, width, combo);
  }
  /** The golden moment of a Perfect: warm contact glow, painted burst and sparks. */
  sparkle(x: number, y: number, width: number, combo: number) {
    const g = this.blooms[this.bloomCursor++ % VFX.blooms];
    if (g) { g.active = true; g.x = x; g.y = y; g.age = 0; g.width = width * 1.25; }
    if (this.reduced) return;
    const b = this.bursts[this.burstCursor++ % VFX.bursts];
    if (b) { b.active = true; b.x = x; b.y = y; b.age = 0; b.width = width * (2.5 + Math.min(combo, 6) * 0.12); }
    const count = Math.min(12, 4 + combo * 2);
    for (let i = 0; i < count; i++) {
      const a = i / count * Math.PI * 2;
      this.chip("spark", x, y, Math.cos(a) * 95, Math.sin(a) * 70 + 40, 3.5, null, i % 6);
    }
  }
  collision(x: number, y: number, direction: number, material: HTMLImageElement) {
    this.puff(x, y, direction * 40, 10, 44);
    if (this.reduced) return;
    this.puff(x, y, direction * -30, 22, 34, 0.05);
    for (let i = 0; i < 10; i++) this.chip(i % 3 ? "spark" : "stone", x, y,
      direction * (65 + i * 12), (i - 4) * 26, 3 + i % 3, material, i % 6);
  }
  splash(x: number, y: number) {
    if (this.reduced) return;
    for (let i = 0; i < 3; i++) this.chip("rain", x, y, (i - 1) * 24, 30 + i % 2 * 12, 2, null, i);
  }
  step(dt: number) {
    if (dt <= 0) return;
    this.releaseAge += dt;
    for (const p of this.chips) {
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) { p.active = false; continue; }
      const gravity = p.kind === "rain" ? 350 : 240;
      p.x += p.vx * dt; p.y += p.vy * dt - gravity * dt * dt / 2; p.vy -= gravity * dt; p.angle += p.spin * dt;
    }
    for (const p of this.puffs) {
      if (!p.active) continue;
      const before = p.age;
      p.age += dt;
      if (p.age >= VFX.puffLife) { p.active = false; continue; }
      // Exact exponential drag, so travel is the same at any frame rate.
      const moved = Math.min(dt, Math.max(0, p.age)), drag = 3.4;
      if (moved > 0) {
        const t0 = Math.max(0, before), slide = (Math.exp(-drag * t0) - Math.exp(-drag * (t0 + moved))) / drag;
        p.x += p.vx * slide; p.y += p.vy * slide;
      }
    }
    for (const b of this.blooms) if (b.active) { b.age += dt; if (b.age >= VFX.bloomLife) b.active = false; }
    for (const b of this.bursts) if (b.active) { b.age += dt; if (b.age >= VFX.burstLife) b.active = false; }
    for (const p of this.pops) if (p.active) { p.age += dt; if (p.age >= VFX.popLife) p.active = false; }
  }
  counts() {
    const live = (list: readonly { active: boolean }[]) => list.filter(p => p.active).length;
    return { chips: live(this.chips), blooms: live(this.blooms), pops: live(this.pops), puffs: live(this.puffs), bursts: live(this.bursts) };
  }
  /** Behind the facades: rolling dust and the warm contact glow of a Perfect. */
  drawDust(ctx: CanvasRenderingContext2D, dust: HTMLImageElement, glow: HTMLImageElement | null, centre: number, toY: (y: number) => number) {
    if (decoded(dust)) {
      const cw = dust.naturalWidth / 4, ch = dust.naturalHeight / 2;
      for (const p of this.puffs) {
        const pose = p.active ? puffPose(p.age) : -1;
        if (pose < 0) continue;
        const t = p.age / VFX.puffLife, w = p.size * 1.5, h = w * ch / cw;
        ctx.save();
        ctx.globalAlpha = (t < 0.7 ? 1 : (1 - t) / 0.3) * (this.reduced ? 0.45 : 0.92);
        ctx.translate(centre + p.x, toY(p.y)); ctx.scale(p.side, 1);
        ctx.drawImage(dust, pose % 4 * cw, Math.floor(pose / 4) * ch, cw, ch, -w * 0.42, -h * 0.56, w, h);
        ctx.restore();
      }
    }
    if (!decoded(glow)) return;
    for (const b of this.blooms) {
      if (!b.active) continue;
      const t = b.age / VFX.bloomLife, spread = b.width * (0.55 + t * 0.45);
      ctx.save(); ctx.globalAlpha = (1 - t) * (this.reduced ? 0.2 : 0.3); ctx.globalCompositeOperation = "screen";
      ctx.drawImage(glow, centre + b.x - spread / 2, toY(b.y) - 9, spread, 18);
      ctx.restore();
    }
  }
  draw(ctx: CanvasRenderingContext2D, confetti: HTMLImageElement, rain: HTMLImageElement, centre: number, height: number, toY: (y: number) => number, ink: string, paper: string, width: number, glow: HTMLImageElement | null = null, burst: HTMLImageElement | null = null) {
    if (decoded(burst)) {
      const cell = burst.naturalWidth / 4;
      for (const b of this.bursts) {
        if (!b.active) continue;
        const t = b.age / VFX.burstLife, pose = Math.min(7, Math.floor(t * 8)), w = b.width * (0.9 + t * 0.25);
        // Painted gold over the scene (it would bleach to white if added to a bright sky).
        ctx.save(); ctx.globalAlpha = Math.min(1, (1 - t) * 3);
        ctx.drawImage(burst, pose % 4 * cell, Math.floor(pose / 4) * cell, cell, cell, centre + b.x - w / 2, toY(b.y) - w / 2, w, w);
        ctx.restore();
      }
    }
    for (const p of this.chips) {
      if (!p.active) continue;
      const y = toY(p.y);
      if (y < -20 || y > height + 20) continue;
      ctx.save(); ctx.translate(centre + p.x, y); ctx.rotate(p.angle);
      ctx.globalAlpha = Math.min(1, (1 - p.age / p.life) * 3) * (p.kind === "rain" ? 0.4 : 0.9);
      if (p.kind === "stone" && decoded(p.image)) {
        // Crop actual facade/steel pigment, not paper confetti posing as masonry.
        const iw = p.image.naturalWidth, ih = p.image.naturalHeight;
        ctx.drawImage(p.image, iw * (0.08 + p.cell * 0.035), ih * 0.78, iw * 0.035, ih * 0.08, -p.size / 2, -p.size / 2, p.size, p.size);
      } else if (p.kind === "spark" && decoded(burst)) {
        // A fleck of the same painted gold as the burst, never a pasted square.
        const cell = burst.naturalWidth / 4;
        ctx.drawImage(burst, cell * 0.25, cell * 0.25, cell * 0.5, cell * 0.5, -p.size * 1.6, -p.size * 1.6, p.size * 3.2, p.size * 3.2);
      } else if (p.kind === "spark" && decoded(glow)) {
        ctx.globalCompositeOperation = "screen";
        ctx.drawImage(glow, -p.size, -p.size, p.size * 2, p.size * 2);
      } else if (p.kind === "rain" && decoded(rain)) {
        ctx.drawImage(rain, p.cell * 32, 0, 32, 96, -p.size / 2, -p.size, p.size, p.size * 2);
      } else if (decoded(confetti)) {
        ctx.drawImage(confetti, p.cell * 32, 0, 32, 48, -p.size / 2, -p.size / 2, p.size, p.size * 1.5);
      }
      ctx.restore();
    }
    for (const p of this.pops) {
      if (!p.active) continue;
      const m = popProgress(p.age);
      const y = toY(p.y) - 14 - (this.reduced ? 0 : m.rise);
      // Keep exact points beside the contact, clear of the existing central coin flight.
      const side = p.x > -width * 0.15 ? -1 : 1;
      const x = Math.max(78, Math.min(width - 78, centre + p.x + side * 92));
      ctx.save(); ctx.translate(x, Math.max(100, y));
      if (!this.reduced) ctx.scale(m.scale, m.scale);
      ctx.globalAlpha = m.alpha; ctx.textAlign = "center"; ctx.textBaseline = "bottom";
      ctx.font = '700 19px Fredoka, sans-serif'; ctx.strokeStyle = paper; ctx.lineWidth = 4.5; ctx.lineJoin = "round"; ctx.fillStyle = ink;
      ctx.strokeText(p.label, 0, -17); ctx.fillText(p.label, 0, -17);
      ctx.font = '600 15px Fredoka, sans-serif'; ctx.lineWidth = 3.5; ctx.strokeText(p.points, 0, 0); ctx.fillText(p.points, 0, 0);
      ctx.restore();
    }
  }
}
