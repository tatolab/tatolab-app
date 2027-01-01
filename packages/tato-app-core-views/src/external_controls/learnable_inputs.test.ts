import { expect, test } from "vitest";
import { behaviorOfALearnedControl, controlWords, isATargetOnTheInput, learnablePartsOf, targetOfTheInput } from "./learnable_inputs";

test("a value of several numbers is learned a number at a time, and a picture or text not at all", () => {
  expect(learnablePartsOf({ type: "float" })).toEqual([{ component: null, words: null }]);
  expect(learnablePartsOf({ type: "vector", component_count: "two" }).map(({ words }) => words)).toEqual(["X", "Y"]);
  expect(learnablePartsOf({ type: "color" }).map(({ component }) => component)).toEqual(["red", "green", "blue", "alpha"]);
  expect(learnablePartsOf({ type: "string" })).toEqual([]);
});

test("a Trigger is fired whichever control is learned for it", () => {
  expect(behaviorOfALearnedControl({ type: "trigger" }, false)).toBe("fire");
  expect(behaviorOfALearnedControl({ type: "boolean" }, true)).toBe("toggle");
});

test("a target names one member of a bundle and one number of its value, and is on that member's input only", () => {
  const address = { graph: { project_folder: "/set", comp_asset: "main", level: [] }, node_id: "n1", input: "light", member: "position" };
  const target = targetOfTheInput(address, "y");
  expect(target).toEqual({ kind: "input", node: "n1", input: "light", member: "position", component: "y" });
  expect(isATargetOnTheInput(target, address)).toBe(true);
  expect(isATargetOnTheInput(target, { ...address, member: null })).toBe(false);
});

test("a control reads as its message and where it is", () => {
  expect(controlWords({ kind: "midi", device: null, channel: 10, message: "note", number: 36 })).toEqual({ control: "Note 36", where: "Any MIDI device, channel 10" });
  expect(controlWords({ kind: "osc", address: "/pad", argument: 1 })).toEqual({ control: "/pad", where: "OSC, value 2" });
});
