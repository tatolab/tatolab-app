/** The `<input>` types a person types text into, each with an undo of its own. */
const TEXT_ENTRY_INPUT_TYPES = new Set(["text", "search", "email", "url", "tel", "password", "number"]);

/** Whether `keyTarget` is a field taking typed text, whose own undo ⌘Z keeps; checked by shape, since a key in a view's frame comes from that frame's document. */
export function isTextBeingEditedIn(keyTarget: EventTarget | null): boolean {
  if (keyTarget === null || !("tagName" in keyTarget) || typeof keyTarget.tagName !== "string") return false;
  if ("isContentEditable" in keyTarget && keyTarget.isContentEditable === true) return true;
  if (keyTarget.tagName === "TEXTAREA") return true;
  return keyTarget.tagName === "INPUT" && "type" in keyTarget && typeof keyTarget.type === "string" && TEXT_ENTRY_INPUT_TYPES.has(keyTarget.type);
}
