// What Studio does to a pin group's elements: the one graph action that edits them, and the edits an element's menu offers.

import type { PinGroupEdit, StreamGraphAction } from "../studio_readings.js";
import type { GraphAddress } from "./node_inputs.js";

/** What is done to a pin group's elements, each by its index from 0, as the runtime's `edit_pin_group` takes it. */
export type NodeGraphArrayEdit = PinGroupEdit;

/** The `edit_pin_group` action making `edit` to the pin group `group` of the node `nodeId` at `graph`. */
export function editPinGroupAction(graph: GraphAddress, nodeId: string, group: string, edit: NodeGraphArrayEdit): StreamGraphAction {
  return {
    operation: "edit_pin_group",
    stream: graph.stream_asset,
    ...(graph.level.length === 0 ? {} : { level: [...graph.level] }),
    node: nodeId,
    group,
    edit,
  };
}

/** One item of an element's menu: what it is called by, its words, the edit it makes, and whether it cannot be chosen. */
export interface ArrayElementMenuItem {
  readonly name: "remove" | "duplicate" | "move_up" | "move_down";
  readonly words: string;
  readonly edit: NodeGraphArrayEdit;
  readonly disabled: boolean;
}

/**
 * The items of the menu of the element `element` of an array of `elementCount` elements, which holds at most `mostElements`:
 * remove it, duplicate it after itself, and move it up or down one place.
 */
export function arrayElementMenuItems(element: number, elementCount: number, mostElements: number): ArrayElementMenuItem[] {
  return [
    { name: "remove", words: "Remove", edit: { kind: "remove", element }, disabled: false },
    { name: "duplicate", words: "Duplicate", edit: { kind: "duplicate", element }, disabled: elementCount >= mostElements },
    { name: "move_up", words: "Move up", edit: { kind: "move", element, to: element - 1 }, disabled: element === 0 },
    { name: "move_down", words: "Move down", edit: { kind: "move", element, to: element + 1 }, disabled: element >= elementCount - 1 },
  ];
}
