// Cosmetic world-space effects. Fixed pools prevent allocations during stepping/drawing.
export const VFX = { chips: 64, blooms: 12, pops: 4, chipLife: 0.7, bloomLife: 0.48, popLife: 0.85, recoilTime: 0.24, splashLife: 0.22 } as const;
type ChipKind = "stone" | "spark" | "rain";
type Chip = { active: boolean; kind: ChipKind; x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; angle: number; spin: number; image: HTMLImageElement | null; cell: number };
type Bloom = { active: boolean; x: number; y: number; age: number; width: number; gold: boolean };
type Pop = { active: boolean; x: number; y: number; age: number; label: string; points: string };
export function releaseRecoil(age: number, reduced: boolean) {
  if (reduced || age <= 0 || age >= VFX.recoilTime) return 0;
  const t = age / VFX.recoilTime;
  return -5 * Math.sin(t * Math.PI * 2) * (1 - t) * (1 - t);
}
export function popProgress(age: number) {
  const t = Math.max(0, Math.min(1, age / VFX.popLife));
  return { rise: 24 * t, alpha: Math.min(1, t * 12, (1 - t) * 4), scale: 0.94 + 0.06 * Math.sin(Math.min(1, t * 5) * Math.PI / 2) };
}
export function rainSurfaceHit(oldX: number, oldY: number, x: number, y: number, left: number, right: number, surface: number) {
  if (y < oldY || x - oldX < -40 || Math.abs(x - oldX) > 80 || oldY > surface || y < surface) return null;
  const t = (surface - oldY) / Math.max(0.001, y - oldY);
  const hit = oldX + (x - oldX) * t;
  return hit >= left && hit <= right ? hit : null;
}

export class GameVfx {
  private readonly chips: Chip[] = Array.from({ length: VFX.chips }, () => ({ active: false, kind: "stone", x: 0, y: 0, vx: 0, vy: 0, age: 0, life: 0, size: 0, angle: 0, spin: 0, image: null, cell: 0 }));
  private readonly blooms: Bloom[] = Array.from({ length: VFX.blooms }, () => ({ active: false, x: 0, y: 0, age: 0, width: 0, gold: false }));
  private readonly pops: Pop[] = Array.from({ length: VFX.pops }, () => ({ active: false, x: 0, y: 0, age: 0, label: "", points: "" }));
  releaseAge: number = VFX.recoilTime;
  private cursor = 0;
  private bloomCursor = 0;
  private popCursor = 0;
  constructor(readonly reduced: boolean) {}
  clear() {
    for (const p of this.chips) p.active = false;
    for (const b of this.blooms) b.active = false;
    for (const p of this.pops) p.active = false;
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
  private bloom(x: number, y: number, width: number, gold = false) {
    const b = this.blooms[this.bloomCursor++ % VFX.blooms];
    if (!b) return;
    b.active = true; b.x = x; b.y = y; b.age = 0; b.width = width; b.gold = gold;
  }
  fracture(x: number, y: number, width: number, direction: number, material: HTMLImageElement) {
    this.bloom(x, y, width * 1.8);
    if (this.reduced) return;
    for (let i = 0; i < 12; i++) this.chip("stone", x + (i / 11 - 0.5) * width * 0.8, y,
      direction * (30 + i * 7) + (i % 2 ? 30 : -30), 65 + (i % 4) * 22, 3 + i % 3, material, i % 6);
  }
  perfect(x: number, y: number, width: number, combo: number, points: number) {
    const p = this.pops[this.popCursor++ % VFX.pops];
    if (p) { p.active = true; p.x = x; p.y = y; p.age = 0; p.label = `Perfect ×${Math.min(combo, 10)}`; p.points = `+${points}`; }
    if (this.reduced) return;
    this.bloom(x, y, width * 1.25, true);
    const count = Math.min(12, 4 + combo * 2);
    for (let i = 0; i < count; i++) {
      const a = i / count * Math.PI * 2;
      this.chip("spark", x, y, Math.cos(a) * 85, Math.sin(a) * 70 + 30, 3.5, null, i % 6);
    }
  }
  collision(x: number, y: number, direction: number, material: HTMLImageElement) {
    this.bloom(x, y, 55);
    if (this.reduced) return;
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
    for (const b of this.blooms) if (b.active) { b.age += dt; if (b.age >= VFX.bloomLife) b.active = false; }
    for (const p of this.pops) if (p.active) { p.age += dt; if (p.age >= VFX.popLife) p.active = false; }
  }
  counts() { return { chips: this.chips.filter(p => p.active).length, blooms: this.blooms.filter(b => b.active).length, pops: this.pops.filter(p => p.active).length }; }
  drawDust(ctx: CanvasRenderingContext2D, dust: HTMLImageElement, glow: HTMLImageElement | null, centre: number, toY: (y: number) => number) {
    if (!dust.complete || !dust.naturalWidth) return;
    const cw = dust.naturalWidth / 4, ch = dust.naturalHeight / 2;
    for (const b of this.blooms) {
      if (!b.active) continue;
      const t = b.age / VFX.bloomLife, pose = Math.min(7, Math.floor(t * 8));
      ctx.save(); ctx.globalAlpha = (1 - t) * (this.reduced ? 0.2 : b.gold ? 0.28 : 0.65);
      if (b.gold && glow?.complete && glow.naturalWidth) {
        ctx.globalCompositeOperation = "screen";
        const spread = b.width * (0.55 + t * 0.45);
        ctx.drawImage(glow, centre + b.x - spread / 2, toY(b.y) - 9, spread, 18);
      } else {
        const h = b.width * ch / cw * 0.5;
        ctx.drawImage(dust, pose % 4 * cw, Math.floor(pose / 4) * ch, cw, ch, centre + b.x - b.width / 2, toY(b.y) - h * 0.6, b.width, h);
      }
      ctx.restore();
    }
  }
  draw(ctx: CanvasRenderingContext2D, confetti: HTMLImageElement, rain: HTMLImageElement, centre: number, height: number, toY: (y: number) => number, ink: string, paper: string, width: number, glow: HTMLImageElement | null = null) {
    for (const p of this.chips) {
      if (!p.active) continue;
      const y = toY(p.y);
      if (y < -20 || y > height + 20) continue;
      ctx.save(); ctx.translate(centre + p.x, y); ctx.rotate(p.angle);
      ctx.globalAlpha = Math.min(1, (1 - p.age / p.life) * 3) * (p.kind === "rain" ? 0.4 : 0.85);
      if (p.kind === "stone" && p.image?.complete && p.image.naturalWidth) {
        // Crop actual facade/steel pigment, not paper confetti posing as masonry.
        const iw = p.image.naturalWidth, ih = p.image.naturalHeight;
        ctx.drawImage(p.image, iw * (0.08 + p.cell * 0.035), ih * 0.78, iw * 0.035, ih * 0.08, -p.size / 2, -p.size / 2, p.size, p.size);
      } else if (p.kind === "spark" && glow?.complete && glow.naturalWidth) {
        ctx.globalCompositeOperation = "screen";
        ctx.drawImage(glow, -p.size, -p.size, p.size * 2, p.size * 2);
      } else if (p.kind === "rain" && rain.complete && rain.naturalWidth) {
        ctx.drawImage(rain, p.cell * 32, 0, 32, 96, -p.size / 2, -p.size, p.size, p.size * 2);
      } else if (confetti.complete && confetti.naturalWidth) {
        ctx.drawImage(confetti, p.cell * 32, 0, 32, 48, -p.size / 2, -p.size / 2, p.size, p.size * 1.5);
      }
      ctx.restore();
    }
    for (const p of this.pops) {
      if (!p.active) continue;
      const t = Math.max(0, Math.min(1, p.age / VFX.popLife));
      const y = toY(p.y) - 12 - (this.reduced ? 0 : 24 * t);
      // Keep exact points beside the contact, clear of the existing central coin flight.
      const side = p.x > -width * 0.15 ? -1 : 1;
      const x = Math.max(72, Math.min(width - 72, centre + p.x + side * 82));
      ctx.save(); ctx.translate(x, Math.max(95, y));
      if (!this.reduced) { const scale = 0.94 + 0.06 * Math.sin(Math.min(1, t * 5) * Math.PI / 2); ctx.scale(scale, scale); }
      ctx.globalAlpha = Math.min(1, t * 12, (1 - t) * 4); ctx.textAlign = "center"; ctx.textBaseline = "bottom";
      ctx.font = '600 14px Fredoka, sans-serif'; ctx.strokeStyle = paper; ctx.lineWidth = 3; ctx.lineJoin = "round"; ctx.fillStyle = ink;
      ctx.strokeText(p.label, 0, -14); ctx.fillText(p.label, 0, -14);
      ctx.font = '500 12px Fredoka, sans-serif'; ctx.strokeText(p.points, 0, 0); ctx.fillText(p.points, 0, 0);
      ctx.restore();
    }
  }
}
