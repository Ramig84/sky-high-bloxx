// Browser-safe timing for the district celebration: the roof's fall, the paper burst and
// the star count-up. Cosmetic only — stars shown are the stars already earned.
export const CELEBRATION = { floors: 5, floorWidth: 90, ground: 534, roofStart: 0.25, roofLands: 1.35, roofHeight: 85, lampStep: 0.12, confetti: 60, firstBurst: 40, secondBurst: 1.7, chipLife: 3.6, starsFrom: 1.35, starsFor: 1.1 } as const;

/** Height of the roof above its seat: it falls faster and faster, so it lands with weight. */
export function roofFall(t: number): number {
  const c = CELEBRATION, u = Math.max(0, Math.min(1, (t - c.roofStart) / (c.roofLands - c.roofStart)));
  return c.roofHeight * (1 - u * u);
}

export type Chip = { x: number; y: number; spin: number; alpha: number };
const chip: Chip = { x: 0, y: 0, spin: 0, alpha: 0 };
/** Paper chip `i` at time `t`, relative to the roof seat (y up). Returns a shared object, or null when not flying. */
export function confettiChip(i: number, t: number): Chip | null {
  const c = CELEBRATION, age = t - (i < c.firstBurst ? c.roofLands : c.secondBurst) - scatter(i, 1) * 0.25;
  if (age < 0 || age >= c.chipLife) return null;
  const side = i % 2 ? 1 : -1, drag = 1.6, gravity = 260;
  const out = (1 - Math.exp(-drag * age)) / drag; // paper slows quickly, then drifts down
  const vx = side * (25 + scatter(i, 2) * 190), vy = 150 + scatter(i, 3) * 210;
  chip.x = side * 26 + vx * out + Math.sin(age * (2 + scatter(i, 4) * 2) + i) * 7;
  chip.y = 16 + (vy + gravity / drag) * out - gravity * age / drag;
  chip.spin = side * age * (1.5 + scatter(i, 5) * 2.4) + i;
  chip.alpha = Math.min(1, age * 12, (c.chipLife - age) / 0.8);
  return chip;
}
/** Repeatable 0..1 scatter per chip and trait, so the burst is loose but identical every time. */
function scatter(i: number, trait: number) {
  const v = Math.sin(i * 12.9898 + trait * 78.233) * 43758.5453;
  return v - Math.floor(v);
}

/** Stars shown while counting up; always ends on exactly the earned total. */
export function starCount(t: number, total: number): number {
  const c = CELEBRATION, u = Math.max(0, Math.min(1, (t - c.starsFrom) / c.starsFor));
  return u >= 1 ? total : Math.floor(total * (1 - (1 - u) * (1 - u)));
}
