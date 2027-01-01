import { expect, test } from "vitest";
import { countsAnyOfThemHas, wordsOfTheCount } from "./graphics_work";
import { COMPUTING_MADE_UP, drawingMadeUp } from "./timeline/recording_made_up_test_support";

test("a pass that builds what rays are traced through says how much it built, moved and placed, in any recording", () => {
  const built = { ...COMPUTING_MADE_UP, dispatches: null, workgroups: null, compute_shader_runs: null, bytes_uploaded: null, triangles_built_for_rays: 12_000, triangles_refitted_for_rays: 340, instances_placed_for_rays: 47 };
  const counts = countsAnyOfThemHas([null, built]);
  expect(counts.map((count) => [count.heading, wordsOfTheCount(count, built), count.isInEveryRecording])).toEqual([
    ["Built for rays", "12,000", true],
    ["Refitted for rays", "340", true],
    ["Placed for rays", "47", true],
  ]);
});

test("a shader that ran for next to no pixel is told from one that never ran", () => {
  const [runs] = countsAnyOfThemHas([drawingMadeUp(9_000)]).filter(({ heading }) => heading === "Runs per pixel");
  expect([0, 0.0002, 0.005, 2.406].map((each) => runs?.words(each))).toEqual(["0.00", "under 0.01", "0.01", "2.41"]);
});

test("a pass that traces rays says how many, in a recording that counts", () => {
  const traced = { ...COMPUTING_MADE_UP, dispatches: null, workgroups: null, compute_shader_runs: null, bytes_uploaded: null, rays_traced: 1_555_200 };
  const counts = countsAnyOfThemHas([traced]);
  expect(counts.map((count) => [count.heading, wordsOfTheCount(count, traced), count.isInEveryRecording ?? false])).toEqual([["Rays traced", "1,555,200", false]]);
});

test("a pass that traces rays says how the structure they go through is made up", () => {
  const traced = { ...COMPUTING_MADE_UP, dispatches: null, workgroups: null, compute_shader_runs: null, bytes_uploaded: null, structure_triangles: 1_860_000, structure_placings: 412, structure_bytes: 118_400_000, structure_boxes_around_a_point: 2.84, structure_boxes_met_by_a_ray: 31.6 };
  expect(countsAnyOfThemHas([traced]).map((count) => [count.heading, wordsOfTheCount(count, traced)])).toEqual([
    ["Structure triangles", "1,860,000"],
    ["Structure placings", "412"],
    ["Structure size", "118 MB"],
    ["Boxes at a point", "2.84"],
    ["Boxes met by a ray", "31.60"],
  ]);
});
