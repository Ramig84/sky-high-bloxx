import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TowerGame } from "./TowerGame";
import { SPACE_ZONE_SKY } from "./spaceArtwork";

const images = vi.hoisted(() => ({ load: vi.fn((src: string) => {
  const image = new Image();
  Object.defineProperties(image, { complete: { value: true }, naturalWidth: { value: 32 }, naturalHeight: { value: 64 } });
  image.src = src;
  return image;
}) }));
vi.mock("./preload", () => ({ getImage: images.load, preload: vi.fn(async () => {}) }));
vi.mock("./derivedArtwork", () => ({ starPainting: () => document.createElement("canvas") }));
vi.mock("./account", () => ({ startRun: vi.fn(async () => null), finishRun: vi.fn(async () => 0) }));
vi.mock("./audio", () => ({
  DISTRICT_MUSIC: { oldtown: "music" }, ambienceFor: () => [],
  setAmbience: vi.fn(), setMusic: vi.fn(), sfx: vi.fn(async () => {}), unlockAudio: vi.fn(), duck: vi.fn(),
}));
vi.mock("./ads", () => ({ nativeAds: () => false, showNativeAd: vi.fn(async () => false) }));

let callbacks: Map<number, FrameRequestCallback>, id: number, clock: number;
let bounds: { width: number; height: number };
let observers: (() => void)[];
let draw: ReturnType<typeof vi.fn>;
let translate: ReturnType<typeof vi.fn>;
let fillText: ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.clearAllMocks();
  callbacks = new Map(); id = 0; clock = 0; observers = [];
  bounds = { width: 320, height: 568 };
  localStorage.clear();
  localStorage.setItem("bloxx-settings", JSON.stringify({ playerId: "test-phone", sound: false, vibrate: false }));
  vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  vi.spyOn(performance, "now").mockImplementation(() => clock);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => ({
    ...bounds, x: 0, y: 0, top: 0, left: 0, bottom: bounds.height, right: bounds.width, toJSON: () => ({}),
  }));
  draw = vi.fn(); translate = vi.fn(); fillText = vi.fn();
  const context = new Proxy({ globalAlpha: 1, drawImage: draw, translate, fillText }, {
    get(target, key) {
      if (key in target) return Reflect.get(target, key);
      if (key === "createLinearGradient" || key === "createRadialGradient") return () => ({ addColorStop: () => {} });
      // Only instrument calls asserted below; per-property mock creation retains thousands of frames.
      return () => {};
    },
    set(target, key, value) { Reflect.set(target, key, value); return true; },
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as unknown as CanvasRenderingContext2D);
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => { callbacks.set(++id, cb); return id; });
  vi.stubGlobal("cancelAnimationFrame", (key: number) => callbacks.delete(key));
  vi.stubGlobal("ResizeObserver", class {
    constructor(callback: () => void) { observers.push(callback); }
    observe() {}
    disconnect() {}
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
function frame(ms: number) {
  draw.mockClear(); translate.mockClear(); fillText.mockClear();
  clock += ms;
  const scheduled = [...callbacks.values()];
  callbacks.clear();
  act(() => scheduled.forEach(callback => callback(clock)));
}
const state = () => (window as unknown as { __bloxx: () => { t: number; phase: number; held: boolean } }).__bloxx();
const game = () => render(<TowerGame level={0} onMap={vi.fn()} onComplete={vi.fn()} />);

describe("game renderer lifecycle", () => {
  it("paints the complete scene before waiting for the first animation frame", () => {
    game();
    expect(draw).toHaveBeenCalled();
    expect(state().t).toBe(0);
    expect(callbacks.size).toBe(1);
  });
  it("does not request Space Climb skies during campaign play", () => {
    game();
    for (const source of SPACE_ZONE_SKY) expect(images.load).not.toHaveBeenCalledWith(source);
  });
  it("redraws a resized paused scene once without moving gameplay", () => {
    const view = game();
    frame(16);
    fireEvent.click(view.getByRole("button", { name: "Pause game" }));
    const before = { t: state().t, phase: state().phase };
    draw.mockClear();
    frame(100);
    expect(draw).not.toHaveBeenCalled();
    bounds = { width: 360, height: 640 };
    act(() => observers.forEach(callback => callback()));
    frame(100);
    expect(draw).toHaveBeenCalled();
    expect({ t: state().t, phase: state().phase }).toEqual(before);
    draw.mockClear();
    frame(100);
    expect(draw).not.toHaveBeenCalled();
    fireEvent.click(view.getByRole("button", { name: "Resume" }));
    frame(8000);
    expect(state().t).toBe(before.t);
    frame(16);
    expect(state().t).toBeCloseTo(before.t + 0.016);
  });
  it("preserves manual pause after the app regains focus", () => {
    const view = game();
    frame(16);
    act(() => window.dispatchEvent(new Event("blur")));
    frame(5000);
    const time = state().t;
    act(() => window.dispatchEvent(new Event("focus")));
    frame(16);
    expect(state().t).toBe(time);
    expect(view.getByRole("dialog", { name: "Game paused" })).toBeTruthy();
  });
  it("does not reset an unchanged canvas and stops its frame loop on unmount", () => {
    const view = game();
    frame(16);
    const canvas = view.container.querySelector(".game-surface canvas") as HTMLCanvasElement;
    const width = vi.spyOn(canvas, "width", "set");
    const height = vi.spyOn(canvas, "height", "set");
    act(() => observers.forEach(callback => callback()));
    expect(width).not.toHaveBeenCalled();
    expect(height).not.toHaveBeenCalled();
    view.unmount();
    expect(callbacks.size).toBe(0);
    expect((window as unknown as { __bloxx?: unknown }).__bloxx).toBeUndefined();
  });
});

describe("pause menu restart", () => {
  it("restarts an untouched level straight from the pause menu", () => {
    const view = game();
    frame(16);
    fireEvent.click(view.getByRole("button", { name: "Pause game" }));
    fireEvent.click(view.getByRole("button", { name: "Restart" }));
    expect(view.queryByRole("dialog")).toBeNull();
    frame(16);
    const before = state().t;
    frame(16);
    expect(state().t).toBeGreaterThan(before);
  });
  it("asks before discarding a tower that already has floors, and keeps it on Keep playing", () => {
    Element.prototype.animate = vi.fn(() => ({ onfinish: null, cancel: vi.fn() })) as unknown as Element["animate"];
    const view = game();
    frame(16);
    const s = state() as unknown as { floors: unknown[] };
    fireEvent(view.container.querySelector(".game-surface") as HTMLElement, new MouseEvent("pointerdown", { bubbles: true, button: 0 }));
    for (let i = 0; i < 240 && s.floors.length === 0; i++) frame(16);
    expect(s.floors.length).toBe(1);
    fireEvent.click(view.getByRole("button", { name: "Pause game" }));
    fireEvent.click(view.getByRole("button", { name: "Restart" }));
    expect(view.getByRole("dialog", { name: "Restart level?" })).toBeTruthy();
    fireEvent.click(view.getByRole("button", { name: "Keep playing" }));
    expect(view.getByRole("dialog", { name: "Game paused" })).toBeTruthy();
    expect((state() as unknown as { floors: unknown[] }).floors.length).toBe(1);
    fireEvent.click(view.getByRole("button", { name: "Restart" }));
    fireEvent.click(view.getByRole("button", { name: "Restart level" }));
    expect(view.queryByRole("dialog")).toBeNull();
    expect((state() as unknown as { floors: unknown[] }).floors.length).toBe(0);
  });
});

describe("rain-slick landing", () => {
  // Rail Yard level 1: off-centre landings slip 3 px outward.
  const SLIP = 3, FLOOR_Y = 509;
  const floors = () => (state() as unknown as { floors: { x: number }[]; drop: unknown; lives: number }).floors;
  const drawnFloorX = () => translate.mock.calls.filter(call => call[1] === FLOOR_Y).map(call => call[0] as number).at(-1);
  it("slides the drawn floor from touch-down to its judged position without moving the judged position", () => {
    let verified = false;
    // jsdom has no Web Animations; coin sprites are not under test here.
    Element.prototype.animate = vi.fn(() => ({ onfinish: null, cancel: vi.fn() })) as unknown as Element["animate"];
    for (let wait = 2; wait < 80 && !verified; wait += 3) {
      localStorage.setItem("bloxx-coach", JSON.stringify(["drop", "balance", "wind", "slide", "slip"]));
      const view = render(<TowerGame level={60} onMap={vi.fn()} onComplete={vi.fn()} />);
      for (let i = 0; i < wait; i++) frame(16);
      fireEvent(view.container.querySelector(".game-viewport") as HTMLElement, new MouseEvent("pointerdown", { bubbles: true, button: 0 }));
      for (let i = 0; i < 120 && floors().length === 0 && (state() as unknown as { lives: number }).lives === 3; i++) frame(8);
      const landed = floors()[0]?.x;
      if (landed !== undefined && Math.abs(landed) > 8) {
        // Drawn positions for the landing frame and the following 40 frames.
        const drawn = [drawnFloorX() ?? NaN];
        for (let i = 0; i < 40; i++) {
          translate.mockClear(); frame(8);
          drawn.push(drawnFloorX() ?? NaN);
          expect(floors()[0]?.x).toBe(landed); // judged contact never moves
        }
        // Once at rest the drawing sits on the judged position; that fixes the screen centre.
        const centre = (drawn.at(-1) ?? NaN) - landed;
        const offsets = drawn.map(x => x - centre - landed);
        // Touch-down is drawn one slip short of the judged position, on the inner side.
        expect(Math.abs(offsets[0] ?? 0)).toBeGreaterThan(SLIP * 0.8);
        expect(Math.abs(offsets[0] ?? 0)).toBeLessThanOrEqual(SLIP);
        expect(Math.sign(offsets[0] ?? 0)).toBe(-Math.sign(landed));
        for (let i = 1; i < offsets.length; i++) {
          const step = Math.abs((offsets[i] ?? 0) - (offsets[i - 1] ?? 0));
          expect(step).toBeLessThan(0.3); // never a visible jump
          expect(Math.abs(offsets[i] ?? 0)).toBeLessThanOrEqual(Math.abs(offsets[i - 1] ?? 0) + 1e-9); // only outward
        }
        expect(offsets.at(-1)).toBe(0);
        verified = true;
      }
      cleanup();
    }
    expect(verified).toBe(true);
  }, 20_000); // replays up to 26 landings; a busy machine can exceed the default limit
});

describe("first-time coaching in play", () => {
  const tap = (view: ReturnType<typeof render>) => fireEvent(view.container.querySelector(".game-viewport") as HTMLElement, new MouseEvent("pointerdown", { bubbles: true, button: 0 }));
  const tip = (view: ReturnType<typeof render>) => view.container.querySelector(".coach-cue");
  const seen = () => JSON.parse(localStorage.getItem("bloxx-coach") || "[]") as string[];
  beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
  afterEach(() => vi.useRealTimers());

  it("shows a new player the drop tip until the first release, then remembers it", () => {
    const view = game();
    expect(tip(view)?.textContent).toContain("Tap anywhere");
    act(() => { vi.advanceTimersByTime(20_000); });
    expect(tip(view)?.textContent).toContain("Tap anywhere"); // waits for the player, never times out
    expect(seen()).toEqual([]);
    tap(view);
    expect(state().held).toBe(false); // the tip never swallowed the tap
    act(() => { vi.advanceTimersByTime(400); });
    expect(tip(view)).toBeNull();
    expect(seen()).toEqual(["drop"]);
  });
  it("shows nothing to a player who has seen every tip", () => {
    localStorage.setItem("bloxx-coach", JSON.stringify(["drop", "balance", "wind", "slide", "slip"]));
    const view = render(<TowerGame level={60} onMap={vi.fn()} onComplete={vi.fn()} />);
    expect(tip(view)).toBeNull();
  });
  it("introduces wind on the first windy level and keeps the tip readable through taps", () => {
    localStorage.setItem("bloxx-coach", JSON.stringify(["drop"]));
    const view = render(<TowerGame level={20} onMap={vi.fn()} onComplete={vi.fn()} />);
    expect(tip(view)?.textContent).toContain("Wind ahead");
    tap(view);
    act(() => { vi.advanceTimersByTime(4_000); });
    expect(tip(view)?.textContent).toContain("Wind ahead");
    expect(seen()).toEqual(["drop"]);
    act(() => { vi.advanceTimersByTime(1_100); }); // five seconds reached: the note starts leaving
    act(() => { vi.advanceTimersByTime(300); });
    expect(tip(view)).toBeNull();
    expect(seen()).toEqual(["drop", "wind"]);
  });
  it("holds a tip while the game is paused and never changes the simulation", () => {
    localStorage.setItem("bloxx-coach", JSON.stringify(["drop"]));
    const view = render(<TowerGame level={20} onMap={vi.fn()} onComplete={vi.fn()} />);
    const before = { ...state() };
    fireEvent.click(screen.getByRole("button", { name: "Pause game" }));
    expect(tip(view)).toBeNull();
    act(() => { vi.advanceTimersByTime(30_000); });
    expect(seen()).toEqual(["drop"]); // not counted as read while hidden
    expect(state().t).toBe(before.t);
    fireEvent.click(screen.getByRole("button", { name: "Resume" }));
    expect(tip(view)?.textContent).toContain("Wind ahead");
  });
  it("opens the guide from the pause menu and returns to the same paused game", () => {
    game();
    fireEvent.click(screen.getByRole("button", { name: "Pause game" }));
    fireEvent.click(screen.getByRole("button", { name: "How to play" }));
    expect(screen.getByRole("dialog", { name: "How to play" })).toBeTruthy();
    const t = state().t;
    for (let i = 0; i < 5; i++) frame(16);
    expect(state().t).toBe(t);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog", { name: "How to play" })).toBeNull();
    expect(screen.getByRole("dialog", { name: "Game paused" })).toBeTruthy();
  });
});



describe("contact VFX integration", () => {
  it("shows actual Perfect points, holds effects during pause and clears them on restart", () => {
    Element.prototype.animate = vi.fn(() => ({ onfinish: null, cancel: vi.fn() })) as unknown as Element["animate"];
    localStorage.setItem("bloxx-coach", JSON.stringify(["drop", "balance", "wind", "slide", "slip"]));
    const view = game();
    const s = state() as unknown as { phase: number; floors: unknown[]; score: number; combo: number; lives: number };
    s.phase = Math.PI - 0.17; // deterministic centred landing, the actual tap and fall remain unchanged
    fireEvent(view.container.querySelector(".game-viewport") as HTMLElement, new MouseEvent("pointerdown", { bubbles: true, button: 0 }));
    for (let i = 0; i < 150 && s.floors.length === 0; i++) frame(8);
    expect(s.combo).toBe(1); expect(s.score).toBe(25); expect(s.lives).toBe(3);
    frame(80);
    expect(fillText.mock.calls.map(call => call[0])).toContain("Perfect ×1");
    expect(fillText.mock.calls.map(call => call[0])).toContain("+25");
    fireEvent.click(view.getByRole("button", { name: "Pause game" }));
    frame(1000); expect(fillText).not.toHaveBeenCalled();
    fireEvent.click(view.getByRole("button", { name: "Resume" }));
    frame(16); frame(16);
    expect(fillText.mock.calls.map(call => call[0])).toContain("Perfect ×1");
    fireEvent.click(view.getByRole("button", { name: "Pause game" }));
    fireEvent.click(view.getByRole("button", { name: "Restart" }));
    fireEvent.click(view.getByRole("button", { name: "Restart level" }));
    frame(16); frame(16);
    expect(fillText.mock.calls.map(call => call[0])).not.toContain("Perfect ×1");
    expect(s.score).toBe(25); // old run object was replaced, never mutated by presentation
    expect((state() as unknown as { score: number }).score).toBe(0);
  });
});
