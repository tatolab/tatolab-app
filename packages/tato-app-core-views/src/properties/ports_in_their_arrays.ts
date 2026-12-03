// How Properties lays a node's ports out: each port of no pin group as its own row, and each pin group as one array whose
// elements hold the ports of its slots.

import { elementSlotOfThePin, type NodePin } from "@tatolab/tato-app-view-sdk/pin_model/node_pins";

/** One element of a pin group's array: the element's index and its ports, in the order they are listed. */
export interface ElementOfAnArray<Listed> {
  readonly slot: number;
  readonly ports: readonly Listed[];
}

/** One row of a section of ports: a port of no pin group, or a pin group's array of the elements it holds and its count input. */
export type PortOrArrayListed<Listed> =
  | { readonly kind: "port"; readonly listed: Listed }
  | { readonly kind: "array"; readonly group: string; readonly elements: readonly ElementOfAnArray<Listed>[]; readonly countInput: Listed | null };

/**
 * The rows of a section of ports, in the order the ports are listed, each pin group drawn once where its first port is listed,
 * with the ports of each of its elements as one element. A group's count input, the input named after it, is off the rows, since
 * the array's own row names its count, so a group of no element is still drawn.
 */
export function portsInTheirArrays<Listed extends { readonly pin: Pick<NodePin, "name" | "slot"> }>(listed: readonly Listed[]): PortOrArrayListed<Listed>[] {
  const rows: PortOrArrayListed<Listed>[] = [];
  for (const entry of listed) {
    const group = entry.pin.slot?.group ?? null;
    if (group === null) {
      rows.push({ kind: "port", listed: entry });
      continue;
    }
    if (rows.some((row) => row.kind === "array" && row.group === group)) continue;
    const ofTheGroup = listed.filter((other) => other.pin.slot?.group === group);
    const elements = new Map<number, Listed[]>();
    for (const port of ofTheGroup) {
      const slot = elementSlotOfThePin(port.pin);
      if (slot !== null) elements.set(slot.slot, [...(elements.get(slot.slot) ?? []), port]);
    }
    rows.push({
      kind: "array",
      group,
      countInput: ofTheGroup.find((port) => port.pin.slot?.kind === "count") ?? null,
      elements: [...elements.entries()].sort(([slotA], [slotB]) => slotA - slotB).map(([slot, ports]) => ({ slot, ports })),
    });
  }
  return rows;
}
