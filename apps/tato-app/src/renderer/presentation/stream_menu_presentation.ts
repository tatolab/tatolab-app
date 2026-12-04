import type { ConfirmationQuestion } from "@tatolab/tato-app-view-sdk/design_system/confirmation_dialog";
import type { JsonValue } from "@tatolab/tato-app-view-sdk/studio_readings";

/** The words of a dialog that asks for one thing's name: its title and what it does, the button that names the thing and what it says while the runtime does, and the lead of a refusal. */
export interface NameFormDialogWords {
  title: string;
  description: string;
  actionWords: string;
  pendingWords: string;
  refusalLead: string;
}

/** Why `displayName` cannot be a stream's name, before the runtime is asked, or `null` when it can; the runtime refuses a name that shows nothing. */
export function streamDisplayNameRefusal(displayName: string): string | null {
  return displayName.trim() === "" ? "Give the stream a name." : null;
}

/** Why `name` cannot be a node's name, before the runtime is asked, or `null` when it can; the runtime refuses a name that shows nothing. */
export function nodeNameRefusal(name: string): string | null {
  return name.trim() === "" ? "Give the node a name." : null;
}

/** The words of Project › Node › Rename node…'s form. */
export const RENAME_NODE_FORM_WORDS: NameFormDialogWords = { title: "Rename node", description: "Choose a new name for this node.", actionWords: "Rename", pendingWords: "Renaming…", refusalLead: "The node wasn't renamed:" };

/** The title of the notice saying why Project › Node renamed or deleted nothing. */
export const NODE_NOT_CHANGED_TITLE = "The node wasn't changed";

/** Project › Node › Delete node…'s question, naming the node by `nodeTitle`, as its card shows it. */
export function nodeDeletionQuestion(nodeTitle: string): ConfirmationQuestion {
  return { title: `Delete “${nodeTitle}”?`, explanation: "This removes the node and its links from the stream. You can undo it with Edit › Undo.", confirmWords: "Delete" };
}

/** Why Rename node… or Delete node… asked nothing: the node `node` is no longer in the graph of the stream `displayName` names, or the graph did not read. */
export function nodeNoLongerInTheGraphWords(node: string, displayName: string, graphNotReadBecause: string | null): string {
  return graphNotReadBecause === null ? `${node} is no longer in ${displayName}'s graph.` : `${displayName}'s graph did not read, so ${node} was left as it is: ${graphNotReadBecause}`;
}

/** The name a node took from a `rename_node` the runtime applied: the `to` of the applied operation naming `nodeId`, since the runtime casts the name it is given, or `askedName` when no applied operation says. */
export function nameTheRenamedNodeTook(appliedOperations: readonly JsonValue[], nodeId: string, askedName: string): string {
  for (const operation of appliedOperations) {
    if (typeof operation !== "object" || operation === null || Array.isArray(operation)) continue;
    const to = operation["to"];
    if (operation["operation"] === "rename_node" && operation["node"] === nodeId && typeof to === "string") return to;
  }
  return askedName;
}
