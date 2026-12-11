import path from "node:path";
import { expect, test } from "vitest";
import { isInsideTheFolder, slashSeparated } from "./paths_inside_a_folder.js";

test("a path inside a folder is inside it, a name starting with two dots included, and the folder itself, its parent and a sibling are not", () => {
  expect(isInsideTheFolder("/shows/harbour/colour/studio.ocio", "/shows/harbour")).toBe(true);
  expect(isInsideTheFolder("/shows/harbour/..luts/grade.ocio", "/shows/harbour")).toBe(true);
  expect(isInsideTheFolder("/shows/harbour", "/shows/harbour")).toBe(false);
  expect(isInsideTheFolder("/shows", "/shows/harbour")).toBe(false);
  expect(isInsideTheFolder("/shows/other/studio.ocio", "/shows/harbour")).toBe(false);
  expect(isInsideTheFolder("/shows/harbour/../other/studio.ocio", "/shows/harbour")).toBe(false);
});

test("a relative path is written with / between its parts", () => {
  expect(slashSeparated(path.join("colour", "luts", "grade.ocio"))).toBe("colour/luts/grade.ocio");
});
