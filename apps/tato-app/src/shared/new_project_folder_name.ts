// What the New project sheet and the main process both hold a new project's name to: it becomes
// the project's folder, so it must be one folder name on macOS, Linux and Windows alike, wherever the
// project is opened next.

/** The name the New project sheet suggests, numbered from 2 where a folder already holds it. */
export const UNTITLED_PROJECT_NAME = "Untitled project";

/** The characters Windows takes in no folder name, beside the `/` no system does; control characters are refused with them. */
const CHARACTER_WINDOWS_REFUSES = /[<>:"\\|?*\u0001-\u001f]/;

/** The names Windows keeps for devices, whatever follows a dot after them. */
const DEVICE_NAME_WINDOWS_KEEPS = /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\..*)?$/i;

/** The longest folder name APFS and ext4 both take, in bytes. */
const LONGEST_FOLDER_NAME_BYTES = 255;

/** Why `name` cannot be a new project's folder name, or `null` when it can. */
export function newProjectFolderNameRefusal(name: string): string | null {
  const trimmedName = name.trim();
  if (trimmedName === "") return "Give the project a name.";
  if (trimmedName.includes("/")) return "A project's name can't hold a /.";
  if (trimmedName.includes("\0")) return "A project's name can't hold a null character.";
  const refusedCharacter = CHARACTER_WINDOWS_REFUSES.exec(trimmedName)?.[0];
  if (refusedCharacter !== undefined) return refusedCharacter < " " ? "A project's name can't hold a control character." : `A project's name can't hold a ${refusedCharacter}, which Windows refuses.`;
  if (trimmedName === "." || trimmedName === "..") return "A project's name can't be . or ..";
  if (trimmedName.startsWith(".")) return "A project's name can't start with a dot, which hides its folder.";
  if (trimmedName.endsWith(".")) return "A project's name can't end with a dot, which Windows drops.";
  if (DEVICE_NAME_WINDOWS_KEEPS.test(trimmedName)) return `A project can't be named ${trimmedName}, which Windows keeps for a device.`;
  if (new TextEncoder().encode(trimmedName).length > LONGEST_FOLDER_NAME_BYTES) return "That name is too long for a folder.";
  return null;
}

/** `name`, an archive's or a sample's own, made a name a new project can take, with a space for each character Windows refuses; `null` when none is left. */
export function newProjectFolderNameSuggestedBy(name: string): string | null {
  const suggestedName = name
    .replace(/[<>:"/\\|?*\0-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[. ]+|[. ]+$/g, "");
  return newProjectFolderNameRefusal(suggestedName) === null ? suggestedName : null;
}

/** `name` with `number` after it: `name` itself, then `name 2`, `name 3`, …. */
export function projectNameNumbered(name: string, number: number): string {
  return number <= 1 ? name : `${name} ${number}`;
}

/** The suggested name with `number` after it: `Untitled project`, then `Untitled project 2`, `3`, …. */
export function untitledProjectNameNumbered(number: number): string {
  return projectNameNumbered(UNTITLED_PROJECT_NAME, number);
}
