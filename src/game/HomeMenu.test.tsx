import { act, cleanup, fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { HomeMenu } from "./HomeMenu";
import { claimGift, claimMission, isAccountReady, isSignedIn, missionStatus, signIn } from "./account";

vi.mock("./account", () => ({ ACCOUNT_EVENT: "bloxx-account", isAccountReady: vi.fn(), isSignedIn: vi.fn(), signIn: vi.fn(), signOut: vi.fn(), claimGift: vi.fn(), missionStatus: vi.fn(), claimMission: vi.fn() }));
vi.mock("./account.functions", () => ({ deleteMyAccount: vi.fn() }));
vi.mock("./SkyBirds", () => ({ SkyBirds: () => null }));
vi.mock("./PaintedClouds", () => ({ PaintedClouds: () => null }));
vi.mock("./CoinCollector", () => ({ CoinCollector: () => null }));
vi.mock("./AdPlaceholder", () => ({ AdPlacementTests: () => null }));
vi.mock("./audio", () => ({ sfx: vi.fn(), setMusic: vi.fn(), currentMusic: vi.fn() }));
vi.mock("@/components/ui/slider", () => ({ Slider: () => null }));

beforeEach(() => { localStorage.clear(); vi.resetAllMocks(); vi.mocked(isAccountReady).mockReturnValue(true); vi.mocked(isSignedIn).mockReturnValue(false); localStorage.setItem("bloxx-coins", "42"); });
afterEach(cleanup);
const openHome = () => render(<HomeMenu onCampaign={vi.fn()} onEndless={vi.fn()} onDaily={vi.fn()} onShop={vi.fn()} onReset={vi.fn()} />);

it("shows Home sign-in failure and lets the player retry", async () => {
  vi.mocked(signIn).mockRejectedValueOnce(new Error("Offline")).mockResolvedValueOnce(undefined);
  openHome();
  fireEvent.click(screen.getByRole("button", { name: "Sign in with Google to save coins" }));
  await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
  fireEvent.click(screen.getByRole("button", { name: "Sign in with Google to save coins" }));
  await waitFor(() => expect(signIn).toHaveBeenCalledTimes(2));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("does not start multiple sign-ins while a request is pending", async () => {
  let finish: () => void = () => {};
  vi.mocked(signIn).mockImplementation(() => new Promise<void>(resolve => { finish = resolve; }));
  openHome();
  const button = screen.getByRole("button", { name: "Sign in with Google to save coins" });
  fireEvent.click(button); fireEvent.click(button);
  expect(button).toBeDisabled();
  expect(signIn).toHaveBeenCalledOnce();
  await act(async () => { finish(); });
  expect(button).toBeEnabled();
});

it("keeps a failed daily gift claim retryable without marking it claimed or paying coins", async () => {
  vi.mocked(isSignedIn).mockReturnValue(true);
  vi.mocked(claimGift).mockRejectedValueOnce(new Error("Offline")).mockResolvedValueOnce({ day: 1, reward: 0, crane: false, claimed: true });
  openHome();
  fireEvent.click(screen.getByRole("button", { name: "Daily reward, day 1 of 7" }));
  const dialog = within(screen.getByRole("dialog", { name: "Daily rewards" }));
  fireEvent.click(dialog.getByRole("button", { name: "Claim day 1" }));
  await waitFor(() => expect(dialog.getByRole("alert")).toBeInTheDocument());
  expect(localStorage.getItem("bloxx-gift")).toBeNull();
  expect(localStorage.getItem("bloxx-coins")).toBe("42");
  fireEvent.click(dialog.getByRole("button", { name: "Claim day 1" }));
  await waitFor(() => expect(claimGift).toHaveBeenCalledTimes(2));
});

it("does not substitute guest missions when account missions fail to load", async () => {
  vi.mocked(isSignedIn).mockReturnValue(true);
  vi.mocked(missionStatus).mockRejectedValueOnce(new Error("Offline")).mockResolvedValueOnce([{ kind: "floors", goal: 10, reward: 100, progress: 10, claimed: false }]);
  openHome();
  fireEvent.click(screen.getByRole("button", { name: "Missions" }));
  await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
  expect(screen.queryByRole("button", { name: "Claim" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Retry missions" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Claim" })).toBeInTheDocument());
  expect(missionStatus).toHaveBeenCalledTimes(2);
});

it("keeps failed mission claims retryable without paying coins", async () => {
  vi.mocked(isSignedIn).mockReturnValue(true);
  vi.mocked(missionStatus).mockResolvedValue([{ kind: "floors", goal: 10, reward: 100, progress: 10, claimed: false }]);
  vi.mocked(claimMission).mockRejectedValueOnce(new Error("Offline")).mockResolvedValueOnce({ kind: "floors", goal: 10, reward: 100, progress: 10, claimed: true });
  openHome();
  fireEvent.click(screen.getByRole("button", { name: "Missions" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Claim" })).toBeInTheDocument());
  fireEvent.click(screen.getByRole("button", { name: "Claim" }));
  await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
  expect(localStorage.getItem("bloxx-coins")).toBe("42");
  expect(screen.getByRole("button", { name: "Claim" })).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "Claim" }));
  await waitFor(() => expect(claimMission).toHaveBeenCalledTimes(2));
});
it("refreshes the open reward map and tour at midnight UTC without granting coins", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-10-15T23:59:59Z"));
  localStorage.setItem("bloxx-gift", JSON.stringify({ day: "2026-10-15", count: 1 }));
  try {
    openHome();
    expect(screen.getByText(/Today: Riverside/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Daily reward, day 1 of 7" }));
    expect(screen.getByRole("button", { name: "Come back tomorrow" })).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(1000); });
    expect(screen.getByRole("button", { name: "Claim day 2" })).toBeInTheDocument();
    expect(screen.getByText(/Today: Rail Yard/)).toBeInTheDocument();
    expect(localStorage.getItem("bloxx-coins")).toBe("42");
  } finally { cleanup(); vi.useRealTimers(); }
});

it("catches up daily rewards after sleeping across several UTC days", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-10-15T12:00:00Z"));
  localStorage.setItem("bloxx-gift", JSON.stringify({ day: "2026-10-15", count: 6 }));
  try {
    openHome();
    vi.setSystemTime(new Date("2026-10-18T12:00:00Z"));
    act(() => { window.dispatchEvent(new Event("pageshow")); });
    fireEvent.click(screen.getByRole("button", { name: "Daily reward, day 1 of 7" }));
    expect(screen.getByRole("button", { name: "Claim day 1" })).toBeInTheDocument();
    expect(localStorage.getItem("bloxx-coins")).toBe("42");
  } finally { cleanup(); vi.useRealTimers(); }
});

it("reloads open account missions once for the new UTC day", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-10-15T23:59:59Z"));
  vi.mocked(isSignedIn).mockReturnValue(true);
  vi.mocked(missionStatus)
    .mockResolvedValueOnce([{ kind: "floors", goal: 40, reward: 150, progress: 40, claimed: true }])
    .mockResolvedValueOnce([{ kind: "floors", goal: 70, reward: 250, progress: 0, claimed: false }]);
  try {
    openHome();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Missions" })); });
    expect(screen.getByText("Build 40 floors")).toBeInTheDocument();
    await act(async () => { vi.advanceTimersByTime(1000); });
    expect(screen.getByText("Build 70 floors")).toBeInTheDocument();
    expect(screen.getByLabelText("0 of 70")).toBeInTheDocument();
    act(() => { window.dispatchEvent(new Event("focus")); });
    expect(missionStatus).toHaveBeenCalledTimes(2);
    expect(localStorage.getItem("bloxx-coins")).toBe("42");
  } finally { cleanup(); vi.useRealTimers(); }
});

it("does not offer progress reset for signed-in players", () => {
  vi.mocked(isSignedIn).mockReturnValue(true);
  localStorage.setItem("bloxx-stars", "[3,2]");
  openHome();
  fireEvent.click(screen.getByRole("button", { name: "Settings" }));
  expect(screen.queryByRole("button", { name: "Reset progress" })).not.toBeInTheDocument();
  expect(screen.getByText("Your saved account progress is protected. Reset progress is available only when playing as a guest.")).toBeInTheDocument();
  expect(localStorage.getItem("bloxx-stars")).toBe("[3,2]");
});

it("waits for account restoration before offering a guest reset", () => {
  vi.mocked(isAccountReady).mockReturnValue(false);
  openHome();
  fireEvent.click(screen.getByRole("button", { name: "Settings" }));
  expect(screen.queryByRole("button", { name: "Reset progress" })).not.toBeInTheDocument();
  vi.mocked(isAccountReady).mockReturnValue(true);
  act(() => { window.dispatchEvent(new Event("bloxx-account")); });
  expect(screen.getByRole("button", { name: "Reset progress" })).toBeInTheDocument();
});

it("keeps guest reset confirmed and preserves coins, owned items and settings", () => {
  localStorage.setItem("bloxx-stars", "[3,2]");
  localStorage.setItem("bloxx-best", "123");
  localStorage.setItem("bloxx-endless-best", "456");
  localStorage.setItem("bloxx-space-best", "789");
  localStorage.setItem("bloxx-loadout", '{"crane":"red","ownedCranes":["red"]}');
  openHome();
  fireEvent.click(screen.getByRole("button", { name: "Settings" }));
  const settings = localStorage.getItem("bloxx-settings");
  fireEvent.click(screen.getByRole("button", { name: "Reset progress" }));
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(localStorage.getItem("bloxx-stars")).toBe("[3,2]");
  fireEvent.click(screen.getByRole("button", { name: "Reset progress" }));
  fireEvent.click(screen.getByRole("button", { name: "Erase" }));
  for (const key of ["bloxx-stars", "bloxx-best", "bloxx-endless-best", "bloxx-space-best"]) expect(localStorage.getItem(key)).toBeNull();
  expect(localStorage.getItem("bloxx-coins")).toBe("42");
  expect(localStorage.getItem("bloxx-loadout")).toBe('{"crane":"red","ownedCranes":["red"]}');
  expect(localStorage.getItem("bloxx-settings")).toBe(settings);
});

it("blocks an already-open guest reset confirmation if account restoration completes", () => {
  localStorage.setItem("bloxx-stars", "[3,2]");
  openHome();
  fireEvent.click(screen.getByRole("button", { name: "Settings" }));
  fireEvent.click(screen.getByRole("button", { name: "Reset progress" }));
  const erase = screen.getByRole("button", { name: "Erase" });
  vi.mocked(isSignedIn).mockReturnValue(true);
  fireEvent.click(erase);
  expect(localStorage.getItem("bloxx-stars")).toBe("[3,2]");
  act(() => { window.dispatchEvent(new Event("bloxx-account")); });
  expect(screen.queryByRole("button", { name: "Erase" })).not.toBeInTheDocument();
});
