/** The file name a display name gives when it has no letter or digit to give one. */
const COMP_DOCUMENT_NAME_WITH_NO_LETTER_OR_DIGIT = "comp";

/** The name a new project's graph document takes from `displayName`, before any number past a name already held: lowercase letters, digits and `_`. */
export function compDocumentNameOfTheDisplayName(displayName: string): string {
  const name = displayName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return name === "" ? COMP_DOCUMENT_NAME_WITH_NO_LETTER_OR_DIGIT : name;
}

/** `name`, or `name-2`, `name-3`, … the first that `isHeld` says nothing holds. */
export function compDocumentNameNumberedPast(name: string, isHeld: (candidateName: string) => boolean): string {
  let number = 1;
  let candidateName = name;
  while (isHeld(candidateName)) {
    number += 1;
    candidateName = `${name}-${number}`;
  }
  return candidateName;
}
