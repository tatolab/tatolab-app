// @vitest-environment happy-dom
import { beforeEach, expect, test } from "vitest";
import type { KeyOfAKeyboard } from "../../shared/tatolab_backend_contract";
import { KeysSentToTheProject } from "./keys_sent_to_the_project";

let sent: [KeyOfAKeyboard, 0 | 1][] = [];
let isFocused = true;
let isLearning = false;
let refused: string[] = [];
let learnsLeft = 0;
let keysWindow: HTMLElement;
let keys: KeysSentToTheProject;

beforeEach(() => {
  keysWindow = document.createElement("div");
  sent = [];
  isFocused = true;
  isLearning = false;
  refused = [];
  learnsLeft = 0;
  keys = new KeysSentToTheProject("linux", {
    isJoined: (code) => code !== "KeyQ",
    isLearning: () => isLearning,
    refuseTheKeyPressed: (because) => refused.push(because),
    leaveTheLearn: () => (learnsLeft += 1),
    send: (key, position) => sent.push([key, position]),
    hasTheFocus: () => isFocused,
  });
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

test("a key that types or that nothing hears is left alone", () => {
  keys.listenIn(keysWindow);
  const field = keysWindow.appendChild(document.createElement("input"));
  expect(press("keydown", "KeyW", {}, field).defaultPrevented).toBe(false);
  const codeEditor = keysWindow.appendChild(document.createElement("div"));
  Object.assign(codeEditor, { editContext: {} });
  expect(press("keydown", "KeyW", {}, codeEditor).defaultPrevented).toBe(false);
  const host = keysWindow.appendChild(document.createElement("div"));
  const fieldOfAControl = host.attachShadow({ mode: "open" }).appendChild(document.createElement("input"));
  expect(press("keydown", "KeyW", { composed: true }, fieldOfAControl).defaultPrevented).toBe(false);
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
  press("keydown", "KeyJ");
  press("keydown", "MetaLeft", { metaKey: true });
  press("keyup", "MetaLeft");
  expect(sent.slice(2).map(([key, position]) => [key.code, position])).toEqual([
    ["KeyJ", 0],
    ["MetaLeft", 0],
  ]);
});

test("a joined key reaches nothing else, though the control clicked last keeps its keys, and its release neither", () => {
  keys.listenIn(keysWindow);
  const heardByStudio: string[] = [];
  const control = keysWindow.appendChild(document.createElement("div"));
  for (const type of ["keydown", "keyup"] as const) control.addEventListener(type, (event) => (heardByStudio.push(event.code), event.stopPropagation()));
  press("keydown", "KeyW", {}, control);
  press("keyup", "KeyW", {}, control);
  press("keydown", "KeyQ", {}, control);
  expect(sent.map(([, position]) => position)).toEqual([1, 0]);
  expect(heardByStudio).toEqual(["KeyQ"]);
});

test("a shortcut of Studio or the computer is never sent, though its letter is joined", () => {
  keys.listenIn(keysWindow);
  for (const shortcut of [{ key: "c", ctrlKey: true }, { key: "c", metaKey: true }]) expect(press("keydown", "KeyC", shortcut).defaultPrevented).toBe(false);
  press("keydown", "ArrowLeft", { key: "ArrowLeft", altKey: true });
  expect(sent).toEqual([]);
  press("keydown", "ControlLeft", { key: "Control", ctrlKey: true });
  expect(sent).toEqual([[{ kind: "key", code: "ControlLeft" }, 1]]);
});

test("while a control is learned, any free key is sent and one Studio uses is refused, naming its command", () => {
  isLearning = true;
  keys.listenIn(keysWindow);
  press("keydown", "KeyQ", { key: "q" });
  expect(sent).toEqual([[{ kind: "key", code: "KeyQ" }, 1]]);
  expect(press("keydown", "KeyN", { key: "n", ctrlKey: true }).defaultPrevented).toBe(true);
  press("keydown", "KeyK", { key: "k", ctrlKey: true });
  expect(press("keydown", "Tab", { key: "Tab" }).defaultPrevented).toBe(false);
  expect(learnsLeft).toBe(0);
  expect(press("keydown", "Escape", { key: "Escape" }).defaultPrevented).toBe(true);
  expect(learnsLeft).toBe(1);
  expect(sent).toHaveLength(1);
  expect(refused).toEqual(["Ctrl N is Studio's New project. Choose another key.", "Ctrl K is kept for Studio's and the computer's own shortcuts. Choose another key."]);
});

test("modifiers pressed on the way to a shortcut are not refused, so the shortcut is named", () => {
  isLearning = true;
  keys.listenIn(keysWindow);
  press("keydown", "ControlLeft", { key: "Control", ctrlKey: true });
  press("keydown", "ShiftLeft", { key: "Shift", ctrlKey: true, shiftKey: true });
  expect(refused).toEqual([]);
  press("keydown", "KeyZ", { key: "Z", ctrlKey: true, shiftKey: true });
  press("keydown", "Digit1", { key: "1", ctrlKey: true });
  expect(refused).toEqual(["Ctrl Shift Z is Studio's Redo. Choose another key.", "Ctrl 1 is Studio's layout preset 1. Choose another key."]);
});

test("a menu keeps every key, and a button reached by the keyboard the ones that press it", () => {
  keys.listenIn(keysWindow);
  const menu = keysWindow.appendChild(document.createElement("div"));
  menu.setAttribute("role", "menu");
  press("keydown", "KeyW", {}, menu);
  const button = keysWindow.appendChild(document.createElement("button"));
  let isReachedByTheKeyboard = true;
  Object.assign(button, { matches: () => isReachedByTheKeyboard });
  press("keydown", "Space", {}, button);
  expect(sent).toEqual([]);
  press("keydown", "KeyW", {}, button);
  const pad = keysWindow.appendChild(document.createElement("div"));
  pad.setAttribute("role", "group");
  Object.assign(pad, { matches: () => true });
  press("keydown", "ArrowUp", {}, pad);
  isReachedByTheKeyboard = false;
  press("keydown", "Space", {}, button);
  expect(sent.map(([key]) => key.code)).toEqual(["KeyW", "Space"]);
});

test("a key pressed again whose release was never heard is let go first", () => {
  keys.listenIn(keysWindow);
  press("keydown", "KeyW");
  press("keydown", "KeyW");
  expect(sent.map(([, position]) => position)).toEqual([1, 0, 1]);
});
