import type { NodePin, NodePinSlot } from "@tatolab/tato-app-view-sdk/pin_model/node_pins";
import { expect, test } from "vitest";
import { portsInTheirArrays } from "./ports_in_their_arrays";

function aPin(name: string, slot: Omit<NodePinSlot, "pin"> & { pin?: string } | null = null): { pin: Pick<NodePin, "name" | "slot"> } {
  return { pin: { name, slot: slot === null ? null : { pin: name.split("_").at(-1) ?? name, ...slot } } };
}

const layer = (slot: number, pin: string, isTheEmptySlot = false) => aPin(`layers_${slot}_${pin}`, { group: "layers", slot, slots: "follow_their_wires", is_the_empty_slot: isTheEmptySlot });

test("a pin group is one array where its first port is listed, its slots its elements, and its empty slot no element", () => {
  const width = aPin("width");
  const rows = portsInTheirArrays([width, layer(0, "picture"), layer(0, "x"), layer(1, "picture"), layer(2, "picture", true), aPin("height")]);
  expect(rows.map((row) => (row.kind === "port" ? row.listed.pin.name : `${row.group}: ${row.elements.map((element) => element.ports.length).join(",")}`))).toEqual(["width", "layers: 2,1", "height"]);
});

test("a group whose count is set takes its count input off the rows and holds it as the array's", () => {
  const count = aPin("taps");
  const tap = aPin("taps_0_gain", { group: "taps", slot: 0, slots: "set_by_the_input_of_the_groups_name", is_the_empty_slot: false });
  const rows = portsInTheirArrays([count, tap]);
  expect(rows).toEqual([{ kind: "array", group: "taps", slots: "set_by_the_input_of_the_groups_name", countInput: count, elements: [{ slot: 0, ports: [tap] }] }]);
});
