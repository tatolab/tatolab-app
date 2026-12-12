import { describe, expect, it } from "vitest";
import type { ListedStream, OpenProject, StreamCondition, StreamGraphNode, StreamGraphNodeKind, StreamGraphReading, StudioSelection } from "@tatolab/tato-app-view-sdk/studio_readings";
import { aGraphNode, aStreamGraph } from "@tatolab/tato-app-view-sdk/stream_graph_builders";
import { closedOutlinerRowIdsAbove, doTheNodesHideTheirPins, groupOfTheSelectedNodes, nodesTheRowActsOn, outlinerNodeEdits, outlinerRowIdsOfTheSelection, outlinerTreeOfTheProject, selectionAfterTheOutlinerPick, streamsTheOutlinerShows, type OutlinerFilter } from "./outliner_tree_of_the_project";

const HALL_OF_LIGHT_PROJECT = "6f1c2a52-8f0e-4d55-9a57-1f1b8f6f0a11";

const PROJECT: OpenProject = {
  project: { folder: "/w/studio", project: "0b6f3c1e-2d4a-4e8b-9c7d-5a1f8e3b6d20", name: "studio" },
  imports: [
    {
      project: HALL_OF_LIGHT_PROJECT,
      name: "hall-of-light",
      folder: "hall-of-light",
      copied_from: "/home/sam/sources/hall-of-light",
      source: { kind: "folder", project: { folder: "/w/studio/imports/hall-of-light", project: HALL_OF_LIGHT_PROJECT, name: "hall-of-light" } },
    },
    {
      project: "e7c41a90-3b2d-4f5e-8a6c-9d0b1f2e3a47",
      name: "broken",
      folder: "broken",
      copied_from: "/home/sam/sources/broken",
      source: { kind: "folder_unreadable", folder: "/w/studio/imports/broken", refusal: "list_assets failed: /w/studio/imports/broken holds no project: it has no tatolab-project.json" },
    },
  ],
  imports_not_listed_because: null,
};

function listedStream(projectFolder: string, displayName: string): ListedStream {
  return {
    stream: `${displayName}-id`, project_id: `${displayName}-id`,
    display_name: displayName,
    location: { project_directory: projectFolder, project: "0d4c4e2a-6f1b-4a57-9d0e-3b2f8c1a7e55", stream_asset: "7a9e1c3b-2d4f-4e6a-8b1c-5f3e9d2a4c68" },
    state: "running",
    node_count: 2,
    failed_because: null,
    capture_devices_whose_access_was_never_asked_for: [], time_held: false, condition: null,
    action: null,
    step: null,
  };
}

function graphNode(name: string, type: string, group: string | null, failedBecause: string | null = null, kind: StreamGraphNodeKind | null = "process"): StreamGraphNode {
  return aGraphNode(name, {
    id: `${name}-uuid`,
    type,
    kind,
    studio: { contract: 1, group },
    components: { state: failedBecause === null ? "Running" : "Error", failed_because: failedBecause },
  });
}

/** `node` with `components` set beside the ones it holds. */
function withComponents(node: StreamGraphNode, components: Partial<StreamGraphNode["components"]>): StreamGraphNode {
  return { ...node, components: { ...node.components, ...components } };
}

const INPUTS_GROUP = "9b1e4c2a-1111-4d55-9a57-1f1b8f6f0a11";
const LOOK_GROUP = "9b1e4c2a-2222-4d55-9a57-1f1b8f6f0a11";

const LOBBY_WALL_GRAPH: StreamGraphReading = {
  kind: "read",
  graph: aStreamGraph(
    [
      graphNode("camerasource", "tatolab.sdk:CameraSource", INPUTS_GROUP),
      graphNode("Halftone", "lens.nodes:HalftoneLensEffect", LOOK_GROUP, "the shader did not compile", "shader"),
      graphNode("display", "tatolab.sdk:Display", null, null, "function"),
      graphNode("stray", "tatolab.sdk:Display", "a-group-the-graph-no-longer-has", null, null),
    ],
    [],
    {
      project_id: "lobby_wall-id",
      asset: "7a9e1c3b-2d4f-4e6a-8b1c-5f3e9d2a4c68",
      groups: [
        { id: INPUTS_GROUP, title: "Inputs" },
        { id: LOOK_GROUP, title: "The look" },
      ],
    },
  ),
};

function tree(streams: ListedStream[], graphs: Record<string, StreamGraphReading>, openStream: string | null, expansion: Record<string, boolean> = {}, searchWords = "", filter?: OutlinerFilter): string[] {
  return outlinerTreeOfTheProject(PROJECT, { kind: "listed", streams }, graphs, openStream, expansion, searchWords, filter).map(
    ({ row }) => `${"  ".repeat(row.depth)}${row.label}${row.kindMark === undefined ? "" : ` · ${row.kindMark.look}`} ${row.expansion}`,
  );
}

describe("what a node holds, under its row", () => {
  const streams = [listedStream("/w/studio", "lobby_wall")];
  const scene = (contents: StreamGraphNode["components"]["contents"]): Record<string, StreamGraphReading> => ({
    "lobby_wall-id": { kind: "read", graph: aStreamGraph([withComponents(graphNode("Room", "tatolab.scene:Scene", null), { contents })], [], { asset: "lobby_wall-id" }) },
  });
  const ROOM_PRIMS: StreamGraphNode["components"]["contents"] = [
    { path: "/World", kind: "Xform", properties: {} },
    { path: "/World/Chair", kind: "Mesh", properties: { translate: [1, 0, 0] } },
    { path: "/World/Lamp", kind: "Xform", properties: {} },
    { path: "/World/Lamp/Bulb", kind: "Sphere", properties: {} },
    { path: "/Looks", kind: "Scope", properties: {} },
  ];

  it("lists a scene's prims in the scene's own hierarchy, named by the last part of their paths, once its row is opened", () => {
    expect(tree(streams, scene(ROOM_PRIMS), "lobby_wall-id", { "node:lobby_wall-id/Room": true, "contents:lobby_wall-id/Room/World": true, "contents:lobby_wall-id/Room/World/Lamp": true })).toEqual([
      "lobby_wall expanded",
      "  Room · process expanded",
      "    World expanded",
      "      Chair leaf",
      "      Lamp expanded",
      "        Bulb leaf",
      "    Looks leaf",
    ]);
  });

  it("is closed by default, the node's row and each row under it alike", () => {
    expect(tree(streams, scene(ROOM_PRIMS), "lobby_wall-id")).toEqual(["lobby_wall expanded", "  Room · process collapsed"]);
    expect(tree(streams, scene(ROOM_PRIMS), "lobby_wall-id", { "node:lobby_wall-id/Room": true })).toEqual([
      "lobby_wall expanded",
      "  Room · process expanded",
      "    World collapsed",
      "    Looks leaf",
    ]);
  });

  it("follows what the node last reported: a renamed prim keeps its parent's place, a removed one and the rows under it go", () => {
    const opened = { "node:lobby_wall-id/Room": true, "contents:lobby_wall-id/Room/World": true };
    const renamedAndRemoved: StreamGraphNode["components"]["contents"] = [
      { path: "/World", kind: "Xform", properties: {} },
      { path: "/World/Armchair", kind: "Mesh", properties: {} },
    ];
    expect(tree(streams, scene(renamedAndRemoved), "lobby_wall-id", opened)).toEqual(["lobby_wall expanded", "  Room · process expanded", "    World expanded", "      Armchair leaf"]);
  });

  it("keeps a row whose parent the node did not report at the top, leaves out a row of no name, a repeated path or an editor view, and shows a node that reports nothing as a leaf", () => {
    expect(tree(streams, scene([{ path: "/World/Chair/", kind: "Mesh", properties: {} }]), "lobby_wall-id", { "node:lobby_wall-id/Room": true })).toEqual([
      "lobby_wall expanded",
      "  Room · process expanded",
      "    Chair leaf",
    ]);
    expect(
      tree(streams, scene([{ path: "/", kind: "Xform", properties: {} }, { path: "/World", kind: "Xform", properties: {} }, { path: "/World/", kind: "Mesh", properties: {} }]), "lobby_wall-id", { "node:lobby_wall-id/Room": true }),
    ).toEqual(["lobby_wall expanded", "  Room · process expanded", "    World leaf"]);
    expect(tree(streams, scene(undefined), "lobby_wall-id")).toEqual(["lobby_wall expanded", "  Room · process leaf"]);
    expect(tree(streams, scene([{ path: "/EditorView", kind: "EditorView", properties: { width: 640 } }]), "lobby_wall-id")).toEqual(["lobby_wall expanded", "  Room · process leaf"]);
    expect(tree(streams, scene([]), "lobby_wall-id")).toEqual(["lobby_wall expanded", "  Room · process leaf"]);
  });

  it("names the closed rows above a prim, top first, which open to show it, and none while the node has not reported the prim", () => {
    const listed = { kind: "listed", streams } as const;
    const bulb = "contents:lobby_wall-id/Room/World/Lamp/Bulb";
    expect(closedOutlinerRowIdsAbove(PROJECT, listed, scene(ROOM_PRIMS), "lobby_wall-id", {}, bulb)).toEqual(["node:lobby_wall-id/Room", "contents:lobby_wall-id/Room/World", "contents:lobby_wall-id/Room/World/Lamp"]);
    expect(closedOutlinerRowIdsAbove(PROJECT, listed, scene(ROOM_PRIMS), "lobby_wall-id", { "node:lobby_wall-id/Room": true, "contents:lobby_wall-id/Room/World": true }, bulb)).toEqual(["contents:lobby_wall-id/Room/World/Lamp"]);
    expect(closedOutlinerRowIdsAbove(PROJECT, listed, scene(ROOM_PRIMS), null, {}, "contents:lobby_wall-id/Room/World")).toEqual(["stream:lobby_wall-id", "node:lobby_wall-id/Room"]);
    expect(closedOutlinerRowIdsAbove(PROJECT, listed, scene(ROOM_PRIMS), "lobby_wall-id", {}, "node:lobby_wall-id/Room")).toEqual([]);
    expect(closedOutlinerRowIdsAbove(PROJECT, listed, scene(ROOM_PRIMS), "lobby_wall-id", {}, "contents:lobby_wall-id/Room/World/Sofa")).toBeNull();
  });

  it("is found by a search for a prim's name, with the rows above it open", () => {
    expect(tree(streams, scene(ROOM_PRIMS), null, {}, "bulb")).toEqual(["lobby_wall expanded", "  Room · process expanded", "    World expanded", "      Lamp expanded", "        Bulb leaf"]);
  });

  it("selects a prim by its node and path when its row is picked, shows that row selected, and keeps the prim's rows under the node a filter lists", () => {
    const rows = outlinerTreeOfTheProject(PROJECT, { kind: "listed", streams }, scene(ROOM_PRIMS), "lobby_wall-id", { "node:lobby_wall-id/Room": true });
    expect(rows.filter(({ row }) => row.icon === "node_contents_row").map(({ meaning }) => meaning)).toEqual([
      { kind: "node_contents_row", stream: "lobby_wall-id", node: "Room", path: "/World" },
      { kind: "node_contents_row", stream: "lobby_wall-id", node: "Room", path: "/Looks" },
    ]);
    expect(outlinerRowIdsOfTheSelection({ kind: "node_contents_row", stream: "lobby_wall-id", node: "Room", path: "/World/Chair" })).toEqual({
      picked_last: "contents:lobby_wall-id/Room/World/Chair",
      all: new Set(["contents:lobby_wall-id/Room/World/Chair"]),
    });
    expect(tree(streams, scene(ROOM_PRIMS), null, { "node:lobby_wall-id/Room": true }, "", { kinds: new Set(["process"]) })).toEqual([
      "lobby_wall expanded",
      "  Room · process expanded",
      "    World collapsed",
      "    Looks leaf",
    ]);
  });
});

describe("searching the outliner", () => {
  const streams = [listedStream("/w/studio", "lobby_wall"), listedStream("/w/studio", "door")];

  it("keeps the rows whose name matches, ignoring case, with the rows above them open, marked with the search", () => {
    expect(tree(streams, { "lobby_wall-id": LOBBY_WALL_GRAPH }, null, { "lobby_wall-id": false }, "HALF")).toEqual(["lobby_wall expanded", "  The look expanded", "    Halftone · shader leaf"]);
    expect(tree(streams, { "lobby_wall-id": LOBBY_WALL_GRAPH }, null, {}, "display")).toEqual(["lobby_wall expanded", "  Display · function leaf", "  stray · unknown leaf"]);
    const rows = outlinerTreeOfTheProject(PROJECT, { kind: "listed", streams }, { "lobby_wall-id": LOBBY_WALL_GRAPH }, null, {}, "half");
    expect(rows.every(({ row }) => row.searchWords === "half")).toBe(true);
  });

  it("finds a node by its kind or its type, though its row shows neither", () => {
    expect(tree(streams, { "lobby_wall-id": LOBBY_WALL_GRAPH }, null, {}, "shader")).toEqual(["lobby_wall expanded", "  The look expanded", "    Halftone · shader leaf"]);
    expect(tree(streams, { "lobby_wall-id": LOBBY_WALL_GRAPH }, null, {}, "function node")).toEqual(["lobby_wall expanded", "  Display · function leaf"]);
    expect(tree(streams, { "lobby_wall-id": LOBBY_WALL_GRAPH }, null, {}, "HalftoneLens")).toEqual(["lobby_wall expanded", "  The look expanded", "    Halftone · shader leaf"]);
    const halftone = outlinerTreeOfTheProject(PROJECT, { kind: "listed", streams }, { "lobby_wall-id": LOBBY_WALL_GRAPH }, null, {}, "shader").find(({ row }) => row.label === "Halftone");
    expect(halftone?.row.aside).toBeUndefined();
  });

  it("keeps a stream whose name matches, and nothing when no row does", () => {
    expect(tree(streams, {}, null, {}, "door")).toEqual(["door leaf"]);
    expect(tree(streams, { "lobby_wall-id": LOBBY_WALL_GRAPH }, null, {}, "zzz")).toEqual([]);
  });

  it("shows the whole tree again for a blank search", () => {
    expect(tree(streams, { "lobby_wall-id": LOBBY_WALL_GRAPH }, "lobby_wall-id", {}, "  ")).toEqual(tree(streams, { "lobby_wall-id": LOBBY_WALL_GRAPH }, "lobby_wall-id"));
  });
});

describe("filtering the outliner by kind", () => {
  const streams = [listedStream("/w/studio", "lobby_wall"), listedStream("/w/studio", "door")];

  it("keeps the nodes of the kinds chosen, with the rows above them open, and every row while none is chosen", () => {
    expect(tree(streams, { "lobby_wall-id": LOBBY_WALL_GRAPH }, null, {}, "", { kinds: new Set(["shader", "function"]) })).toEqual([
      "lobby_wall expanded",
      "  The look expanded",
      "    Halftone · shader leaf",
      "  Display · function leaf",
    ]);
    expect(tree(streams, { "lobby_wall-id": LOBBY_WALL_GRAPH }, null, {}, "disp", { kinds: new Set(["shader"]) })).toEqual([]);
    expect(tree(streams, { "lobby_wall-id": LOBBY_WALL_GRAPH }, "lobby_wall-id", {}, "", { kinds: new Set() })).toEqual(tree(streams, { "lobby_wall-id": LOBBY_WALL_GRAPH }, "lobby_wall-id"));
  });
});

describe("the outliner's tree", () => {
  it("heads one section per stream of the project, each holding only its own groups and nodes", () => {
    const doorGraph: StreamGraphReading = { kind: "read", graph: aStreamGraph([graphNode("doorbell", "tatolab.sdk:CameraSource", null)], [], { asset: "door-id" }) };
    const rows = outlinerTreeOfTheProject(
      PROJECT,
      { kind: "listed", streams: [listedStream("/w/studio", "lobby_wall"), listedStream("/w/studio", "door")] },
      { "lobby_wall-id": LOBBY_WALL_GRAPH, "door-id": doorGraph },
      null,
      { "stream:lobby_wall-id": true, "stream:door-id": true },
    );
    const sections = rows.reduce<{ heading: string; streamsOfItsNodes: string[] }[]>((sectionsSoFar, { row, meaning }) => {
      if (row.isSection === true) return [...sectionsSoFar, { heading: row.label, streamsOfItsNodes: [] }];
      if (meaning.kind === "node") sectionsSoFar.at(-1)?.streamsOfItsNodes.push(meaning.stream);
      return sectionsSoFar;
    }, []);
    expect(sections).toEqual([
      { heading: "lobby_wall", streamsOfItsNodes: ["lobby_wall-id", "lobby_wall-id", "lobby_wall-id", "lobby_wall-id"] },
      { heading: "door", streamsOfItsNodes: ["door-id"] },
    ]);
    expect(rows.filter(({ row }) => row.isSection === true).every(({ row }) => row.depth === 0)).toBe(true);
  });

  it("heads one section for a project of one stream, and none while its streams aren't listed", () => {
    const sectionRows = (listed: Parameters<typeof outlinerTreeOfTheProject>[1]) =>
      outlinerTreeOfTheProject(PROJECT, listed, {}, null, {})
        .filter(({ row }) => row.isSection === true)
        .map(({ row }) => row.label);
    expect(sectionRows({ kind: "listed", streams: [listedStream("/w/studio", "lobby_wall")] })).toEqual(["lobby_wall"]);
    expect(sectionRows({ kind: "not_listed", because: "" })).toEqual([]);
    expect(sectionRows({ kind: "listed", streams: [] })).toEqual([]);
  });

  it("lists only the open project's streams at its top, the active tab's stream open on its groups, their nodes, then the nodes in no group", () => {
    const streams = [listedStream("/w/studio", "lobby_wall"), listedStream("/w/studio", "door"), listedStream("/elsewhere", "other")];
    expect(tree(streams, { "lobby_wall-id": LOBBY_WALL_GRAPH }, "lobby_wall-id")).toEqual([
      "lobby_wall expanded",
      "  Inputs expanded",
      "    Camera Source · process leaf",
      "  The look expanded",
      "    Halftone · shader leaf",
      "  Display · function leaf",
      "  stray · unknown leaf",
      "door collapsed",
    ]);
  });

  it("marks the active tab's stream as the current row, and only it", () => {
    const streams = [listedStream("/w/studio", "lobby_wall"), listedStream("/w/studio", "door")];
    const currentRows = (openStream: string | null) =>
      outlinerTreeOfTheProject(PROJECT, { kind: "listed", streams }, {}, openStream, {})
        .filter(({ row }) => row.isCurrent === true)
        .map(({ row }) => row.label);
    expect(currentRows("door-id")).toEqual(["door"]);
    expect(currentRows(null)).toEqual([]);
  });

  it("draws a node's row as its name and kind mark alone, whatever its node is doing or the runtime finds wrong with it", () => {
    const raising = withComponents(graphNode("Halftone", "tatolab.sdk:HalftoneLensEffect", null), { process_raising_because: "process() raised ValueError: no lens" });
    const notReady = withComponents(graphNode("Poster", "core_nodes.image_file:ImageFile", null), { not_ready_because: "ImageFile names no image asset" });
    const failed = graphNode("display", "tatolab.sdk:Display", null, "it broke", "function");
    const condition: StreamCondition = {
      load: "loaded",
      health: "degraded",
      diagnostics: [
        { kind: "link_refused", place: { on: "link", from_node: "Halftone", from_port: "video", to_node: "display", to_port: "video" }, words: "the ports take different frames", recovery: "fix_the_link" },
        { kind: "node_type_not_described", place: { on: "node", node_id: "Poster-uuid", node_name: "Poster" }, words: "Poster's code describes no node type", recovery: "fix_the_code" },
        { kind: "recorded_by_an_earlier_runtime", place: { on: "stream" }, words: "an earlier runtime recorded it", recovery: "remove_the_project" },
      ],
    };
    if (LOBBY_WALL_GRAPH.kind !== "read") throw new Error("LOBBY_WALL_GRAPH is a read graph");
    const graph: StreamGraphReading = { kind: "read", graph: { ...LOBBY_WALL_GRAPH.graph, groups: [], nodes: [raising, notReady, failed] } };
    const failedStream: ListedStream = { ...listedStream("/w/studio", "lobby_wall"), state: "failed", failed_because: "it failed", condition };
    const rows = outlinerTreeOfTheProject(PROJECT, { kind: "listed", streams: [failedStream] }, { "lobby_wall-id": graph }, "lobby_wall-id", {});
    expect(rows.map(({ row }) => [row.label, row.icon, row.tone ?? "plain", row.kindMark?.look ?? null, row.aside ?? null])).toEqual([
      ["lobby_wall", "stream", "plain", null, null],
      ["Halftone", "graph_node", "plain", "process", null],
      ["Poster", "graph_node", "plain", "process", null],
      ["Display", "graph_node", "plain", "function", null],
    ]);
  });

  it("selects each node by its stream and name", () => {
    const rows = outlinerTreeOfTheProject(PROJECT, { kind: "listed", streams: [listedStream("/w/studio", "lobby_wall")] }, { "lobby_wall-id": LOBBY_WALL_GRAPH }, "lobby_wall-id", {});
    const halftone = rows.find(({ row }) => row.label === "Halftone");
    expect(halftone?.row.row_id).toBe("node:lobby_wall-id/Halftone");
    expect(halftone?.meaning).toEqual({ kind: "node", stream: "lobby_wall-id", node: "Halftone", node_type: "lens.nodes:HalftoneLensEffect", display_name: "lobby_wall", project_name: "studio", kind_look: "shader" });
    expect(rows[0]?.meaning).toEqual({ kind: "stream", stream: "lobby_wall-id", display_name: "lobby_wall", project_name: "studio", project_folder: "/w/studio" });
    expect(outlinerRowIdsOfTheSelection({ kind: "node", stream: "lobby_wall-id", node: "Halftone" })).toEqual({ picked_last: "node:lobby_wall-id/Halftone", all: new Set(["node:lobby_wall-id/Halftone"]) });
    expect(outlinerRowIdsOfTheSelection({ kind: "nodes", stream: "lobby_wall-id", nodes: ["display", "Halftone"] })).toEqual({
      picked_last: "node:lobby_wall-id/Halftone",
      all: new Set(["node:lobby_wall-id/display", "node:lobby_wall-id/Halftone"]),
    });
    expect(outlinerRowIdsOfTheSelection({ kind: "stream", stream: "s", project_folder: "/w" }).picked_last).toBe("stream:s");
    expect(outlinerRowIdsOfTheSelection({ kind: "project", project_name: "studio", project_folder: "/w/studio" })).toEqual({ picked_last: null, all: new Set() });
    expect(outlinerRowIdsOfTheSelection({ kind: "nothing" })).toEqual({ picked_last: null, all: new Set() });
  });

  it("keeps the rows the person opened or closed over the active tab's default", () => {
    const streams = [listedStream("/w/studio", "lobby_wall")];
    expect(tree(streams, { "lobby_wall-id": LOBBY_WALL_GRAPH }, "lobby_wall-id", { "stream:lobby_wall-id": false })).toEqual(["lobby_wall collapsed"]);
    expect(tree(streams, { "lobby_wall-id": LOBBY_WALL_GRAPH }, null, { "stream:lobby_wall-id": true, [`group:lobby_wall-id/${INPUTS_GROUP}`]: false }).slice(0, 3)).toEqual([
      "lobby_wall expanded",
      "  Inputs collapsed",
      "  The look expanded",
    ]);
  });

  it("says quietly that a stream's nodes aren't read yet, whatever keeps them, and when it holds none", () => {
    const failedStream: ListedStream = { ...listedStream("/w/studio", "Lobby Wall"), stream: "studio-main-ff588e", state: "failed", node_count: null, failed_because: "`uv sync` did not make /w/studio/.venv" };
    const preparingStream: ListedStream = { ...listedStream("/w/studio", "preparing"), state: "preparing", node_count: null, step: "making_the_venv" };
    const streams = [listedStream("/w/studio", "waiting"), listedStream("/w/studio", "refused"), listedStream("/w/studio", "empty"), failedStream, preparingStream];
    const graphs: Record<string, StreamGraphReading> = {
      "refused-id": { kind: "not_read", because: "graph failed: no stream refused-id" },
      "empty-id": { kind: "read", graph: aStreamGraph([], [], { asset: "empty-id" }) },
      "preparing-id": { kind: "not_read", because: "graph failed: no stream with the id `preparing-id` is loaded in this runtime" },
    };
    const expansion = { "stream:waiting-id": true, "stream:refused-id": true, "stream:empty-id": true, "stream:studio-main-ff588e": true, "stream:preparing-id": true };
    const rows = outlinerTreeOfTheProject(PROJECT, { kind: "listed", streams }, graphs, null, expansion);
    expect(rows.map(({ row }) => [row.label, row.icon, row.tone ?? "plain"])).toEqual([
      ["waiting", "stream", "plain"],
      ["Nodes not read yet", "waiting", "waiting"],
      ["refused", "stream", "plain"],
      ["Nodes not read yet", "waiting", "waiting"],
      ["empty", "stream", "plain"],
      ["No nodes yet", "waiting", "waiting"],
      ["Lobby Wall", "stream", "plain"],
      ["Nodes not read yet", "waiting", "waiting"],
      ["preparing", "stream", "plain"],
      ["Nodes not read yet", "waiting", "waiting"],
    ]);
  });

  it("shows the nodes of a failed stream whose graph the runtime serves as of a running one, each selectable", () => {
    const lobbyWall: ListedStream = { ...listedStream("/w/studio", "lobby_wall"), state: "failed", node_count: null };
    const rows = outlinerTreeOfTheProject(PROJECT, { kind: "listed", streams: [lobbyWall] }, { "lobby_wall-id": LOBBY_WALL_GRAPH }, "lobby_wall-id", {});
    expect(rows.map(({ row }) => row.label)).toEqual(["lobby_wall", "Inputs", "Camera Source", "The look", "Halftone", "Display", "stray"]);
    expect(rows.find(({ row }) => row.label === "Display")?.meaning.kind).toBe("node");
  });

  it("says when the project has no streams, and quietly while they aren't read, whatever keeps them", () => {
    expect(tree([listedStream("/elsewhere", "other")], {}, null)).toEqual(["No streams yet leaf"]);
    expect(outlinerTreeOfTheProject(PROJECT, { kind: "not_listed", because: "Stopped" }, {}, null, {}).map(({ row }) => row.label)).toEqual(["Streams not read yet"]);
    const because = "the runtime's list_open_projects result could not be read: missing field `stream_asset`";
    expect(outlinerTreeOfTheProject(PROJECT, { kind: "listing_failed", because }, {}, null, {}).map(({ row }) => [row.label, row.tone])).toEqual([["Streams not read yet", "waiting"]]);
  });

  it("says a group holds no nodes", () => {
    const emptyGroupGraph: StreamGraphReading = {
      kind: "read",
      graph: aStreamGraph([], [], { asset: "lobby_wall-id", groups: [{ id: INPUTS_GROUP, title: "Inputs" }] }),
    };
    expect(tree([listedStream("/w/studio", "lobby_wall")], { "lobby_wall-id": emptyGroupGraph }, "lobby_wall-id")).toEqual(["lobby_wall expanded", "  Inputs expanded", "    No nodes leaf"]);
  });

  it("reads the graphs of the open project's streams only", () => {
    const streams = [listedStream("/w/studio", "lobby_wall"), listedStream("/elsewhere", "other")];
    expect(streamsTheOutlinerShows(PROJECT, { kind: "listed", streams })).toEqual(["lobby_wall-id"]);
    expect(streamsTheOutlinerShows(PROJECT, { kind: "not_listed", because: "Stopped" })).toEqual([]);
  });
});

describe("selecting nodes together in the outliner", () => {
  const streams = [listedStream("/w/studio", "lobby_wall")];
  const rowsShown = outlinerTreeOfTheProject(PROJECT, { kind: "listed", streams }, { "lobby_wall-id": LOBBY_WALL_GRAPH }, "lobby_wall-id", {});
  const lobbyWall = (node: string) => ({ stream: "lobby_wall-id", node });

  it("selects a node on its own, and toggles a node in or out of the nodes of its stream selected with ⌘", () => {
    expect(selectionAfterTheOutlinerPick({ kind: "nodes", stream: "lobby_wall-id", nodes: ["display", "stray"] }, lobbyWall("Halftone"), "alone", rowsShown)).toEqual({ kind: "node", stream: "lobby_wall-id", node: "Halftone" });
    expect(selectionAfterTheOutlinerPick({ kind: "node", stream: "lobby_wall-id", node: "display" }, lobbyWall("Halftone"), "toggled", rowsShown)).toEqual({ kind: "nodes", stream: "lobby_wall-id", nodes: ["display", "Halftone"] });
    expect(selectionAfterTheOutlinerPick({ kind: "nodes", stream: "lobby_wall-id", nodes: ["display", "Halftone"] }, lobbyWall("display"), "toggled", rowsShown)).toEqual({ kind: "node", stream: "lobby_wall-id", node: "Halftone" });
    expect(selectionAfterTheOutlinerPick({ kind: "node", stream: "lobby_wall-id", node: "display" }, lobbyWall("display"), "toggled", rowsShown)).toEqual({ kind: "nothing" });
    expect(selectionAfterTheOutlinerPick({ kind: "node", stream: "door-id", node: "display" }, lobbyWall("Halftone"), "toggled", rowsShown)).toEqual({ kind: "node", stream: "lobby_wall-id", node: "Halftone" });
  });

  it("extends with ⇧ from the node picked last to the one picked, across groups in the order the rows show", () => {
    expect(selectionAfterTheOutlinerPick({ kind: "node", stream: "lobby_wall-id", node: "camerasource" }, lobbyWall("display"), "extended", rowsShown)).toEqual({
      kind: "nodes",
      stream: "lobby_wall-id",
      nodes: ["camerasource", "Halftone", "display"],
    });
    expect(selectionAfterTheOutlinerPick({ kind: "node", stream: "lobby_wall-id", node: "display" }, lobbyWall("camerasource"), "extended", rowsShown)).toEqual({
      kind: "nodes",
      stream: "lobby_wall-id",
      nodes: ["display", "Halftone", "camerasource"],
    });
    expect(selectionAfterTheOutlinerPick({ kind: "nothing" }, lobbyWall("display"), "extended", rowsShown)).toEqual({ kind: "node", stream: "lobby_wall-id", node: "display" });
  });

  it("keeps the nodes already selected when ⇧ extends again from the one picked last", () => {
    expect(selectionAfterTheOutlinerPick({ kind: "nodes", stream: "lobby_wall-id", nodes: ["camerasource", "Halftone"] }, lobbyWall("display"), "extended", rowsShown)).toEqual({
      kind: "nodes",
      stream: "lobby_wall-id",
      nodes: ["camerasource", "Halftone", "display"],
    });
  });

  it("acts on every node selected with the row right-clicked, or on its node alone when it isn't selected", () => {
    const twoSelected: StudioSelection = { kind: "nodes", stream: "lobby_wall-id", nodes: ["display", "stray"] };
    expect(nodesTheRowActsOn(twoSelected, { stream: "lobby_wall-id", node: "stray" })).toEqual({ stream: "lobby_wall-id", nodes: ["display", "stray"] });
    expect(nodesTheRowActsOn(twoSelected, { stream: "lobby_wall-id", node: "Halftone" })).toEqual({ stream: "lobby_wall-id", nodes: ["Halftone"] });
    expect(nodesTheRowActsOn(null, { stream: "lobby_wall-id", node: "Halftone" })).toEqual({ stream: "lobby_wall-id", nodes: ["Halftone"] });
  });

  it("sends the Stream graph's own edits for each node action, and says why one can't", () => {
    const graphs = { "lobby_wall-id": LOBBY_WALL_GRAPH };
    const asset = "7a9e1c3b-2d4f-4e6a-8b1c-5f3e9d2a4c68";
    const both = { stream: "lobby_wall-id", nodes: ["display", "stray"] };
    expect(outlinerNodeEdits({ kind: "delete" }, both, graphs)).toEqual({
      kind: "edits",
      actions: [
        { operation: "remove_node", comp: asset, node: "display-uuid" },
        { operation: "remove_node", comp: asset, node: "stray-uuid" },
      ],
    });
    expect(outlinerNodeEdits({ kind: "collapse" }, both, graphs)).toEqual({ kind: "edits", actions: [{ operation: "collapse_selection_into_subgraph", comp: asset, nodes: ["display-uuid", "stray-uuid"], name: "subgraph" }] });
    expect(outlinerNodeEdits({ kind: "hide_pins" }, both, graphs)).toMatchObject({ kind: "edits", actions: [{ operation: "set_studio_fields", node: "display-uuid" }, { operation: "set_studio_fields", node: "stray-uuid" }] });
    expect(doTheNodesHideTheirPins(both, graphs)).toBe(false);
    expect(outlinerNodeEdits({ kind: "rename", name: "screen" }, { stream: "lobby_wall-id", nodes: ["display"] }, graphs)).toEqual({ kind: "edits", actions: [{ operation: "rename_node", comp: asset, node: "display-uuid", name: "screen" }] });
    expect(outlinerNodeEdits({ kind: "rename", name: "screen" }, both, graphs)).toEqual({ kind: "cannot_edit", because: "The nodes aren't in the stream's graph." });
    expect(outlinerNodeEdits({ kind: "delete" }, both, {})).toEqual({ kind: "cannot_edit", because: "The stream's graph isn't read yet." });
    expect(outlinerNodeEdits({ kind: "delete" }, null, graphs)).toEqual({ kind: "cannot_edit", because: "Select the nodes first." });
  });

  it("groups the selected nodes with the edit the Stream graph's F sends, and says why it can't", () => {
    expect(groupOfTheSelectedNodes({ kind: "nodes", stream: "lobby_wall-id", nodes: ["display", "stray"] }, { "lobby_wall-id": LOBBY_WALL_GRAPH })).toEqual({
      kind: "groups",
      actions: [{ operation: "add_group", comp: "7a9e1c3b-2d4f-4e6a-8b1c-5f3e9d2a4c68", title: expect.any(String), nodes: ["display-uuid", "stray-uuid"] }],
    });
    expect(groupOfTheSelectedNodes({ kind: "stream", stream: "lobby_wall-id", project_folder: "/w/studio" }, { "lobby_wall-id": LOBBY_WALL_GRAPH })).toEqual({ kind: "cannot_group", because: "Select the nodes to group first." });
    expect(groupOfTheSelectedNodes(null, { "lobby_wall-id": LOBBY_WALL_GRAPH })).toEqual({ kind: "cannot_group", because: "Select the nodes to group first." });
    expect(groupOfTheSelectedNodes({ kind: "node", stream: "lobby_wall-id", node: "display" }, {})).toEqual({ kind: "cannot_group", because: "The stream's graph isn't read yet." });
    expect(groupOfTheSelectedNodes({ kind: "node", stream: "lobby_wall-id", node: "display" }, { "lobby_wall-id": { kind: "not_read", because: "graph failed: no stream" } })).toEqual({ kind: "cannot_group", because: "graph failed: no stream" });
  });
});
