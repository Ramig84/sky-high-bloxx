// A continuous painted scene: finish the roof, then reveal the next district.
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Map, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { districtFloors, districtStreet, phoneArtwork, tabletArtwork } from "./artwork";
import { DISTRICTS, districtStars, LEVELS_PER_DISTRICT, type Stars } from "./levels";
import { confettiSrc, getImage, roofSrc } from "./preload";
import { birdPath } from "./sky";
import { sfx } from "./audio";
import contactSrc from "@/assets/painted-ground-contact.webp";
import footingSrc from "@/assets/storybook-footing.webp";
import ambientSrc from "@/assets/ambient.webp";
import { atmosphereArtwork, drawAtmosphere } from "./paintedAtmosphere";
import { GameVfx } from "./gameVfx";
import { settleSquash, windowGlow, WINDOW_PANES } from "./impact";
import { CELEBRATION, confettiChip, roofFall, starCount } from "./celebration";
import dustSrc from "@/assets/landing-dust-side.webp";
import burstSrc from "@/assets/perfect-burst.webp";
import glowSrc from "@/assets/window-glow.webp";

const ease = (t: number) => { const n = Math.max(0, Math.min(1, t)); return n * n * (3 - 2 * n); };

export function DistrictCelebration({ district, stars, onNext, onMap }: { district: number; stars: Stars; onNext?: (() => void) | undefined; onMap: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const done = DISTRICTS[district], next = DISTRICTS[district + 1] ?? null;

  useEffect(() => {
    const el = canvas.current;
    if (!el || !done) return;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    const tablet = window.matchMedia("(min-width: 600px)").matches;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const art = tablet ? tabletArtwork : phoneArtwork;
    const bird = getImage(art.birdSrc), ambient = getImage(ambientSrc);
    const paintedCloud = getImage(atmosphereArtwork.cloud);
    const from = { street: getImage(districtStreet(done.id, tablet)), floors: districtFloors(done.id, tablet).map(getImage) };
    const to = next ? { street: getImage(districtStreet(next.id, tablet)), floors: districtFloors(next.id, tablet).map(getImage) } : null;
    const roof = getImage(roofSrc), contact = getImage(contactSrc), footing = getImage(footingSrc), confetti = getImage(confettiSrc);
    const dust = getImage(dustSrc), burst = getImage(burstSrc), glow = getImage(glowSrc);
    const vfx = new GameVfx(reduce);
    let frame = 0, start = 0, width = 394, pausedAt = 0, lastT = 0, landed = false;
    const resize = () => {
      const bounds = el.getBoundingClientRect(), ratio = Math.min(window.devicePixelRatio || 1, 2);
      el.width = Math.round(bounds.width * ratio); el.height = Math.round(bounds.height * ratio);
      width = bounds.width / Math.max(1, bounds.height) * 700;
    };
    const observer = new ResizeObserver(resize); observer.observe(el); resize();
    const paint = (scene: typeof from, count: number, roofDrop: number, alpha: number, litFrom = -1, t = 0) => {
      ctx.save(); ctx.globalAlpha = alpha;
      const street = scene.street;
      const scale = Math.max(width / street.naturalWidth, 700 / street.naturalHeight);
      ctx.drawImage(street, (width - street.naturalWidth * scale) / 2, (700 - street.naturalHeight * scale) / 2, street.naturalWidth * scale, street.naturalHeight * scale);
      const bw = CELEBRATION.floorWidth, bh = bw * 250 / 420, ground = CELEBRATION.ground;
      // The roof lands with weight: the finished tower gives a little, then stands.
      const sq = litFrom >= 0 ? settleSquash(t - litFrom) : 0;
      if (sq > 0) { ctx.translate(width / 2, ground); ctx.scale(1 + sq * 0.4, 1 - sq); ctx.translate(-width / 2, -ground); }
      if (litFrom >= 0) vfx.drawDust(ctx, dust, glow, width / 2, y => ground - y);
      // Same stone footing, pigment joins and painted proportions as gameplay.
      ctx.save(); ctx.globalCompositeOperation = "multiply"; ctx.globalAlpha *= 0.35;
      ctx.drawImage(contact, width / 2 - 74, ground + 14, 148, 9); ctx.restore();
      ctx.save(); ctx.globalAlpha *= 0.85;
      ctx.drawImage(footing, width / 2 - 51, ground - 1, 102, 13); ctx.restore();
      for (let i = 0; i < count; i++) {
        const tile = scene.floors[i === 0 ? 3 : (i - 1) % 3];
        if (!tile) continue;
        ctx.drawImage(tile, width / 2 - bw / 2, ground - (i + 1) * bh, bw, bh);
        if (i > 0) {
          ctx.save(); ctx.globalCompositeOperation = "multiply"; ctx.globalAlpha *= 0.15;
          ctx.drawImage(contact, width / 2 - bw / 2, ground - i * bh - 2, bw, 4); ctx.restore();
          // Lamps come on from the top floor down once the roof is on.
          const g = litFrom >= 0 ? windowGlow(t - litFrom - (count - 1 - i) * CELEBRATION.lampStep) : 0;
          if (g > 0) for (const pane of WINDOW_PANES) {
            ctx.save(); ctx.globalCompositeOperation = "screen"; ctx.globalAlpha *= g * 0.85;
            ctx.drawImage(glow, width / 2 - bw / 2 + pane.x0 * bw, ground - (i + 1) * bh + pane.y0 * bh, (pane.x1 - pane.x0) * bw, (pane.y1 - pane.y0) * bh);
            ctx.restore();
          }
        }
      }
      const rw = bw * 1.06, rh = rw * roof.naturalHeight / roof.naturalWidth;
      ctx.drawImage(roof, width / 2 - rw / 2, ground - count * bh - rh + 2 - roofDrop, rw, rh);
      ctx.restore();
    };
    const draw = (now: number) => {
      if (!start) start = now;
      const t = reduce ? 6 : (now - start) / 1000;
      ctx.setTransform(el.width / width, 0, 0, el.height / 700, 0, 0);
      ctx.clearRect(0, 0, width, 700);
      const reveal = to ? ease((t - 3.1) / 1.6) : 0;
      const c = CELEBRATION, top = c.floors * c.floorWidth * 250 / 420;
      if (!reduce) {
        vfx.step(Math.max(0, Math.min(0.1, t - lastT)));
        if (!landed && t >= c.roofLands) { landed = true; vfx.landing(0, top, c.floorWidth * 1.06, true); vfx.sparkle(0, top, c.floorWidth * 1.3, 6); }
      }
      lastT = t;
      paint(from, c.floors, roofFall(t), 1, reduce ? 0 : c.roofLands, t);
      if (to && reveal > 0) paint(to, 3, 0, reveal);
      // Painted sky life stays behind the tower silhouette and clear of the headings.
      for (let i = 0; i < 2; i++) {
        const cw = 82 + i * 24;
        const x = i === 0 ? -32 : width - 70;
        drawAtmosphere(ctx, paintedCloud, reduce ? 0 : t, i * 2, x, 190 + i * 34, cw, 0.32);
      }
      if (!reduce) {
        for (let i = 0; i < 2; i++) {
          const m = birdPath(i, t, width, 700, 0.27, 0.08);
          const sw = bird.naturalWidth / 6, s = 13 * m.scale;
          ctx.save(); ctx.globalAlpha = 0.68; ctx.translate(m.x, m.y); ctx.rotate(m.mirror ? -m.rot : m.rot);
          if (m.mirror) ctx.scale(-1, 1);
          ctx.drawImage(bird, (m.pose === 5 ? 2 : m.pose) * sw, 0, sw, bird.naturalHeight, -s / 2, -s * 1.28, s, s * 1.28);
          ctx.restore();
        }
        // A few turning painted petals linger at the edges, never an endless confetti curtain.
        for (let i = 0; i < 5; i++) {
          const y = 210 + ((t * (12 + i) + i * 67) % 330);
          const side = i % 2 ? 1 : -1;
          const x = width / 2 + side * (width * 0.36 + Math.sin(t * 0.8 + i * 2) * 13);
          const cell = ambient.naturalWidth / 7;
          ctx.save(); ctx.globalAlpha = 0.6;
          ctx.translate(x, y); ctx.rotate(Math.sin(t + i) * 0.7);
          ctx.drawImage(ambient, cell, 0, cell, ambient.naturalHeight, -4, -4, 8, 8);
          ctx.restore();
        }
      }
      // Painted paper thrown from both sides of the new roof: a full burst, then a second handful.
      if (!reduce) {
        for (let i = 0; i < c.confetti; i++) {
          const chip = confettiChip(i, t);
          if (!chip) continue;
          ctx.save(); ctx.globalAlpha = chip.alpha;
          ctx.translate(width / 2 + chip.x, c.ground - top - chip.y); ctx.rotate(chip.spin);
          ctx.drawImage(confetti, (i % 6) * confetti.naturalWidth / 6, 0, confetti.naturalWidth / 6, confetti.naturalHeight, -4.5, -6.5, 9, 13);
          ctx.restore();
        }
        vfx.draw(ctx, confetti, confetti, width / 2, 700, y => c.ground - y, "", "", width, glow, burst);
      }
      if (!reduce && !document.hidden) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    const resume = () => {
      cancelAnimationFrame(frame);
      if (document.hidden) pausedAt = performance.now();
      else {
        if (pausedAt && start) start += performance.now() - pausedAt;
        pausedAt = 0;
        frame = requestAnimationFrame(draw);
      }
    };
    document.addEventListener("visibilitychange", resume);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); document.removeEventListener("visibilitychange", resume); vfx.clear(); };
  }, [done, next]);

  useEffect(() => {
    void sfx("clear", 0.8);
    const timers = [window.setTimeout(() => void sfx("drop", 0.6, 0.9), CELEBRATION.roofLands * 1000), window.setTimeout(() => void sfx("perfect", 0.6, 1.2), 1700), window.setTimeout(() => void sfx("perfect", 0.6, 1.5), 2600)];
    return () => timers.forEach(window.clearTimeout);
  }, []);

  // The district's stars count up as the lamps come on, then settle with a small bounce.
  const total = districtStars(stars, district);
  const [shown, setShown] = useState(total);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const began = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const value = starCount((now - began) / 1000, total);
      setShown(value);
      if (value < total) frame = requestAnimationFrame(tick);
    };
    setShown(0); frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [total]);

  if (!done) return null;
  return (
    <main className="celebrate fixed inset-0 flex justify-center overflow-hidden bg-game-shell">
      <div className="game-viewport celebrate-stage relative h-full overflow-hidden">
        <canvas ref={canvas} className="absolute inset-0 h-full w-full" role="img" aria-label={`${done.name} tower completed${next ? `, revealing ${next.name}` : ", city complete"}`} />
        <header className={`celebrate-heading ${next ? "has-next" : ""}`}>
          <div className="celebrate-completed">
            <span className="celebrate-eyebrow">{next ? "DISTRICT COMPLETE" : "CITY COMPLETE"}</span>
            <h1>{done.name}</h1>
            <div className={`celebrate-rating ${shown === total ? "is-counted" : ""}`} aria-label={`${total} of ${LEVELS_PER_DISTRICT * 3} stars`}><Star className="h-5 w-5 fill-current" /><strong>{shown}</strong><span>/ {LEVELS_PER_DISTRICT * 3}</span></div>
          </div>
          {next && <div className="celebrate-destination"><span className="celebrate-eyebrow">NEXT DISTRICT UNLOCKED</span><h2>{next.name}</h2><p>{next.obstacle}</p></div>}
        </header>
        <div className="celebrate-actions">
          {next && onNext ? <Button variant="ghost" className="plaque celebrate-primary" onClick={onNext}>Build in {next.name}<ArrowRight /></Button> : <p className="celebrate-finale">All ten districts. One city in the clouds.</p>}
          <Button variant="ghost" className="plaque celebrate-map-button" onClick={onMap}><Map />City map</Button>
        </div>
      </div>
    </main>
  );
}