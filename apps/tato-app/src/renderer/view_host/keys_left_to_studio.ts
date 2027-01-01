// The keys the project never hears, though something is joined to them: Studio's and the computer's own
// shortcuts, and the keys that work a control, a menu or a dialog holding the focus.

import type { TatolabPlatform } from "../../shared/tatolab_backend_contract";
import { controlShortcutHint, isTheViewHistoryKey, presentPlatform, shiftedShortcutHint, shortcutHint, viewHistoryShortcutHint } from "../presentation/platform_presentation";
import { PROJECT_TIME_HOLD_KEY } from "../presentation/project_time_hold_presentation";
import { STUDIO_LAYOUT_PRESETS_ON_A_DIGIT } from "../studio_shell/studio_layout";
import { keyTargetOf } from "./text_being_edited";

const COMMANDS_BY_KEY: ReadonlyMap<string, string> = new Map([
  ["n", "New project"],
  ["o", "Open project"],
  [",", "Settings"],
  ["z", "Undo"],
  ["w", "Close tab"],
  ["c", "Copy"],
  ["x", "Cut"],
  ["v", "Paste"],
  ["a", "Select all"],
  ["q", "Quit"],
  ...Array.from({ length: STUDIO_LAYOUT_PRESETS_ON_A_DIGIT }, (_, preset): [string, string] => [String(preset + 1), `layout preset ${preset + 1}`]),
]);

const COMMANDS_BY_KEY_WITH_SHIFT: ReadonlyMap<string, string> = new Map([
  ["z", "Redo"],
  ["t", "Reopen closed tab"],
  [PROJECT_TIME_HOLD_KEY, "Pause clock"],
]);

/** The modifier each modifier key's own press holds, by its code. */
export const MODIFIER_HELD_BY: ReadonlyMap<string, "ctrl" | "shift" | "alt" | "meta"> = new Map([
  ["ControlLeft", "ctrl"],
  ["ControlRight", "ctrl"],
  ["ShiftLeft", "shift"],
  ["ShiftRight", "shift"],
  ["AltLeft", "alt"],
  ["AltRight", "alt"],
  ["MetaLeft", "meta"],
  ["MetaRight", "meta"],
]);

/**
 * What the key of `keyEvent` already does, in words that start a sentence, as "Ctrl N is Studio's New project"; `null` for a key
 * that is free, as a modifier pressed on the way to a shortcut is. Each key held with ⌘ on macOS, and with Ctrl or the Windows key elsewhere, is Studio's or the computer's.
 */
export function whatTheKeyAlreadyDoes(platform: TatolabPlatform, keyEvent: KeyboardEvent): string | null {
  for (const direction of ["back", "forward"] as const) {
    if (isTheViewHistoryKey(platform, keyEvent, direction)) return `${viewHistoryShortcutHint(platform, direction)} is Studio's ${direction === "back" ? "Back" : "Forward"}`;
  }
  if (keyEvent.code === "Tab" && keyEvent.ctrlKey) return `${controlShortcutHint(platform, "Tab", keyEvent.shiftKey)} is Studio's ${keyEvent.shiftKey ? "Previous tab" : "Next tab"}`;
  const isMacOS = presentPlatform(platform).windowShortcutModifier === "meta";
  const holdsAShortcutModifier = keyEvent.metaKey || (!isMacOS && keyEvent.ctrlKey);
  if (!holdsAShortcutModifier || MODIFIER_HELD_BY.has(keyEvent.code)) return null;
  const key = keyEvent.key.length === 1 ? keyEvent.key.toLowerCase() : keyEvent.key;
  const command = (keyEvent.shiftKey ? COMMANDS_BY_KEY_WITH_SHIFT : COMMANDS_BY_KEY).get(key);
  const keyCap = key.length === 1 ? key.toUpperCase() : key;
  const shortcut = keyEvent.shiftKey ? shiftedShortcutHint(platform, keyCap) : shortcutHint(platform, keyCap);
  return command === undefined ? `${shortcut} is kept for Studio's and the computer's own shortcuts` : `${shortcut} is Studio's ${command}`;
}

/** What takes every key while it holds the focus, for its choices or its buttons. */
const ROLES_KEEPING_EVERY_KEY: ReadonlySet<string> = new Set(["menu", "menubar", "listbox", "dialog", "alertdialog", "combobox"]);
const ROLES_PRESSED_BY_A_KEY: ReadonlySet<string> = new Set(["button", "link", "switch", "checkbox", "tab"]);
const ROLES_STEPPED_BY_A_KEY: ReadonlySet<string> = new Set(["slider", "spinbutton", "radio", "tab", "option", "treeitem", "gridcell", "grid", "treegrid", "group", "application"]);
const ELEMENTS_PRESSED_BY_A_KEY: ReadonlySet<string> = new Set(["BUTTON", "A", "SUMMARY", "INPUT"]);
const KEYS_THAT_PRESS: ReadonlySet<string> = new Set(["Enter", "NumpadEnter", "Space"]);
const KEYS_THAT_STEP: ReadonlySet<string> = new Set([...KEYS_THAT_PRESS, "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"]);

function isAnElement(target: EventTarget): target is Element {
  return "tagName" in target && "getAttribute" in target;
}

/**
 * Whether the key of `keyEvent` works what holds the focus: any key in a menu, a list or a dialog, and the keys that press or step
 * a control the person reached with the keyboard. One they clicked keeps no key, so a button just clicked is not pressed by Space.
 */
export function isTheKeyOfTheFocusedControl(keyEvent: KeyboardEvent): boolean {
  const elements = keyEvent.composedPath().filter(isAnElement);
  if (elements.some((element) => element.tagName === "SELECT" || ROLES_KEEPING_EVERY_KEY.has(element.getAttribute("role") ?? ""))) return true;
  const focused = keyTargetOf(keyEvent);
  if (focused === null || !isAnElement(focused) || !focused.matches(":focus-visible")) return false;
  const role = focused.getAttribute("role") ?? "";
  if (ROLES_STEPPED_BY_A_KEY.has(role) || focused.tagName === "INPUT" || focused.tagName === "TR") return KEYS_THAT_STEP.has(keyEvent.code);
  return KEYS_THAT_PRESS.has(keyEvent.code) && (ROLES_PRESSED_BY_A_KEY.has(role) || ELEMENTS_PRESSED_BY_A_KEY.has(focused.tagName));
}
