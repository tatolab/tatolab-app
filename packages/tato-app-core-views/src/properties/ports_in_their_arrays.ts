// How Properties lays a node's ports out: each port of no pin group as its own row, and each pin group as one array whose
// elements hold the ports of its slots.

import type { NodePin, NodePinSlot } from "@tatolab/tato-app-view-sdk/pin_model/node_pins";

/** One element of a pin group's array: the slot's index and the ports of the slot, in the order they are listed. */
export interface ElementOfAnArray<Listed> {
  readonly slot: number;
  readonly ports: readonly Listed[];
}

/** One row of a section of ports: a port of no pin group, or a pin group's array of the elements it holds. */
export type PortOrArrayListed<Listed> =
  | { readonly kind: "port"; readonly listed: Listed }
  | { readonly kind: "array"; readonly group: string; readonly slots: NodePinSlot["slots"]; readonly elements: readonly ElementOfAnArray<Listed>[]; readonly countInput: Listed | null };

/**
 * The rows of a section of ports, in the order the ports are listed, each pin group drawn once where its first port is listed,
 * with the ports of each of its slots as one element. The empty slot a group that follows its wires keeps last holds no element,
 * since nothing is wired to it yet. A group whose count is set takes its count input, the port named after the group, off the
 * rows, since the array's own row names its count.
 */
export function portsInTheirArrays<Listed extends { readonly pin: Pick<NodePin, "name" | "slot"> }>(listed: readonly Listed[]): PortOrArrayListed<Listed>[] {
  const slotsOfEachGroup = new Map(listed.flatMap(({ pin }) => (pin.slot === null ? [] : [[pin.slot.group, pin.slot.slots] as const])));
  const groupOf = ({ pin }: Listed): string | null => pin.slot?.group ?? (slotsOfEachGroup.get(pin.name) === "set_by_the_input_of_the_groups_name" ? pin.name : null);
  const rows: PortOrArrayListed<Listed>[] = [];
  for (const entry of listed) {
    const group = groupOf(entry);
    if (group === null) {
      rows.push({ kind: "port", listed: entry });
      continue;
    }
    if (rows.some((row) => row.kind === "array" && row.group === group)) continue;
    const ofTheGroup = listed.filter((other) => groupOf(other) === group);
    const elements = new Map<number, Listed[]>();
    for (const port of ofTheGroup) {
      const slot = port.pin.slot;
      if (slot === null || slot.is_the_empty_slot) continue;
      elements.set(slot.slot, [...(elements.get(slot.slot) ?? []), port]);
    }
    rows.push({
      kind: "array",
      group,
      slots: slotsOfEachGroup.get(group) ?? "follow_their_wires",
      countInput: ofTheGroup.find((port) => port.pin.slot === null) ?? null,
      elements: [...elements.entries()].sort(([slotA], [slotB]) => slotA - slotB).map(([slot, ports]) => ({ slot, ports })),
    });
  }
  return rows;
}
