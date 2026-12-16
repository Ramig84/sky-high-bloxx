import { afterEach, expect, it, vi } from "vitest";

vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => false } }));
vi.mock("./diagnostics", () => ({ diagState: () => ({ silent: false }), subscribeDiag: vi.fn() }));

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("starts silent in chat, detects missed iframe blur, and restores audio on return", async () => {
  vi.useFakeTimers();
  let focus = false;
  vi.spyOn(document, "hasFocus").mockImplementation(() => focus);
  const setValueAtTime = vi.fn();
  const gain = { gain: { setTargetAtTime: vi.fn(), cancelScheduledValues: vi.fn(), setValueAtTime }, connect: vi.fn() };
  gain.connect.mockReturnValue(gain);
  const suspend = vi.fn(async () => {}), resume = vi.fn(async () => {});
  vi.stubGlobal("AudioContext", class {
    state = "running";
    currentTime = 0;
    destination = {};
    createGain = () => gain;
    suspend = suspend;
    resume = resume;
  });
  const { unlockAudio } = await import("./audio");
  unlockAudio();
  expect(suspend).toHaveBeenCalled();
  expect(setValueAtTime).toHaveBeenCalledWith(0, 0);

  focus = true;
  await vi.advanceTimersByTimeAsync(200);
  expect(resume).toHaveBeenCalledOnce();

  suspend.mockClear();
  focus = false; // No window blur event: the host chat stole focus.
  await vi.advanceTimersByTimeAsync(200);
  expect(suspend).toHaveBeenCalledOnce();

  focus = true;
  await vi.advanceTimersByTimeAsync(200);
  expect(resume).toHaveBeenCalledTimes(2);
});