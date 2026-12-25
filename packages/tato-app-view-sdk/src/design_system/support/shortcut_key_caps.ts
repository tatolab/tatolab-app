/** The key caps the graph's own shortcuts show, in the words the keyboard they are pressed on uses. */
export interface GraphShortcutKeyCaps {
  collapseIntoASubgraph: string;
  findNodes: string;
  previousMatch: string;
  tidyUp: string;
  deleteTheSelection: string;
}

/** The key caps on the machine whose browser calls itself `userAgent`: a Mac's symbols, or the words Linux and Windows keyboards print. */
export function graphShortcutKeyCapsOn(userAgent: string): GraphShortcutKeyCaps {
  return userAgent.includes("Macintosh")
    ? { collapseIntoASubgraph: "⇧⌘G", findNodes: "⌘F", previousMatch: "⇧↵", tidyUp: "⇧T", deleteTheSelection: "⌫" }
    : { collapseIntoASubgraph: "Ctrl Shift G", findNodes: "Ctrl F", previousMatch: "Shift ↵", tidyUp: "Shift T", deleteTheSelection: "Del" };
}

/** The key caps on this machine. */
export const GRAPH_SHORTCUT_KEY_CAPS: GraphShortcutKeyCaps = graphShortcutKeyCapsOn(navigator.userAgent);
