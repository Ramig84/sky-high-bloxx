import { cleanup, fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Shop } from "./Shop";
import { addCoins, coins, loadLoadout, saveLoadout } from "./wallet";
import { buyOrEquip, isSignedIn } from "./account";

vi.mock("./account", () => ({ buyOrEquip: vi.fn(), isSignedIn: vi.fn(), signIn: vi.fn() }));
vi.mock("./CranePreview", () => ({ CranePreview: () => null }));

beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); vi.mocked(isSignedIn).mockReturnValue(false); });
afterEach(cleanup);

function inspect(name: string, state: string) {
  fireEvent.click(screen.getByRole("button", { name: `${name}, ${state}` }));
  return within(screen.getByRole("dialog", { name }));
}

describe("Market ownership and equip", () => {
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
