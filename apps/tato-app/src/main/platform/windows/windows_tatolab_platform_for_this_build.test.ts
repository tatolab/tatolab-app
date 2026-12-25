import { expect, test } from "vitest";
import { howToRunTheCommandLineToolOnWindows } from "./windows_tatolab_platform_for_this_build.js";

test("the command is typed by name once the installer put it on the Path, and by its full path in an app unpacked from a folder", () => {
  const carriedCommandLineTool = "C:\\Tato Studio\\resources\\tatolab-runtime\\bin\\tatolab.exe";
  expect(howToRunTheCommandLineToolOnWindows(carriedCommandLineTool, "C:\\Users\\ada\\AppData\\Local\\tato-studio\\bin\\tatolab.exe")).toMatch(/^Type tatolab in a new terminal\./);
  expect(howToRunTheCommandLineToolOnWindows(carriedCommandLineTool, null)).toBe(`Run ${carriedCommandLineTool}, or add its folder to your Path to type tatolab in any terminal.`);
});
