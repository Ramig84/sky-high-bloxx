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

describe("saved settings recovery", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it.each(["null", "[]", '"damaged"', "42", "false", "{broken"])("recovers from non-object or damaged content: %s", raw => {
    localStorage.setItem("bloxx-settings", raw);
    const first = loadSettings();
    expect(first).toMatchObject({ name: "Builder", sound: true, music: true, soundVolume: 1, musicVolume: 1, vibrate: true });
    expect(first.playerId).toMatch(/^[0-9a-f-]{36}$/);
    expect(loadSettings()).toEqual(first);
  });

  it("keeps valid fields and ID while rejecting incorrect field types", () => {
    const randomUUID = vi.fn();
    vi.stubGlobal("crypto", { randomUUID });
    localStorage.setItem("bloxx-settings", JSON.stringify({ name: "Rami", playerId: "existing-player", sound: "false", music: 0, vibrate: [], soundVolume: "0.3", musicVolume: 0.6 }));
    localStorage.setItem("bloxx-muted", "1");
    expect(loadSettings()).toEqual({ name: "Rami", playerId: "existing-player", sound: false, music: true, vibrate: true, soundVolume: 1, musicVolume: 0.6 });
    expect(randomUUID).not.toHaveBeenCalled();
  });

  it.each(["", "   ", 42, null])("replaces an unusable player ID: %s", playerId => {
    localStorage.setItem("bloxx-settings", JSON.stringify({ playerId, name: "Rami", music: false }));
    const first = loadSettings();
    expect(first.playerId).toMatch(/^[0-9a-f-]{36}$/);
    expect(first.name).toBe("Rami");
    expect(first.music).toBe(false);
    expect(loadSettings().playerId).toBe(first.playerId);
  });

  it("rejects invalid names while retaining explicit false toggles and zero volumes", () => {
    localStorage.setItem("bloxx-settings", JSON.stringify({ name: {}, playerId: "existing-player", sound: false, music: false, vibrate: false, soundVolume: 0, musicVolume: 0 }));
    expect(loadSettings()).toEqual({ name: "Builder", playerId: "existing-player", sound: false, music: false, vibrate: false, soundVolume: 0, musicVolume: 0 });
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