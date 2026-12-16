// The home screen's living picture: the crane keeps building a small Old Town tower between
// the logo and the Play sign, using the game's own floors, dust and Perfect burst.
import { useEffect, useRef } from "react";
import { phoneArtwork, tabletArtwork } from "./artwork";
import { getImage } from "./preload";
import { frameDelta } from "./frameClock";
import { subscribeActivity } from "./activity";
import { GameVfx, releaseRecoil } from "./gameVfx";
import { settleSquash, windowGlow, WINDOW_PANES, LIGHT_REST } from "./impact";
import { HOME_SCENE, homeLayout, type HomeLayout } from "./homeScene";
import dustSrc from "@/assets/landing-dust-side.webp";
import burstSrc from "@/assets/perfect-burst.webp";
import glowSrc from "@/assets/window-glow.webp";
import contactSrc from "@/assets/painted-ground-contact.webp";

const ready = (i: HTMLImageElement) => i.complete && i.naturalWidth > 0;
/** Distance from the top of `root` to the top of `el`, ignoring animated transforms. */
function topWithin(el: HTMLElement, root: HTMLElement) {
  let y = 0;
  for (let n: HTMLElement | null = el; n && n !== root; n = n.offsetParent as HTMLElement | null) y += n.offsetTop - n.scrollTop;
  return y;
}

export function HomeScene() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current, root = canvas?.parentElement;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !root || !ctx) return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const art = window.matchMedia("(min-width: 600px)").matches ? tabletArtwork : phoneArtwork;
    const floors = [art.b1, art.b2, art.b3].map(getImage), hook = getImage(art.hookSrc);
    const dust = getImage(dustSrc), burst = getImage(burstSrc), glow = getImage(glowSrc), contact = getImage(contactSrc);
    const vfx = new GameVfx(media.matches);
    let vw = 0, vh = 0, layout: HomeLayout = homeLayout(0, 0);
    let frame = 0, last = performance.now(), active = true;
    // World heights grow upward from the first floor; the camera follows the growing tower.
    let t = 0, phase = Math.PI / 2, landed = 0, cam = 0, held = true, heldFor = 1, reattachAt = 0, settleAge = 1;
    let drop: { y: number; vy: number } | null = null;
    const litAt: number[] = [];

    const measure = () => {
      vw = root.clientWidth; vh = root.clientHeight;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(vw * ratio); canvas.height = Math.round(vh * ratio);
      const logo = root.querySelector<HTMLElement>(".home-logo"), play = root.querySelector<HTMLElement>(".home-play");
      const logoBottom = logo ? topWithin(logo, root) + logo.offsetHeight : vh * 0.28;
      layout = homeLayout(logoBottom, play ? topWithin(play, root) : vh * 0.62);
      if (landed < layout.floors) { landed = layout.floors; }
      cam = (landed - layout.floors) * layout.bh;
      drop = null; held = true; vfx.clear();
    };
    const toY = (y: number) => layout.baseY - (y - cam);
    const floorImage = (j: number) => floors[((j % 3) + 3) % 3];

    const step = (dt: number) => {
      const c = HOME_SCENE;
      t += dt; settleAge += dt; vfx.step(dt);
      const before = Math.sin(phase);
      phase += dt * c.swingRate;
      if (held) heldFor += dt;
      // Let go as the floor swings through the middle, so every landing here is a Perfect.
      if (held && heldFor > c.holdBeforeDrop && before * Math.sin(phase) <= 0) {
        held = false; vfx.release();
        drop = { y: cam + layout.baseY - layout.hangY, vy: 0 };
      }
      if (drop) {
        drop.y += drop.vy * dt - c.gravity * dt * dt / 2; drop.vy -= c.gravity * dt;
        const rest = landed * layout.bh + layout.bh / 2;
        if (drop.y <= rest) {
          drop = null; litAt[landed] = t; landed++; settleAge = 0; reattachAt = t + c.reattach;
          vfx.landing(0, (landed - 1) * layout.bh, layout.bw, true);
          vfx.sparkle(0, (landed - 1) * layout.bh, layout.bw, 2);
        }
      } else if (!held && t >= reattachAt) { held = true; heldFor = 0; }
      const target = (landed - layout.floors) * layout.bh;
      cam += (target - cam) * (1 - Math.exp(-dt * 3.2));
    };

    const paint = () => {
      const { bh, bw, hangY, hookHeight, slingGap } = layout, cx = vw / 2;
      ctx.setTransform(canvas.width / Math.max(1, vw), 0, 0, canvas.height / Math.max(1, vh), 0, 0);
      ctx.clearRect(0, 0, vw, vh);
      // Crane cable from high above the screen, so it barely sways where it passes the logo.
      const pivotY = -vh * 0.6, rope = hangY - pivotY;
      const swing = media.matches ? 0 : Math.asin(Math.min(0.95, Math.min(bw * 0.95, vw * 0.3) / rope)) * Math.sin(phase);
      const recoil = held ? 0 : releaseRecoil(vfx.releaseAge, media.matches);
      vfx.drawDust(ctx, dust, glow, cx, toY);
      // The lowest drawn floor always sits behind the Play sign, so the tower never shows a cut edge.
      for (let j = Math.floor(cam / bh) - 1; j < landed; j++) {
        const img = floorImage(j), y = toY((j + 1) * bh);
        if (!img || !ready(img)) continue;
        const sq = j === landed - 1 ? settleSquash(settleAge) : 0;
        ctx.save(); ctx.translate(cx, y + bh); ctx.scale(1 + sq * 0.4, 1 - sq);
        ctx.drawImage(img, -bw / 2, -bh, bw, bh);
        if (ready(contact)) { ctx.globalCompositeOperation = "multiply"; ctx.globalAlpha = 0.16; ctx.drawImage(contact, -bw / 2, -2, bw, 4); }
        const lit = litAt[j], g = lit === undefined ? LIGHT_REST * 0.75 : windowGlow(t - lit);
        if (ready(glow)) for (const pane of WINDOW_PANES) {
          ctx.globalCompositeOperation = "screen"; ctx.globalAlpha = g * 0.8;
          ctx.drawImage(glow, -bw / 2 + pane.x0 * bw, -bh + pane.y0 * bh, (pane.x1 - pane.x0) * bw, (pane.y1 - pane.y0) * bh);
        }
        ctx.restore();
      }
      ctx.save(); ctx.translate(cx, pivotY); ctx.rotate(-swing);
      const hookTop = rope - bh / 2 - slingGap - hookHeight + recoil;
      ctx.strokeStyle = "rgba(55,40,30,0.95)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, hookTop + 3); ctx.stroke();
      if (ready(hook)) { const w = hookHeight * hook.naturalWidth / hook.naturalHeight; ctx.drawImage(hook, -w / 2, hookTop, w, hookHeight); }
      const next = floorImage(landed);
      if (held && next && ready(next)) {
        // The next floor arrives on the hook with a quick settle instead of popping in.
        const grow = media.matches ? 1 : Math.min(1, 0.6 + heldFor * 4);
        ctx.lineWidth = 1.4; ctx.beginPath();
        ctx.moveTo(0, hookTop + hookHeight - 3); ctx.lineTo(-bw * 0.38 * grow, rope - bh / 2 * grow);
        ctx.moveTo(0, hookTop + hookHeight - 3); ctx.lineTo(bw * 0.38 * grow, rope - bh / 2 * grow);
        ctx.stroke();
        ctx.globalAlpha = Math.min(1, heldFor * 8);
        ctx.drawImage(next, -bw / 2 * grow, rope - bh / 2 * grow, bw * grow, bh * grow);
      }
      ctx.restore();
      const falling = floorImage(landed);
      if (drop && falling && ready(falling)) ctx.drawImage(falling, cx - bw / 2, toY(drop.y) - bh / 2, bw, bh);
      vfx.draw(ctx, dust, dust, cx, vh, toY, "", "", vw, glow, burst);
    };

    const tick = (now: number) => {
      const dt = frameDelta(last, now, !active);
      last = now;
      if (dt > 0) { for (let left = dt; left > 0; left -= 1 / 60) step(Math.min(left, 1 / 60)); paint(); }
      if (active && !media.matches) frame = requestAnimationFrame(tick);
    };
    const restart = () => {
      cancelAnimationFrame(frame); last = performance.now();
      if (!active) return;
      paint();
      if (!media.matches) frame = requestAnimationFrame(tick);
    };
    const resize = new ResizeObserver(() => { measure(); restart(); });
    resize.observe(root);
    const images = [...floors, hook, dust, burst, glow, contact];
    const loaded = () => { if (active) paint(); };
    images.forEach(i => i.addEventListener("load", loaded));
    const unsubscribe = subscribeActivity(value => { active = value; restart(); });
    media.addEventListener("change", restart);
    return () => { unsubscribe(); cancelAnimationFrame(frame); resize.disconnect(); media.removeEventListener("change", restart); images.forEach(i => i.removeEventListener("load", loaded)); vfx.clear(); };
  }, []);
  return <canvas ref={ref} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden />;
}
