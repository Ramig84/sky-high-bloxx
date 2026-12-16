import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useUtcDay } from "./useUtcDay";
import { epochDay } from "./tour";

afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

it("keeps one timer and removes all return listeners on unmount", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-16T12:00:00Z"));
  const removeWindow = vi.spyOn(window, "removeEventListener");
  const removeDocument = vi.spyOn(document, "removeEventListener");
  const { result, unmount } = renderHook(useUtcDay);
  const today = result.current;
  act(() => { window.dispatchEvent(new Event("focus")); window.dispatchEvent(new Event("pageshow")); });
  expect(result.current).toBe(today);
  expect(vi.getTimerCount()).toBe(1);
  unmount();
  expect(vi.getTimerCount()).toBe(0);
  expect(removeWindow).toHaveBeenCalledWith("focus", expect.any(Function));
  expect(removeWindow).toHaveBeenCalledWith("pageshow", expect.any(Function));
  expect(removeDocument).toHaveBeenCalledWith("visibilitychange", expect.any(Function));
});

it("catches up on visibility return without replaying every missed day", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-16T12:00:00Z"));
  const { result } = renderHook(useUtcDay);
  vi.setSystemTime(new Date("2026-12-20T12:00:00Z"));
  act(() => { document.dispatchEvent(new Event("visibilitychange")); });
  expect(result.current).toBe(epochDay(new Date("2026-12-20T12:00:00Z")));
  expect(vi.getTimerCount()).toBe(1);
});
