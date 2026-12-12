import { describe, expect, it } from "vitest";
import type { TatolabViewManifest } from "@tatolab/tato-app-view-sdk";
import type { JsonValue } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { StreamGraphNode, StreamGraph } from "./studio_view_contract";
import { inputValuesReadNow, nodeShownByTheArea, nodesOfTheStudioViewType, settingsTheViewNodeHolds, studioViewInputWiring, studioViewNodeAddressOf } from "./studio_view_node_wiring";
import { aGraphLink, aGraphNode, aGraphPort, aStreamGraph } from "@tatolab/tato-app-view-sdk/stream_graph_builders";

function graphNode(name: string, type: string, inputValues: StreamGraphNode["input_values"], outputs: StreamGraphNode["ports"]["outputs"]): StreamGraphNode {
  return aGraphNode(name, { id: `id-${name}`, type, kind: "process", input_values: inputValues, outputs, components: { state: "Running" } });
}

const DECK = graphNode("djdeck", "acme-dj:deck", { level: 0.5 }, []);
const GRAPH: StreamGraph = aStreamGraph(
  [graphNode("player", "acme_dj:Player", {}, [aGraphPort("audio")]), graphNode("camera", "tatolab.sdk:Camera", {}, [aGraphPort("video", { pin_type: { type: "texture" }, flow: "stream" })]), DECK, graphNode("otherview", "acme-stage:rig", {}, [])],
  [
    aGraphLink("L1", ["player", "audio"], ["djdeck", "deck_a"]),
    aGraphLink("L2", ["camera", "video"], ["djdeck", "deck_b"]),
    aGraphLink("L3", ["lobby-a1b2c3/player", "audio"], ["djdeck", "booth"]),
  ],
  { project_id: "set" },
);

describe("a view node's wiring", () => {
  it("finds the nodes of a view type by their type, the view type itself", () => {
    expect(nodesOfTheStudioViewType(GRAPH, "acme-dj:deck").map((node) => node.name)).toEqual(["djdeck"]);
    expect(nodesOfTheStudioViewType(GRAPH, "acme-dj:mixer")).toEqual([]);
  });

  it("reads each input from whatever output is linked into it, which the runtime judged by the two pins' types, and says why an input reads nothing", () => {
    expect(
      studioViewInputWiring("set", GRAPH, DECK, [{ name: "deck_a" }, { name: "deck_b" }, { name: "booth" }, { name: "cue" }]),
    ).toEqual({
      deck_a: { kind: "wired", target: { stream: "set", node_id: "id-player", port: "audio" }, wired_from_words: "player › audio" },
      deck_b: { kind: "wired", target: { stream: "set", node_id: "id-camera", port: "video" }, wired_from_words: "camera › video" },
      booth: { kind: "unwired", because: "booth is wired from lobby-a1b2c3/player, in another stream, which Studio does not read." },
      cue: { kind: "unwired", because: "Nothing is wired into cue." },
    });
  });

  it("sets a value on the node's inputs at the stream's own level of the window's project, and says why not while the project or the stream asset is unknown", () => {
    const unnamedDeck = graphNode("deck", "acme-dj:deck", {}, []);
    expect(studioViewNodeAddressOf("/set", { ...GRAPH, asset: "s-uuid" }, DECK, "Set")).toEqual({ kind: "addressed", graph: { project_folder: "/set", stream_asset: "s-uuid", level: [] }, node_id: "id-djdeck" });
    expect(studioViewNodeAddressOf("/set", GRAPH, unnamedDeck, "Set")).toEqual({ kind: "not_addressed", because: "The runtime's graph of Set names no stream asset, so nothing is set on its Deck node." });
    expect(studioViewNodeAddressOf(null, { ...GRAPH, asset: "s-uuid" }, DECK, "Set")).toEqual({ kind: "not_addressed", because: "No project is open in this window, so nothing is set on the djdeck node in Set." });
  });
});

describe("the node a node view's area shows", () => {
  const nodes = [{ id: "first" }, { id: "second" }];

  it("is the one the area keeps, or the first when it keeps none or that node is gone", () => {
    expect(nodeShownByTheArea(nodes, "second")).toEqual({ id: "second" });
    expect(nodeShownByTheArea(nodes, null)).toEqual({ id: "first" });
    expect(nodeShownByTheArea(nodes, "removed")).toEqual({ id: "first" });
    expect(nodeShownByTheArea([], null)).toBeNull();
  });
});

describe("the settings a view node holds", () => {
  const PREVIEW_SETTINGS: Pick<TatolabViewManifest, "settings"> = { settings: { type: "object", properties: { fit: { type: "string", default: "fit" }, safe_areas: { type: "boolean", default: false } } } };
  const valueOf = (nodeId: string, input: string, value: JsonValue, level: string[] = [], member: string | null = null) => ({ level, node_id: nodeId, input, member, value_read: { value, comes_from: null } });

  it("reads a setting the runtime announced since the graph was read over the graph's own value", () => {
    let held = inputValuesReadNow(new Map(), { kind: "values", stream_asset: "streams/main.json", values: [valueOf("preview-id", "fit", "fit"), valueOf("other-id", "fit", "fit"), valueOf("preview-id", "fit", "actual_size", ["subgraph-id"])] });
    held = inputValuesReadNow(held, { kind: "changed", stream_asset: "streams/main.json", change: valueOf("preview-id", "fit", "actual_size") });
    held = inputValuesReadNow(held, { kind: "changed", stream_asset: "streams/main.json", change: valueOf("preview-id", "safe_areas", true) });
    expect(settingsTheViewNodeHolds(PREVIEW_SETTINGS, { input_values: { fit: "fit", safe_areas: false } }, held.get("preview-id"))).toEqual({ fit: "actual_size", safe_areas: true });
    expect(held.get("other-id")?.get("fit")).toBe("fit");
  });

  it("keeps the graph's value where the runtime announced none, and every value anew on a whole reading", () => {
    const held = inputValuesReadNow(new Map([["preview-id", new Map([["fit", "actual_size"]])]]), { kind: "values", stream_asset: null, values: [] });
    expect(settingsTheViewNodeHolds(PREVIEW_SETTINGS, { input_values: { fit: "fit" } }, held.get("preview-id"))).toEqual({ fit: "fit" });
  });
});
