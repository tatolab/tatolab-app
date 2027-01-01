// @vitest-environment happy-dom
import { beforeEach, expect, test } from "vitest";
import { KeysSentToTheProject, type KeyOfTheKeyboard } from "./keys_sent_to_the_project";

let sent: [KeyOfTheKeyboard, 0 | 1][] = [];
let isFocused = true;
let keysWindow: HTMLElement;
let keys: KeysSentToTheProject;

beforeEach(() => {
  keysWindow = document.createElement("div");
  sent = [];
  isFocused = true;
  keys = new KeysSentToTheProject(
    { isHeard: (code) => code !== "KeyQ", send: (key, position) => sent.push([key, position]), hasTheFocus: () => isFocused },
    (target) => target !== null && "tagName" in target && target.tagName === "INPUT",
  );
});

function press(type: "keydown" | "keyup", code: string, more: KeyboardEventInit = {}, on: EventTarget = keysWindow): KeyboardEvent {
  const event = new KeyboardEvent(type, { code, bubbles: true, cancelable: true, ...more });
  on.dispatchEvent(event);
  return event;
}

test("a key held is sent once as it is pressed and once as it is let go, however often it repeats", () => {
  keys.listenIn(keysWindow);
  expect(press("keydown", "KeyW", { shiftKey: true }).defaultPrevented).toBe(true);
  expect(press("keydown", "KeyW", { repeat: true }).defaultPrevented).toBe(true);
  press("keyup", "KeyW");
  press("keyup", "KeyW");
  expect(sent).toEqual([
    [{ kind: "key", code: "KeyW", shift: true }, 1],
    [{ kind: "key", code: "KeyW" }, 0],
  ]);
});

test("a modifier's own key is no modifier of itself", () => {
  keys.listenIn(keysWindow);
  press("keydown", "ShiftLeft", { shiftKey: true });
  expect(sent).toEqual([[{ kind: "key", code: "ShiftLeft" }, 1]]);
});

test("a key that types, that Studio uses or that nothing hears is left alone", () => {
  keysWindow.addEventListener("keydown", (event) => event.code === "KeyZ" && event.preventDefault());
  keys.listenIn(keysWindow);
  const field = keysWindow.appendChild(document.createElement("input"));
  expect(press("keydown", "KeyW", {}, field).defaultPrevented).toBe(false);
  press("keydown", "KeyZ");
  expect(press("keydown", "KeyQ").defaultPrevented).toBe(false);
  expect(sent).toEqual([]);
});

test("a key held when the keyboard goes elsewhere is let go, and not when a frame of the window takes it", () => {
  keys.listenIn(keysWindow);
  press("keydown", "Space");
  keysWindow.dispatchEvent(new Event("blur"));
  expect(sent).toHaveLength(1);
  isFocused = false;
  keysWindow.dispatchEvent(new Event("blur"));
  expect(sent.at(-1)).toEqual([{ kind: "key", code: "Space" }, 0]);
  expect(sent).toHaveLength(2);
});

test("letting go of Command lets go of a key macOS says nothing of", () => {
  keys.listenIn(keysWindow);
  press("keydown", "MetaLeft", { metaKey: true });
  press("keydown", "KeyJ", { metaKey: true });
  press("keyup", "MetaLeft");
  expect(sent.slice(2).map(([key, position]) => [key.code, position])).toEqual([
    ["MetaLeft", 0],
    ["KeyJ", 0],
  ]);
});
