import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadSettings, saveSettings, volumeValue } from "./settings";

describe("startup player ID compatibility", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());
  const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

  it("uses native UUID generation when available", () => {
    const id = "01234567-89ab-4cde-8fab-0123456789ab";
    const randomUUID = vi.fn(() => id);
    vi.stubGlobal("crypto", { randomUUID });
    expect(loadSettings().playerId).toBe(id);
    expect(randomUUID).toHaveBeenCalledOnce();
  });

  it("creates and persists a v4 ID without randomUUID", () => {
    const getRandomValues = vi.fn((bytes: Uint8Array) => bytes.fill(255));
    vi.stubGlobal("crypto", { getRandomValues });
    const first = loadSettings();
    expect(first.playerId).toMatch(uuidV4);
    expect(first.playerId).toBe("ffffffff-ffff-4fff-bfff-ffffffffffff");
    expect(loadSettings().playerId).toBe(first.playerId);
    expect(getRandomValues).toHaveBeenCalledOnce();
  });

  it("can start without a crypto API", () => {
    vi.stubGlobal("crypto", undefined);
    expect(loadSettings().playerId).toMatch(uuidV4);
  });

  it("preserves an existing ID and settings without generating another ID", () => {
    vi.stubGlobal("crypto", undefined);
    const saved = { name: "Rami", sound: false, music: true, soundVolume: 0.3, musicVolume: 0.6, vibrate: false, playerId: "existing-player" };
    saveSettings(saved);
    expect(loadSettings()).toEqual(saved);
  });
});

describe("independent player volumes", () => {
  beforeEach(() => localStorage.clear());
  it("persists independent music and effects levels", () => {
    saveSettings({ ...loadSettings(), musicVolume: 0.25, soundVolume: 0.75 });
    expect(loadSettings().musicVolume).toBe(0.25);
    expect(loadSettings().soundVolume).toBe(0.75);
  });
  it("permits silence and clamps invalid ranges", () => {
    expect(volumeValue(0)).toBe(0);
    expect(volumeValue(-0.2)).toBe(0);
    expect(volumeValue(1.2)).toBe(1);
  });
});