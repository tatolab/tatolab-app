/** Why `displayName` cannot be a stream's name, before the runtime is asked, or `null` when it can; the runtime refuses a name that shows nothing. */
export function streamDisplayNameRefusal(displayName: string): string | null {
  return displayName.trim() === "" ? "Give the stream a name." : null;
}

/** Why `name` cannot be a node's name, before the runtime is asked, or `null` when it can; the runtime refuses a name that shows nothing. */
export function nodeNameRefusal(name: string): string | null {
  return name.trim() === "" ? "Give the node a name." : null;
}
