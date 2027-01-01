/** The `<input>` types a person types text into, each with an undo of its own. */
const TEXT_ENTRY_INPUT_TYPES = new Set(["text", "search", "email", "url", "tel", "password", "number"]);

/** The element a key goes to, one in a shadow root included, which hands `target` on as its host. */
export function keyTargetOf(keyEvent: Event): EventTarget | null {
  return keyEvent.composedPath()[0] ?? keyEvent.target;
}

/** Whether `keyEvent` goes to a field taking typed text, whose own undo ⌘Z keeps; checked by shape, since a key in a view's frame comes from that frame's document. */
export function isTextBeingEditedBy(keyEvent: Event): boolean {
  const keyTarget = keyTargetOf(keyEvent);
  if (keyTarget === null || !("tagName" in keyTarget) || typeof keyTarget.tagName !== "string") return false;
  if ("isContentEditable" in keyTarget && keyTarget.isContentEditable === true) return true;
  // The code editor types through an `EditContext` of its element, which is not itself editable.
  if ("editContext" in keyTarget && keyTarget.editContext !== null && keyTarget.editContext !== undefined) return true;
  if (keyTarget.tagName === "TEXTAREA") return true;
  return keyTarget.tagName === "INPUT" && "type" in keyTarget && typeof keyTarget.type === "string" && TEXT_ENTRY_INPUT_TYPES.has(keyTarget.type);
}
