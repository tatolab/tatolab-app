import { expect, test } from "vitest";
import { compareSemver, planTatolabAppRelease, versionOfTheUpdateManifest } from "../plan_tatolab_app_release.mjs";

test("a release ships as the version of the runtime it carries when that is newer than every app shipped", () => {
  expect(planTatolabAppRelease({ streamlibVersion: "0.68.34", publishedAppVersion: "0.55.4" })).toEqual({ appVersion: "0.68.34", shipsANewApp: true, notShippedBecause: null });
  expect(planTatolabAppRelease({ streamlibVersion: "0.71.7", publishedAppVersion: "0.71.6" })).toEqual({ appVersion: "0.71.7", shipsANewApp: true, notShippedBecause: null });
});

test("a release over a runtime the feed already shipped, or an older one, ships nothing rather than an app numbered apart from its runtime", () => {
  for (const [streamlibVersion, publishedAppVersion] of [
    ["0.71.7", "0.71.7"],
    ["0.71.6", "0.71.8"],
  ]) {
    const plan = planTatolabAppRelease({ streamlibVersion, publishedAppVersion });
    expect(plan.appVersion).toBe(streamlibVersion);
    expect(plan.shipsANewApp).toBe(false);
    expect(plan.notShippedBecause).toContain(`streamlib ${streamlibVersion}`);
  }
});

test("a feed that has shipped nothing ships the bundled runtime's version", () => {
  expect(planTatolabAppRelease({ streamlibVersion: "0.68.34", publishedAppVersion: null })).toEqual({ appVersion: "0.68.34", shipsANewApp: true, notShippedBecause: null });
});

test("versions compare by number, and a manifest's version line is read", () => {
  expect(compareSemver("0.68.10", "0.68.9")).toBeGreaterThan(0);
  expect(compareSemver("0.9.0", "0.10.0")).toBeLessThan(0);
  expect(versionOfTheUpdateManifest("version: 0.55.4\nfiles:\n  - url: releases/0.55.4/x.zip\n")).toBe("0.55.4");
});
