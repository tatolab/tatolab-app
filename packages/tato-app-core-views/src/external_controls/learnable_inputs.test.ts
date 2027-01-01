import { expect, test } from "vitest";
import { aGraphNode, aGraphPort } from "@tatolab/tato-app-view-sdk/comp_graph_builders";
import { actionNamedByTheInput, behaviorOfALearnedControl, bindingOf, controlWords, isATargetOnTheInput, learnablePartsOf, targetOfTheInput, targetWords } from "./learnable_inputs";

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
  expect(controlWords({ kind: "key", code: "KeyW", shift: true, ctrl: true })).toEqual({ control: "Ctrl + Shift + W", where: "Keyboard" });
  expect(["Digit1", "ShiftLeft", "ArrowUp", "Space", "Numpad4"].map((code) => controlWords({ kind: "key", code }).control)).toEqual(["1", "Left Shift", "Arrow Up", "Space", "Numpad 4"]);
  expect(controlWords({ kind: "event", name: "goal" })).toEqual({ control: "goal", where: "Event from another program" });
});

test("the input that names an action learns controls for the action, and the same field on another node does not", () => {
  const trigger = (name: string) => aGraphPort(name, { pin_type: { type: "trigger" }, flow: "value" });
  const action = aGraphPort("action", { pin_type: { type: "string" }, flow: "value", value: "jump", value_comes_from: "saved" });
  const node = aGraphNode("jump", { id: "a1", type: "tatolab.core:Action", inputs: [action, trigger("press"), trigger("release")], outputs: [] });
  expect(actionNamedByTheInput(node, "action")).toBe("jump");
  expect(actionNamedByTheInput(node, "press")).toBeNull();
  expect(actionNamedByTheInput(aGraphNode("other", { id: "a2", type: "tatolab.core:Other", inputs: [action], outputs: [] }), "action")).toBeNull();
  expect(targetWords({ kind: "action", action: "jump" }, [node])).toBe("Action jump");
});

test("a key with other modifiers held is another control", () => {
  const jump = { kind: "action", action: "jump" } as const;
  const onW = { binding: "b1", control: { kind: "key", code: "KeyW" } as const, target: jump, behavior: "hold" as const, control_is_heard: true };
  expect(bindingOf([onW], { kind: "key", code: "KeyW", shift: false }, jump)).toBe(onW);
  expect(bindingOf([onW], { kind: "key", code: "KeyW", shift: true }, jump)).toBeNull();
  expect(bindingOf([onW], { kind: "key", code: "KeyW" }, { kind: "action", action: "run" })).toBeNull();
});
