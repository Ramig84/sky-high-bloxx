import { cleanup, fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Shop } from "./Shop";
import { addCoins, coins, loadLoadout, saveLoadout } from "./wallet";
import { ACCOUNT_EVENT, buyOrEquip, isSignedIn, signIn } from "./account";

vi.mock("./account", () => ({ ACCOUNT_EVENT: "bloxx-account", buyOrEquip: vi.fn(), isSignedIn: vi.fn(), signIn: vi.fn() }));
vi.mock("./CranePreview", () => ({ CranePreview: () => null }));

beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); vi.mocked(isSignedIn).mockReturnValue(false); });
afterEach(cleanup);

function inspect(name: string, state: string) {
  fireEvent.click(screen.getByRole("button", { name: `${name}, ${state}` }));
  return within(screen.getByRole("dialog", { name }));
}

describe("Market ownership and equip", () => {
  it("shows a sign-in failure and permits retry without changing the wallet", async () => {
    addCoins(42);
    vi.mocked(signIn).mockRejectedValueOnce(new Error("Offline")).mockResolvedValueOnce(undefined);
    render(<Shop onBack={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Sign in with Google" }));
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Sign in with Google" }));
    await waitFor(() => expect(signIn).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(coins()).toBe(42);
  });

  it("refreshes balance and owned selection while keeping the item preview open", () => {
    render(<Shop onBack={() => {}} />);
    const dialog = inspect("Firehouse Red", "2500 coins");
    addCoins(42);
    saveLoadout({ ...loadLoadout(), ownedCranes: ["classic", "red"], crane: "red" });
    fireEvent(window, new Event(ACCOUNT_EVENT));
    expect(screen.getByText("42")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Firehouse Red, selected" })).toBeInTheDocument();
    expect(dialog.getByRole("button", { name: "Equipped" })).toBeDisabled();
    expect(buyOrEquip).not.toHaveBeenCalled();
  });

  it("reflects sign-in and sign-out updates without reopening Market", () => {
    render(<Shop onBack={() => {}} />);
    expect(screen.getByRole("button", { name: "Sign in with Google" })).toBeInTheDocument();
    vi.mocked(isSignedIn).mockReturnValue(true);
    fireEvent(window, new Event(ACCOUNT_EVENT));
    expect(screen.queryByRole("button", { name: "Sign in with Google" })).not.toBeInTheDocument();
    vi.mocked(isSignedIn).mockReturnValue(false);
    fireEvent(window, new Event(ACCOUNT_EVENT));
    expect(screen.getByRole("button", { name: "Sign in with Google" })).toBeInTheDocument();
  });

  it("uses the refreshed balance while retaining account-validated purchases", async () => {
    vi.mocked(isSignedIn).mockReturnValue(true);
    vi.mocked(buyOrEquip).mockResolvedValue({ ...loadLoadout(), ownedCranes: ["classic", "red"], crane: "red" });
    render(<Shop onBack={() => {}} />);
    const dialog = inspect("Firehouse Red", "2500 coins");
    addCoins(3000);
    fireEvent(window, new Event(ACCOUNT_EVENT));
    fireEvent.click(dialog.getByRole("button", { name: "Buy · 2,500 coins" }));
    await waitFor(() => expect(buyOrEquip).toHaveBeenCalledExactlyOnceWith("crane", "red"));
    expect(dialog.getByRole("button", { name: "Equipped" })).toBeDisabled();
  });

  it("removes its account-update listener on exit", () => {
    const added = vi.spyOn(window, "addEventListener");
    const removed = vi.spyOn(window, "removeEventListener");
    try {
      const { unmount } = render(<Shop onBack={() => {}} />);
      const listener = added.mock.calls.find(([name]) => name === ACCOUNT_EVENT)?.[1];
      expect(listener).toBeTypeOf("function");
      unmount();
      expect(removed).toHaveBeenCalledWith(ACCOUNT_EVENT, listener);
    } finally { added.mockRestore(); removed.mockRestore(); }
  });

  it.each([
    { kind: "crane", id: "red", name: "Firehouse Red" },
    { kind: "block", id: "rose", name: "Rose Geranium" },
    { kind: "crane", id: "weekly", name: "Festival Crane" },
  ] as const)("lets guests equip their owned $id without spending or calling their account", async ({ kind, id, name }) => {
    const initial = loadLoadout();
    saveLoadout({ ...initial, ownedCranes: kind === "crane" ? [...initial.ownedCranes, id] : initial.ownedCranes, ownedBlocks: kind === "block" ? [...initial.ownedBlocks, id] : initial.ownedBlocks });
    addCoins(42);
    render(<Shop onBack={() => {}} />);
    if (kind === "block") fireEvent.click(screen.getByRole("tab", { name: "Tower styles" }));
    const dialog = inspect(name, "owned");
    fireEvent.click(dialog.getByRole("button", { name: "Equip" }));
    await waitFor(() => expect(loadLoadout()[kind]).toBe(id));
    expect(dialog.getByRole("button", { name: "Equipped" })).toBeDisabled();
    expect(coins()).toBe(42);
    expect(loadLoadout().ownedCranes).toEqual(kind === "crane" ? ["classic", id] : ["classic"]);
    expect(loadLoadout().ownedBlocks).toEqual(kind === "block" ? ["classic", id] : ["classic"]);
    expect(buyOrEquip).not.toHaveBeenCalled();
  });

  it("still requires sign-in to buy an unowned item", () => {
    addCoins(3000);
    render(<Shop onBack={() => {}} />);
    const dialog = inspect("Firehouse Red", "2500 coins");
    fireEvent.click(dialog.getByRole("button", { name: "Buy · 2,500 coins" }));
    expect(dialog.getByRole("status")).toHaveTextContent("Sign in to buy");
    expect(loadLoadout().ownedCranes).toEqual(["classic"]);
    expect(coins()).toBe(3000);
    expect(buyOrEquip).not.toHaveBeenCalled();
  });

  it("keeps signed-in equipping on the account-validated path", async () => {
    vi.mocked(isSignedIn).mockReturnValue(true);
    const initial = { ...loadLoadout(), ownedCranes: ["classic", "red"] };
    saveLoadout(initial);
    vi.mocked(buyOrEquip).mockResolvedValue({ ...initial, crane: "red" });
    render(<Shop onBack={() => {}} />);
    const dialog = inspect("Firehouse Red", "owned");
    fireEvent.click(dialog.getByRole("button", { name: "Equip" }));
    await waitFor(() => expect(dialog.getByRole("button", { name: "Equipped" })).toBeDisabled());
    expect(buyOrEquip).toHaveBeenCalledExactlyOnceWith("crane", "red");
    expect(loadLoadout().crane).toBe("classic");
  });
});
