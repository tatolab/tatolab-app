// The window's part of a key that moves what the shown project joined it to: each key pressed and let go in the window or in
// a view's frame is sent to the runtime once, unless it types text, works a control or a shortcut, or nothing of the project hears it.

import type { KeyOfAKeyboard, TatolabPlatform } from "../../shared/tatolab_backend_contract";
import { isTheKeyOfTheFocusedControl, whatTheKeyAlreadyDoes } from "./keys_left_to_studio";
import { isTextBeingEditedBy } from "./text_being_edited";

export interface KeysSentToTheProjectServices {
  /** Whether the project has something joined to the key at `code`. */
  isJoined(code: string): boolean;
  /** Whether a person is being asked for a control to learn. */
  isLearning(): boolean;
  /** Ends the learn under way with why the key pressed cannot be learned. */
  refuseTheKeyPressed(because: string): void;
  /** Sends `key` to the project: 1 as it is pressed, 0 as it is let go. */
  send(key: KeyOfAKeyboard, position: 0 | 1): void;
  /** Whether the window, any view's frame included, has the focus. */
  hasTheFocus(): boolean;
}

/** The modifier each modifier key's own press holds, by its code. */
const MODIFIER_HELD_BY: ReadonlyMap<string, "ctrl" | "shift" | "alt" | "meta"> = new Map([
  ["ControlLeft", "ctrl"],
  ["ControlRight", "ctrl"],
  ["ShiftLeft", "shift"],
  ["ShiftRight", "shift"],
  ["AltLeft", "alt"],
  ["AltRight", "alt"],
  ["MetaLeft", "meta"],
  ["MetaRight", "meta"],
]);

/** The keys that leave a learn, or step to its Cancel, rather than being learned; joined to something all the same, Studio hears them too. */
const KEYS_STUDIO_HEARS_TOO: ReadonlySet<string> = new Set(["Escape", "Tab"]);

/** Keeps the page, and every listener after this one, from acting on a key the project took. */
function keepFromStudio(event: KeyboardEvent): void {
  event.preventDefault();
  event.stopPropagation();
}

/** The keys held down in one window, each sent once as it is pressed and once as it is let go. */
export class KeysSentToTheProject {
  private readonly codesHeld = new Set<string>();

  constructor(
    private readonly platform: TatolabPlatform,
    private readonly services: KeysSentToTheProjectServices,
  ) {}

  /** Listens in `keysWindow` ahead of everything in it, so a joined key neither runs a command of a view nor stays with the control last clicked. */
  listenIn(keysWindow: GlobalEventHandlers): void {
    keysWindow.addEventListener("keydown", (event) => this.takeAKeyPressed(event), { capture: true });
    keysWindow.addEventListener("keyup", (event) => this.takeAKeyLetGo(event), { capture: true });
    // The focus going from the window to one of its own frames lets go of nothing.
    keysWindow.addEventListener("blur", () => {
      if (!this.services.hasTheFocus()) this.letGoOfEveryKey();
    });
  }

  /** Lets go of every key held, as when the window loses the keyboard and never hears the release. */
  letGoOfEveryKey(): void {
    for (const code of [...this.codesHeld]) this.letGoOf(code);
  }

  private takeAKeyPressed(event: KeyboardEvent): void {
    if (this.codesHeld.has(event.code)) {
      // A key held repeats, and the page must not scroll or press a button by it either.
      if (event.repeat) return keepFromStudio(event);
      // Pressed again with no release heard between.
      this.letGoOf(event.code);
    }
    if (event.repeat || event.isComposing || event.code === "" || isTextBeingEditedBy(event) || isTheKeyOfTheFocusedControl(event)) return;
    const isHeardByStudioToo = KEYS_STUDIO_HEARS_TOO.has(event.code);
    const alreadyDoes = whatTheKeyAlreadyDoes(this.platform, event);
    if (this.services.isLearning()) {
      if (isHeardByStudioToo) return;
      if (alreadyDoes !== null) {
        keepFromStudio(event);
        this.services.refuseTheKeyPressed(`${alreadyDoes}. Choose another key.`);
        return;
      }
    } else if (alreadyDoes !== null || !this.services.isJoined(event.code)) return;
    if (!isHeardByStudioToo) keepFromStudio(event);
    this.codesHeld.add(event.code);
    const ownModifier = MODIFIER_HELD_BY.get(event.code);
    this.services.send(
      {
        kind: "key",
        code: event.code,
        ...(event.ctrlKey && ownModifier !== "ctrl" && { ctrl: true }),
        ...(event.shiftKey && ownModifier !== "shift" && { shift: true }),
        ...(event.altKey && ownModifier !== "alt" && { alt: true }),
        ...(event.metaKey && ownModifier !== "meta" && { meta: true }),
      },
      1,
    );
  }

  private takeAKeyLetGo(event: KeyboardEvent): void {
    // macOS says nothing of a key let go while Command is held, so letting go of Command lets go of them all.
    if (MODIFIER_HELD_BY.get(event.code) === "meta") this.letGoOfEveryKey();
    if (!this.codesHeld.has(event.code)) return;
    keepFromStudio(event);
    this.letGoOf(event.code);
  }

  private letGoOf(code: string): void {
    this.codesHeld.delete(code);
    this.services.send({ kind: "key", code }, 0);
  }
}
