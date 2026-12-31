import { expect, test } from "vitest";
import { countsAnyOfThemHas, wordsOfTheCount } from "./graphics_work";
import { COMPUTING_MADE_UP } from "./timeline/recording_made_up_test_support";

test("a pass that builds what rays are traced through says how much it built, moved and placed, in any recording", () => {
  const built = { ...COMPUTING_MADE_UP, dispatches: null, workgroups: null, compute_shader_runs: null, bytes_uploaded: null, triangles_built_for_rays: 12_000, triangles_refitted_for_rays: 340, instances_placed_for_rays: 47 };
  const counts = countsAnyOfThemHas([null, built]);
  expect(counts.map((count) => [count.heading, wordsOfTheCount(count, built), count.isInEveryRecording])).toEqual([
    ["Built for rays", "12,000", true],
    ["Refitted for rays", "340", true],
    ["Placed for rays", "47", true],
  ]);
});

test("a pass that traces rays says how many, in a recording that counts", () => {
  const traced = { ...COMPUTING_MADE_UP, dispatches: null, workgroups: null, compute_shader_runs: null, bytes_uploaded: null, rays_traced: 1_555_200 };
  const counts = countsAnyOfThemHas([traced]);
  expect(counts.map((count) => [count.heading, wordsOfTheCount(count, traced), count.isInEveryRecording ?? false])).toEqual([["Rays traced", "1,555,200", false]]);
});
