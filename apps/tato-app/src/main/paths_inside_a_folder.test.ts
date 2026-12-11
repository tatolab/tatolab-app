import path from "node:path";
import { expect, test } from "vitest";
import { isInsideTheFolder, slashSeparated } from "./paths_inside_a_folder.js";

test("a path inside a folder is inside it, a name starting with two dots included, and the folder itself, its parent and a sibling are not", () => {
  expect(isInsideTheFolder("/shows/harbor/color/studio.ocio", "/shows/harbor")).toBe(true);
  expect(isInsideTheFolder("/shows/harbor/..luts/grade.ocio", "/shows/harbor")).toBe(true);
  expect(isInsideTheFolder("/shows/harbor", "/shows/harbor")).toBe(false);
  expect(isInsideTheFolder("/shows", "/shows/harbor")).toBe(false);
  expect(isInsideTheFolder("/shows/other/studio.ocio", "/shows/harbor")).toBe(false);
  expect(isInsideTheFolder("/shows/harbor/../other/studio.ocio", "/shows/harbor")).toBe(false);
});

test("a relative path is written with / between its parts", () => {
  expect(slashSeparated(path.join("color", "luts", "grade.ocio"))).toBe("color/luts/grade.ocio");
});
