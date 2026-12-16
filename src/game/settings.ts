// Player settings kept on the device.
export type Settings = { name: string; sound: boolean; music: boolean; soundVolume: number; musicVolume: number; vibrate: boolean; playerId: string };
export const SETTINGS_EVENT = "bloxx-settings-change";
export const volumeValue = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 1;
const KEY = "bloxx-settings";

/** Device-local identifier only, never an authentication token or security credential. */
export function safeUUID(): string {
  const source = typeof crypto !== "undefined" ? crypto : undefined;
  if (typeof source?.randomUUID === "function") return source.randomUUID();
  const bytes = new Uint8Array(16);
  if (typeof source?.getRandomValues === "function") source.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function loadSettings(): Settings {
  let v: Record<string, unknown> = {};
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) || "{}");
    if (saved && typeof saved === "object" && !Array.isArray(saved)) v = saved as Record<string, unknown>;
  } catch { /* recover with defaults */ }
  const name = v["name"], playerId = v["playerId"];
  const validId = typeof playerId === "string" && playerId.trim().length > 0;
  const s: Settings = {
    name: typeof name === "string" && name.trim() ? name.slice(0, 16) : "Builder",
    sound: typeof v["sound"] === "boolean" ? v["sound"] : localStorage.getItem("bloxx-muted") !== "1",
    music: typeof v["music"] === "boolean" ? v["music"] : true,
    soundVolume: volumeValue(v["soundVolume"]),
    musicVolume: volumeValue(v["musicVolume"]),
    vibrate: typeof v["vibrate"] === "boolean" ? v["vibrate"] : true,
    playerId: validId ? playerId : safeUUID(),
  };
  if (!validId) saveSettings(s);
  return s;
}

export function saveSettings(s: Settings) {
  localStorage.setItem(KEY, JSON.stringify(s));
  localStorage.setItem("bloxx-muted", s.sound ? "0" : "1");
  if (typeof window !== "undefined") window.dispatchEvent(new Event(SETTINGS_EVENT));
}

export const vibrate = (ms: number) => { if (loadSettings().vibrate) navigator.vibrate?.(ms); };

export function resetProgress() {
  for (const k of ["bloxx-stars", "bloxx-best", "bloxx-endless-best", "bloxx-space-best"]) localStorage.removeItem(k);
}
export const vibratePattern = (ms: number[]) => { if (loadSettings().vibrate) navigator.vibrate?.(ms); };
