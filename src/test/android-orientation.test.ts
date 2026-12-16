import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const androidNamespace = "http://schemas.android.com/apk/res/android";

describe("Android game orientation", () => {
  it("locks the game activity to portrait without overriding ad activities", () => {
    const xml = readFileSync("android/app/src/main/AndroidManifest.xml", "utf8");
    const manifest = new DOMParser().parseFromString(xml, "application/xml");
    expect(manifest.querySelector("parsererror")).toBeNull();
    const activities = Array.from(manifest.getElementsByTagName("activity"));
    const main = activities.find(activity => activity.getAttributeNS(androidNamespace, "name") === ".MainActivity");
    expect(main).toBeDefined();
    expect(main?.getAttributeNS(androidNamespace, "screenOrientation")).toBe("portrait");
    expect(activities.filter(activity => activity.hasAttributeNS(androidNamespace, "screenOrientation"))).toEqual([main]);
  });
});
