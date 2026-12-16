import { existsSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { APP_PACKAGE, APP_SCHEME, appReturnLinks } from "../game/nativeAuth";

const PACKAGE = "com.moonbeacon.skybloxx";
const JAVA = "app/src/main/java/com/moonbeacon/skybloxx/MainActivity.java";
const read = (path: string) => readFileSync(path, "utf8");

it("uses the studio package consistently for Android and sign-in return links", () => {
  expect(read("capacitor.config.ts")).toContain(`appId: "${PACKAGE}"`);
  const gradle = read("android/app/build.gradle");
  expect(gradle).toContain(`namespace = "${PACKAGE}"`);
  expect(gradle).toContain(`applicationId "${PACKAGE}"`);
  const strings = read("android/app/src/main/res/values/strings.xml");
  expect(strings).toContain(`<string name="package_name">${PACKAGE}</string>`);
  expect(strings).toContain(`<string name="custom_url_scheme">${PACKAGE}</string>`);
  expect(read("android/app/src/main/AndroidManifest.xml"))
    .toContain(`android:scheme="${PACKAGE}" android:host="oauth-callback"`);
  expect(APP_PACKAGE).toBe(PACKAGE);
  expect(APP_SCHEME).toBe(PACKAGE);
  expect(appReturnLinks(new URLSearchParams("state=s1")).intent)
    .toBe(`intent://oauth-callback?state=s1#Intent;scheme=${PACKAGE};package=${PACKAGE};end`);
});

it("packages the same activity at the studio Java path without leaving the old activity", () => {
  const template = read("scripts/android/MainActivity.java");
  expect(template).toMatch(/^package com\.moonbeacon\.skybloxx;/);
  expect(read(`android/${JAVA}`)).toBe(template);
  expect(read("scripts/package_android.py")).toContain(JAVA);
  expect(existsSync("android/app/src/main/java/app/lovable/skyhighbloxx/MainActivity.java")).toBe(false);
});