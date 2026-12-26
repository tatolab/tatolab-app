import { aCompGraph, aGraphLink, aGraphNode, aGraphPort } from "@tatolab/tato-app-view-sdk/comp_graph_builders";
import type { JsonValue } from "@tatolab/tato-app-view-sdk/studio_readings";
import { expect, test } from "vitest";
import { placementEditedOf } from "./placement_edited";

const ADDRESS = { project_folder: "/projects/set", comp_asset: "asset", level: [] };
const PLACEMENT = { pivot: [0, 0, 0], axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] } as const;
const ROOM = aGraphNode("room", {
  outputs: [aGraphPort("stage")],
  components: { contents: ["/World/Lamp", "/World/Desk"].map((path) => ({ path, kind: "Mesh", properties: { translate: [0, 0, 0], rotate: [0, 0, 0], scale: [1, 1, 1] } })) },
});

/** What drives the prim `path` of a room whose lamp the Model `lamp` drives, its Place at holding `placedAt`, and wired from `head` where `isWired`. */
function whatDrives(path: string, placedAt: JsonValue, isWired = false): string | null | undefined {
  const lamp = aGraphNode("lamp", { inputs: [aGraphPort("scene"), aGraphPort("shape"), aGraphPort("part", { value: "/World/Lamp" }), aGraphPort("place_at", { value: placedAt })], outputs: [aGraphPort("stage")] });
  const head = aGraphNode("head", { outputs: [aGraphPort("place")] });
  const graph = aCompGraph([ROOM, lamp, head], [aGraphLink("1", ["room", "stage"], ["lamp", "scene"]), ...(isWired ? [aGraphLink("2", ["head", "place"], ["lamp", "place_at"])] : [])]);
  return placementEditedOf(graph, ADDRESS, ROOM, [], path, PLACEMENT)?.drivenBy("move");
}

test("a part whose Model has a Place at says what places it, and is dragged as any other object where it has none", () => {
  expect(whatDrives("/World/Lamp", null, true)).toMatch(/^Driven by head.* › place$/);
  expect(whatDrives("/World/Lamp", [1, 0, 0, 2, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])).toMatch(/^Driven by lamp.* › place_at$/);
  expect(whatDrives("/World/Lamp", null)).toBeNull();
  expect(whatDrives("/World/Desk", null, true)).toBeNull();
});
