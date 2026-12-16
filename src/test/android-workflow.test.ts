import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const workflow = readFileSync(".github/workflows/android.yml", "utf8");
const at = (text: string) => { const i = workflow.indexOf(text); expect(i, text).toBeGreaterThan(-1); return i; };

describe("Android release workflow", () => {
  it("uses first-release numbering from Gradle without replacing it with the build counter", () => {
    const gradle = readFileSync("android/app/build.gradle", "utf8");
    expect(gradle).toMatch(/^\s*versionCode 1\s*$/m);
    expect(gradle).toMatch(/^\s*versionName "1\.0\.0"\s*$/m);
    expect(workflow).not.toContain("github.run_number");
    expect(workflow).not.toMatch(/sed[^\n]*version(?:Code|Name)/);
  });
  it("starts only when run by hand", () => {
    const triggers = workflow.slice(at("\non:"), at("\nconcurrency:"));
    expect(triggers).toContain("workflow_dispatch:");
    expect(triggers).not.toMatch(/\n\s+(push|pull_request|schedule):/);
  });
  it("runs every regression test before any packaging step", () => {
    const tests = at("run: bun run test");
    expect(tests).toBeLessThan(at("run: bun run build"));
    expect(tests).toBeLessThan(at("assembleDebug"));
    expect(tests).toBeLessThan(at("bundleRelease"));
  });
  it("signs the testing APK and the store AAB with the saved permanent key, never a new one", () => {
    const apk = workflow.slice(at("- name: Sign testing APK"), at("- name: Upload APK (testing)"));
    expect(apk).toContain('--ks "$RUNNER_TEMP/keystore.jks"');
    expect(apk).toContain('"$APKSIGNER" verify');
    expect(workflow.slice(at("- name: Sign AAB"))).toContain('-keystore "$RUNNER_TEMP/keystore.jks"');
    expect(workflow).not.toMatch(/keytool\s+-genkey/);
    expect(at("Require saved signing key")).toBeLessThan(at("- name: Sign testing APK"));
  });
});
