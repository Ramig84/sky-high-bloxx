// Loads and decodes every image/sound a screen needs before it is shown, so screens appear complete at once.
import roofSrc from "@/assets/roof-cap.webp";
import ambientSrc from "@/assets/ambient.webp";
import confettiSrc from "@/assets/painted-confetti.webp";
import dustSrc from "@/assets/landing-dust-side.webp";
import burstSrc from "@/assets/perfect-burst.webp";
import windowGlowSrc from "@/assets/window-glow.webp";
import windSrc from "@/assets/wind-poses.webp";
import windDirectionSrc from "@/assets/wind-cue-soft.webp";
import plaqueSrc from "@/assets/ui-plaque.webp";
import plaqueWideSrc from "@/assets/ui-plaque-wide.webp";
import plaqueLongSrc from "@/assets/ui-plaque-long.webp";
import contactSrc from "@/assets/painted-ground-contact.webp";
import footingSrc from "@/assets/storybook-footing.webp";
import paperSrc from "@/assets/painted-paper.webp";
import { districtFloors, districtStreet, phoneArtwork, tabletArtwork } from "./artwork";
import { DISTRICTS, type DistrictId } from "./levels";
import { coin, craneSource, SHOP_IMAGES } from "./shopArtwork";
import { DISTRICT_MUSIC, preloadSounds, type Sound } from "./audio";
import { SKY_IMAGES, districtSkyArt } from "./skyArtwork";
import { spiritArtwork } from "./spiritArtwork";
import { atmosphereArtwork } from "./paintedAtmosphere";

const cache = new Map<string, HTMLImageElement>();
const ready = new Map<string, Promise<void>>();

/** Old screens must not retain every district's decoded paintings for the whole session. */
export function retainScreenImages(images: readonly string[]) {
  const keep = new Set(images);
  for (const src of cache.keys()) {
    if (keep.has(src)) continue;
    cache.delete(src);
    ready.delete(src);
  }
}

/** Shared decoded image; the canvas reuses the same element so it is drawable on frame one. */
export function getImage(src: string) {
  let i = cache.get(src);
  if (!i) { i = new Image(); i.decoding = "async"; i.src = src; cache.set(src, i); }
  return i;
}
function loadImage(src: string) {
  if (!src) return Promise.resolve();
  let p = ready.get(src);
  if (!p) {
    const i = getImage(src);
    p = (i.decode ? i.decode() : new Promise<void>((res, rej) => { i.onload = () => res(); i.onerror = rej; })).catch(error => {
      ready.delete(src);
      cache.delete(src);
      throw error;
    });
    ready.set(src, p);
  }
  return p;
}

const isTablet = () => typeof window !== "undefined" && window.matchMedia("(min-width: 600px)").matches;
const art = () => (isTablet() ? tabletArtwork : phoneArtwork);

export type ScreenAssets = { images: string[]; sounds: Sound[] };

const UI_SOUNDS: Sound[] = ["tap", "birds", "music", "coins", "coinDing"];
const PLAY_SOUNDS: Sound[] = ["drop", "perfect", "miss", "release", "collapse", "clear", "wind", "rain", "night", "waves", "train", "city", "coins", "coinDing"];

export function homeAssets(): ScreenAssets {
  const a = art();
  return { images: [atmosphereArtwork.cloud, craneSource("weekly"), coin, paperSrc, districtStreet("oldtown", isTablet()), a.cloudSrc, a.birdSrc, a.hookSrc, a.b1, a.b2, a.b3, dustSrc, burstSrc, windowGlowSrc, contactSrc, a.logoSrc, plaqueSrc, plaqueWideSrc, plaqueLongSrc], sounds: UI_SOUNDS };
}
export function mapAssets(): ScreenAssets {
  const a = art(), t = isTablet();
  return { images: [atmosphereArtwork.cloud, paperSrc, contactSrc, a.mapSrc, a.cloudSrc, a.birdSrc, a.logoSrc, plaqueSrc, ...DISTRICTS.flatMap(d => districtFloors(d.id, t))], sounds: UI_SOUNDS };
}
export function shopAssets(): ScreenAssets { return { images: [...SHOP_IMAGES, paperSrc, districtStreet("oldtown", isTablet())], sounds: ["tap", "music"] }; }
export function levelAssets(district: DistrictId, extras: string[] = []): ScreenAssets {
  const a = art(), t = isTablet();
  return {
    images: [coin, a.logoSrc, plaqueSrc, contactSrc, footingSrc, paperSrc, ...districtFloors(district, t), districtStreet(district, t), a.cloudsSrc, a.sunsetSrc, a.spaceSrc, a.hookSrc, a.craneSrc, a.cloudSrc,
      a.birdSrc, a.rainSrc, windSrc, windDirectionSrc, confettiSrc, dustSrc, burstSrc, windowGlowSrc, roofSrc, ambientSrc, ...Object.values(atmosphereArtwork), ...SKY_IMAGES, districtSkyArt[district].low, districtSkyArt[district].high, ...Object.values(spiritArtwork), ...extras],
    sounds: [...PLAY_SOUNDS, DISTRICT_MUSIC[district], "tap"],
  };
}

/** Space Climb: only what it draws — no campaign floors, district skies, aurora or visitors (~half the decoded memory). */
export function endlessAssets(extras: string[] = []): ScreenAssets {
  const a = art(), t = isTablet();
  return {
    images: [coin, a.logoSrc, plaqueSrc, contactSrc, paperSrc, districtStreet("oldtown", t), a.cloudsSrc, a.sunsetSrc, a.spaceSrc, a.hookSrc, a.craneSrc, a.cloudSrc,
      a.birdSrc, a.rainSrc, windSrc, windDirectionSrc, confettiSrc, dustSrc, burstSrc, windowGlowSrc, roofSrc, ambientSrc, ...Object.values(atmosphereArtwork), ...Object.values(spiritArtwork), ...extras],
    sounds: [...PLAY_SOUNDS, DISTRICT_MUSIC.oldtown, "tap"],
  };
}

/** Resolves when every asset is decoded; reports progress 0..1. */
export async function preload(list: ScreenAssets, onProgress?: (p: number) => void) {
  const jobs = [...[...new Set(list.images)].map(loadImage), ...preloadSounds([...new Set(list.sounds)])];
  let done = 0, percent = 0;
  onProgress?.(0);
  if (!jobs.length) { onProgress?.(1); return; }
  await Promise.all(jobs.map(j => j.then(() => {
    done++;
    const next = Math.floor(done / jobs.length * 100);
    if (next !== percent) { percent = next; onProgress?.(done / jobs.length); }
  })));
}
export { roofSrc, confettiSrc };
export function celebrateAssets(from: DistrictId, to: DistrictId | null): ScreenAssets {
  const a = art(), t = isTablet();
  return { images: [...Object.values(atmosphereArtwork), paperSrc, contactSrc, footingSrc, ambientSrc, districtStreet(from, t), a.cloudSrc, a.birdSrc, plaqueSrc, roofSrc, confettiSrc, dustSrc, burstSrc, windowGlowSrc, ...districtFloors(from, t), ...(to ? [districtStreet(to, t), ...districtFloors(to, t)] : [])], sounds: [...UI_SOUNDS, "clear", "perfect", "drop"] };
}
