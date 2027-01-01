// The window's part of a key that moves what the shown project joined it to: each key pressed and let go in the window or in
// a view's frame is sent to the runtime once, unless it types text, Studio uses it itself, or nothing of the project hears it.

/** A key as the runtime names one: where it is on the keyboard, and the modifiers held. */
export interface KeyOfTheKeyboard {
  readonly kind: "key";
  readonly code: string;
  readonly ctrl?: true;
  readonly shift?: true;
  readonly alt?: true;
  readonly meta?: true;
}

export interface KeysSentToTheProjectServices {
  /** Whether the project has something joined to the key at `code`, or a person is being asked for one to learn. */
  isHeard(code: string): boolean;
  /** Sends `key` to the project: 1 as it is pressed, 0 as it is let go. */
  send(key: KeyOfTheKeyboard, position: 0 | 1): void;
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

/** The keys held down in one window, each sent once as it is pressed and once as it is let go. */
export class KeysSentToTheProject {
  private readonly codesHeld = new Set<string>();

  constructor(
    private readonly services: KeysSentToTheProjectServices,
    private readonly isTextBeingEditedIn: (target: EventTarget | null) => boolean,
  ) {}

  /** Listens in `keysWindow`, after every listener of Studio's own there, so a key one of them uses is left to it. */
  listenIn(keysWindow: GlobalEventHandlers): void {
    keysWindow.addEventListener("keydown", (event) => this.takeAKeyPressed(event));
    keysWindow.addEventListener("keyup", (event) => this.takeAKeyLetGo(event));
    // The focus going from the window to one of its own frames lets go of nothing.
    keysWindow.addEventListener("blur", () => {
      if (!this.services.hasTheFocus()) this.letGoOfEveryKey();
    });
  }

  /** Lets go of every key held, as when another project is shown, or the window loses the keyboard and never hears the release. */
  letGoOfEveryKey(): void {
    for (const code of [...this.codesHeld]) this.letGoOf(code);
  }

  private takeAKeyPressed(event: KeyboardEvent): void {
    if (this.codesHeld.has(event.code)) {
      // A key held repeats, and the page must not scroll or press a button by it either.
      event.preventDefault();
      return;
    }
    if (event.repeat || event.isComposing || event.defaultPrevented || event.code === "") return;
    if (this.isTextBeingEditedIn(event.target) || !this.services.isHeard(event.code)) return;
    event.preventDefault();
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
    event.preventDefault();
    this.letGoOf(event.code);
  }

  private letGoOf(code: string): void {
    this.codesHeld.delete(code);
    this.services.send({ kind: "key", code }, 0);
  }
}
