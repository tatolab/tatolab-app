import type { NodePin } from "@tatolab/tato-app-view-sdk/pin_model/node_pins";
import { expect, test } from "vitest";
import { portsInTheirArrays } from "./ports_in_their_arrays";

function aPin(name: string, slot: NodePin["slot"] = null): { pin: Pick<NodePin, "name" | "slot"> } {
  return { pin: { name, slot } };
}

const layer = (slot: number, pin: string) => aPin(`layers_${slot}_${pin}`, { kind: "element", group: "layers", slot, pin });

test("a pin group is one array where its first port is listed, its elements holding their ports", () => {
  const width = aPin("width");
  const rows = portsInTheirArrays([width, layer(0, "picture"), layer(0, "x"), layer(1, "picture"), aPin("height")]);
  expect(rows.map((row) => (row.kind === "port" ? row.listed.pin.name : `${row.group}: ${row.elements.map((element) => element.ports.length).join(",")}`))).toEqual(["width", "layers: 2,1", "height"]);
});

test("a group's count input is off the rows and held as the array's, and a group of no element is still an array", () => {
  const count = aPin("taps", { kind: "count", group: "taps" });
  const tap = aPin("taps_0_gain", { kind: "element", group: "taps", slot: 0, pin: "gain" });
  const masks = aPin("masks", { kind: "count", group: "masks" });
  expect(portsInTheirArrays([count, tap, masks])).toEqual([
    { kind: "array", group: "taps", countInput: count, elements: [{ slot: 0, ports: [tap] }] },
    { kind: "array", group: "masks", countInput: masks, elements: [] },
  ]);
});
