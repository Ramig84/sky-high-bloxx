import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getSession: vi.fn(), getUser: vi.fn(), rpc: vi.fn(), signOut: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: mocks, rpc: mocks.rpc } }));
vi.mock("@/integrations/lovable", () => ({ lovable: { auth: { signInWithOAuth: vi.fn() } } }));
const session = { user: { id: "saved-player" }, access_token: "test-only" };

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  localStorage.clear();
  mocks.getSession.mockResolvedValue({ data: { session } });
  mocks.getUser.mockResolvedValue({ data: { user: null }, error: new Error("Network unavailable") });
  mocks.rpc.mockResolvedValue({ data: null });
  mocks.signOut.mockResolvedValue({ error: null });
});

it("restores Google sign-in after restarting without a successful user network request", async () => {
  let account = await import("./account");
  await account.syncAccount();
  expect(account.isSignedIn()).toBe(true);
  vi.resetModules(); // Restart the game; SDK storage still returns the saved session.
  account = await import("./account");
  expect(account.isAccountReady()).toBe(false);
  await account.syncAccount();
  expect(account.isSignedIn()).toBe(true);
  expect(account.isAccountReady()).toBe(true);
});

it("shows the restored account before the cloud wallet finishes loading", async () => {
  let finish: (value: { data: null }) => void = () => {};
  mocks.rpc.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const account = await import("./account");
  const syncing = account.syncAccount();
  await vi.waitFor(() => expect(account.isSignedIn()).toBe(true));
  finish({ data: null });
  await syncing;
});

it("does not restore a revoked or explicitly signed-out session", async () => {
  const account = await import("./account");
  await account.syncAccount();
  await account.signOut();
  expect(account.isSignedIn()).toBe(false);
  mocks.getSession.mockResolvedValue({ data: { session: null } });
  await account.syncAccount();
  expect(account.isSignedIn()).toBe(false);
  expect(account.isAccountReady()).toBe(true);
});

it("does not mark a rejected reward completion as a finished score ticket", async () => {
  const account = await import("./account");
  mocks.rpc.mockResolvedValueOnce({ data: null, error: new Error("Offline") });
  await expect(account.finishRun(Promise.resolve("real-run"), { floors: 25, perfects: 4, stars: 0 }, 382)).rejects.toThrow("Offline");
  expect(await account.lastFinishedRun).toBeNull();
});

it.each([
  { name: "daily gift", invoke: (a: typeof import("./account")) => a.claimGift() },
  { name: "mission list", invoke: (a: typeof import("./account")) => a.missionStatus() },
  { name: "mission claim", invoke: (a: typeof import("./account")) => a.claimMission("floors") },
])("rejects a failed $name request without clearing the account or awarding local coins", async ({ invoke }) => {
  const account = await import("./account");
  await account.syncAccount();
  localStorage.setItem("bloxx-coins", "42");
  mocks.rpc.mockResolvedValueOnce({ data: null, error: new Error("Offline") });
  await expect(invoke(account)).rejects.toThrow("Offline");
  expect(account.isSignedIn()).toBe(true);
  expect(localStorage.getItem("bloxx-coins")).toBe("42");
});

it("preserves the account and cached wallet when sign-out fails", async () => {
  const account = await import("./account");
  await account.syncAccount();
  localStorage.setItem("bloxx-coins", "42");
  mocks.signOut.mockResolvedValueOnce({ error: new Error("Offline") });
  await expect(account.signOut()).rejects.toThrow("Offline");
  expect(account.isSignedIn()).toBe(true);
  expect(localStorage.getItem("bloxx-coins")).toBe("42");
});

it("does not treat a missing gift confirmation as a successful claim", async () => {
  const account = await import("./account");
  await account.syncAccount();
  mocks.rpc.mockResolvedValueOnce({ data: null, error: null });
  await expect(account.claimGift()).rejects.toThrow("could not be confirmed");
  expect(localStorage.getItem("bloxx-gift")).toBeNull();
});