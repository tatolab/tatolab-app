import type { NodeUiElementsReading } from "@tatolab/tato-app-view-sdk/node_ui_host";
import type { NodeTypeSearchAsk } from "@tatolab/tato-app-view-sdk";
import type { FinishedPicturesReading } from "@tatolab/tato-app-view-sdk/studio_readings";
import { afterEach, describe, expect, it } from "vitest";
import { aBlockBeginningAt, aPictureOfTheRow, anEmptyStretchFrom, logLinesOfThePart, noLatePicturesOfTheRow, THE_LIGHTS_ALONE, THE_ROAD_ALONE, theBlockFound, theTwoCompared, totalsOfThePart } from "./performance_recording_readings_test_support";
import type { JsonValue, ProjectTransactionsReading, ProjectAssetsReading, StudioViewsReading } from "./studio_view_contract";
import {
  DJ_DECK_MANIFEST,
  GRAPH_TRANSACTION_APPLIED,
  GRAPH_TRANSACTION_REFUSAL,
  STUDIOS_FLOAT_CONTROL_LISTED,
  EXTERNAL_CONTROLS_LISTING, STUDIO_OCIO_LISTING,
  STUDIO_VIEW_LISTED_DJ_DECK,
  UNDO_APPLIED,
  closeTheBridgesAndConnectionsOpen,
  connectedView,
  messagesDelivered,
} from "./tatolab_view_bridge_test_support";

afterEach(closeTheBridgesAndConnectionsOpen);

describe("a view's connection to Studio, through the one bridge every view is served by", () => {
  it("edits the project's graphs through it, the runtime's structured refusal reaching the view whole", async () => {
    const { connection, graphTransactionsAsked } = await connectedView(DJ_DECK_MANIFEST, {});
    const addHoldFrame = { operation: "add_node", comp: "s-uuid", type: "tatolab.ops:HoldFrame", as: "hold" } as const;
    expect(await connection.transactInTheProject("/set", [addHoldFrame], { mode: "commit", idempotencyKey: "gesture-1" })).toEqual({ kind: "applied", transaction: GRAPH_TRANSACTION_APPLIED });
    expect(await connection.transactInTheProject("/set", [{ operation: "rename_node", comp: "s-uuid", node: "n-uuid", name: "camera" }], { mode: "commit", idempotencyKey: null })).toEqual({
      kind: "refused",
      refusal: GRAPH_TRANSACTION_REFUSAL,
    });
    expect(await connection.transactInTheProject("/set", [{ operation: "remove_node", comp: "s-uuid", node: "n-uuid" }], { mode: "live", idempotencyKey: null })).toEqual({ kind: "not_sent", because: "No runtime answers." });
    expect(graphTransactionsAsked[0]).toEqual({ projectFolder: "/set", operations: [addHoldFrame], mode: "commit", idempotencyKey: "gesture-1" });
  });

  it("sets back each input value a view set live to end with it once it closes, though not one it set back itself, nor a live value it keeps", async () => {
    const { connection, bridge, graphTransactionsAsked } = await connectedView(DJ_DECK_MANIFEST, {});
    const at = (input: string, value: JsonValue | null) => ({ operation: "set_node_input_value", comp: "s-uuid", node: "draw-uuid", input, value }) as const;
    const endingWithTheView = { mode: "live", idempotencyKey: null, endsWithTheView: true } as const;
    await connection.transactInTheProject("/set", [at("view_camera", [1, 2, 3]), at("view_width", 640)], endingWithTheView);
    await connection.transactInTheProject("/set", [at("view_width", 800)], endingWithTheView);
    await connection.transactInTheProject("/set", [at("pick_at", { x: 1, y: 2, z: 3 })], endingWithTheView);
    await connection.transactInTheProject("/set", [at("pick_at", null)], endingWithTheView);
    await connection.transactInTheProject("/set", [at("gain", 0.5)], { mode: "live", idempotencyKey: null });
    const askedBeforeClosing = graphTransactionsAsked.length;
    bridge.close();
    expect(graphTransactionsAsked.slice(askedBeforeClosing)).toEqual([{ projectFolder: "/set", operations: [at("view_camera", null), at("view_width", null)], mode: "live", idempotencyKey: null }]);
  });

  it("sets back an input value a view set live to end with it whose set is answered only after the view closed, though not a value set back the same way", async () => {
    const { connection, bridge, hostServices, graphTransactionsAsked } = await connectedView(DJ_DECK_MANIFEST, {});
    const transacting = hostServices.transactInTheProject;
    const answersHeld: (() => void)[] = [];
    hostServices.transactInTheProject = (...asked) => {
      const answering = transacting(...asked);
      return new Promise((resolve) => answersHeld.push(() => void answering.then(resolve)));
    };
    const at = (input: string, value: JsonValue | null) => ({ operation: "set_node_input_value", comp: "s-uuid", node: "draw-uuid", input, value }) as const;
    const endingWithTheView = { mode: "live", idempotencyKey: null, endsWithTheView: true } as const;
    void connection.transactInTheProject("/set", [at("view_camera", [1, 2, 3])], endingWithTheView);
    void connection.transactInTheProject("/set", [at("pick_at", null)], endingWithTheView);
    await messagesDelivered();
    bridge.close();
    const askedBeforeTheAnswers = graphTransactionsAsked.length;
    for (const answer of answersHeld.splice(0)) answer();
    await messagesDelivered();
    expect(graphTransactionsAsked.slice(askedBeforeTheAnswers)).toEqual([{ projectFolder: "/set", operations: [at("view_camera", null)], mode: "live", idempotencyKey: null }]);
  });

  it("carries an asset pick from the view asking to the asset picker answering it, and its end in words", async () => {
    const { connection, projectAssetPickHeld } = await connectedView(DJ_DECK_MANIFEST, {});
    const pick = { media: ["image"], chosen_now: null };
    const picking = connection.pickAProjectAsset(pick);
    await messagesDelivered();
    expect(projectAssetPickHeld.projectAssetPick.readLatest()).toEqual(pick);
    const picksShown: unknown[] = [];
    connection.watchProjectAssetPick((shown) => picksShown.push(shown));
    await messagesDelivered();
    expect(picksShown).toEqual([pick]);
    expect(await connection.answerTheProjectAssetPick("baaf9e5a-uuid")).toEqual({ kind: "done" });
    expect(await picking).toEqual({ kind: "chosen", asset: "baaf9e5a-uuid" });
    expect(picksShown).toEqual([pick, null]);
    expect(await connection.answerTheProjectAssetPick("baaf9e5a-uuid")).toEqual({ kind: "refused", because: "No asset is being chosen in the asset picker." });

    const pickingAgain = connection.pickAProjectAsset(pick);
    await messagesDelivered();
    projectAssetPickHeld.end("The asset picker closed.");
    expect(await pickingAgain).toEqual({ kind: "ended", because: "The asset picker closed." });
  });

  it("tells the view each ask, from Project › Node › Add node…, to open its node type search over a comp, and tells it no more once it stops watching", async () => {
    const { connection, nodeTypeSearchAsk } = await connectedView(DJ_DECK_MANIFEST, {});
    const asksSeen: (NodeTypeSearchAsk | null)[] = [];
    const stopWatching = connection.watchNodeTypeSearchAsk((seen) => asksSeen.push(seen));
    await messagesDelivered();
    nodeTypeSearchAsk.publish({ comp: "set", ask: "ask-1" });
    await messagesDelivered();
    nodeTypeSearchAsk.publish({ comp: "set", ask: "ask-2" });
    await messagesDelivered();
    stopWatching();
    await messagesDelivered();
    nodeTypeSearchAsk.publish({ comp: "set", ask: "ask-3" });
    await messagesDelivered();

    expect(asksSeen).toEqual([null, { comp: "set", ask: "ask-1" }, { comp: "set", ask: "ask-2" }]);
  });

  it("ends the asset pick a view still holds when the view closes", async () => {
    const { connection, projectAssetPickHeld, bridge } = await connectedView(DJ_DECK_MANIFEST, {});
    const picking = connection.pickAProjectAsset({ media: null, chosen_now: "a-uuid" });
    await messagesDelivered();
    bridge.close();
    expect(projectAssetPickHeld.projectAssetPick.readLatest()).toBeNull();
    void picking;
  });

  it("asks the runtime how a placed pin links to its candidates, its answer reaching the view unchanged and a refusal in words", async () => {
    const { connection } = await connectedView(DJ_DECK_MANIFEST, {});
    const request = { comp: "s-uuid", from: { output: { node: "m-uuid", port: "video" } }, among: "placed_ports", include_refused: true } as const;
    expect(await connection.checkLinkCandidates("/set", request)).toEqual({ kind: "checked", result: { candidates: [{ end: { kind: "placed_port", node: "n-uuid", port: "video" }, check: { outcome: "connects" } }] } });
    expect(await connection.checkLinkCandidates("/elsewhere", request)).toEqual({ kind: "not_checked", because: "No runtime follows s-uuid." });
  });

  it("names the person editing, whose own edits Undo reverts", async () => {
    const { connection } = await connectedView(DJ_DECK_MANIFEST, {});
    expect(await connection.readThePersonEditing()).toEqual({ kind: "read", author: { kind: "person", name: "sam" } });
  });


  it("lists the project's assets, the runtime's refusal in its words", async () => {
    const { connection } = await connectedView(DJ_DECK_MANIFEST, {});
    const readings: ProjectAssetsReading[] = [];
    connection.watchProjectAssets("/set", (reading) => readings.push(reading));
    await messagesDelivered();
    expect(readings).toEqual([{ kind: "not_listed", because: "list_assets failed: /set holds no project: it has no tatolab-project.json" }]);
  });

  it("lists the views an area can show", async () => {
    const { connection } = await connectedView(DJ_DECK_MANIFEST, {});
    const readings: StudioViewsReading[] = [];
    connection.watchStudioViews((reading) => readings.push(reading));
    await messagesDelivered();
    expect(readings).toEqual([{ kind: "listed", studio_views: [STUDIO_VIEW_LISTED_DJ_DECK] }]);
  });

  it("lists the node UI elements a control table picks from", async () => {
    const { connection } = await connectedView(DJ_DECK_MANIFEST, {});
    const readings: NodeUiElementsReading[] = [];
    connection.watchNodeUiElements((reading) => readings.push(reading));
    await messagesDelivered();
    expect(readings).toEqual([{ elements: [STUDIOS_FLOAT_CONTROL_LISTED] }]);
  });

  it("imports the files the person chooses, each refusal in the runtime's words", async () => {
    const { connection, assetImportsAsked } = await connectedView(DJ_DECK_MANIFEST, {});
    expect(await connection.importAssetsIntoTheProject("/set", ["image"])).toEqual({
      kind: "imported",
      assets_imported: { imported: [{ asset: "a-uuid", path: "media/intro.mp4" }], refused: [{ file_name: "main.comp.json", because: "import_asset failed: `data/main.comp.json` is not an asset path: it names a comp's document, which only the comp verbs write" }] },
    });
    expect(await connection.importAssetsIntoTheProject("/canceled", null)).toEqual({ kind: "nothing_chosen" });
    expect(assetImportsAsked).toEqual([
      { projectFolder: "/set", media: ["image"] },
      { projectFolder: "/canceled", media: null },
    ]);
  });

  it("recovers the project's comps as asked, a refusal in Studio's words", async () => {
    const { connection, recoveriesAsked } = await connectedView(DJ_DECK_MANIFEST, {});
    expect(await connection.recoverTheProjectsComps("/set", "reload_the_project")).toEqual({ kind: "done" });
    expect(await connection.recoverTheProjectsComps("/elsewhere", "reload_the_project")).toEqual({ kind: "refused", because: "Tato Studio recovers the comps of this window's project only, not /elsewhere." });
    expect(await connection.recoverTheProjectsComps("/set", "restart_the_runtime")).toEqual({ kind: "done" });
    expect(recoveriesAsked).toEqual([["/set", "reload_the_project"], ["/elsewhere", "reload_the_project"], ["/set", "restart_the_runtime"]]);
  });

  it("answers an ask it cannot read, such as a recovery Studio no longer serves, as refused rather than leaving it unanswered", async () => {
    const { connection, recoveriesAsked } = await connectedView(DJ_DECK_MANIFEST, {});
    const connectionOfAnOlderView: { recoverTheProjectsComps(projectFolder: string, recovery: string): Promise<unknown> } = connection;
    expect(await connectionOfAnOlderView.recoverTheProjectsComps("/set", "restart_the_playback")).toEqual({ kind: "refused", because: "Tato Studio could not read this ask, as when a view built for another version of Tato Studio asks for something it does not serve." });
    expect(recoveriesAsked).toEqual([]);
  });

  it("renames, moves and deletes an asset of the project, a refusal in the runtime's words", async () => {
    const { connection, assetChangesAsked } = await connectedView(DJ_DECK_MANIFEST, {});
    expect(await connection.relocateAssetInTheProject("/set", "a-uuid", "media/archive/intro.mp4")).toEqual({ kind: "done" });
    expect(await connection.relocateAssetInTheProject("/set", "a-uuid", "media/taken.png")).toEqual({ kind: "refused", because: "relocate_asset failed: `media/taken.png` is already the path of the asset b-uuid" });
    expect(await connection.deleteAssetFromTheProject("/set", "a-uuid")).toEqual({ kind: "done" });
    expect(assetChangesAsked).toEqual([
      ["relocate", "/set", "a-uuid", "media/archive/intro.mp4"],
      ["relocate", "/set", "a-uuid", "media/taken.png"],
      ["delete", "/set", "a-uuid"],
    ]);
  });

  it("files a node type of the project under a group and puts it back, a refusal in the runtime's words", async () => {
    const { connection, nodeTypeGroupsAsked } = await connectedView(DJ_DECK_MANIFEST, {});
    expect(await connection.setNodeTypeGroupInTheProject("/set", "nodes.mix:Mixer", "Show/Levels")).toEqual({ kind: "done" });
    expect(await connection.setNodeTypeGroupInTheProject("/set", "nodes.mix:Mixer", null)).toEqual({ kind: "done" });
    expect(await connection.setNodeTypeGroupInTheProject("/set", "nodes.mix:Mixer", "Show//Levels")).toEqual({
      kind: "refused",
      because: 'set_node_type_group failed: "Show//Levels" cannot file `nodes.mix:Mixer`: a group is one or more names split by `/`, none of them blank, as `Effects/Stylize`',
    });
    expect(nodeTypeGroupsAsked).toEqual([
      ["/set", "nodes.mix:Mixer", "Show/Levels"],
      ["/set", "nodes.mix:Mixer", null],
      ["/set", "nodes.mix:Mixer", "Show//Levels"],
    ]);
  });

  it("lists the machine's audio capture devices as the runtime answered, a refusal in its words", async () => {
    const { connection } = await connectedView(DJ_DECK_MANIFEST, {});
    expect(await connection.listAudioCaptureDevices()).toEqual({
      kind: "listed",
      listing: { audio_backend: "stub-audio", devices: [{ id: "stub-microphone", name: "Stub Microphone", kind: "input" }] },
    });
    expect(await connection.listAudioCaptureDevices()).toEqual({ kind: "not_listed", because: "No runtime answers." });
  });

  it("lists the machine's cameras as the runtime answered, a refusal in its words", async () => {
    const { connection } = await connectedView(DJ_DECK_MANIFEST, {});
    expect(await connection.listVideoCaptureDevices()).toEqual({
      kind: "listed",
      listing: { video_backend: "stub-video", devices: [{ id: "stub-usb-camera", name: "Stub USB Camera" }] },
    });
    expect(await connection.listVideoCaptureDevices()).toEqual({ kind: "not_listed", because: "No runtime answers." });
  });

  it("lists the color spaces of the window's project as the runtime answered, a refusal in Studio's words for another folder", async () => {
    const { connection } = await connectedView(DJ_DECK_MANIFEST, {});
    expect(await connection.listColorSpacesInTheProject("/set")).toEqual({ kind: "listed", listing: STUDIO_OCIO_LISTING });
    expect(await connection.listColorSpacesInTheProject("/elsewhere")).toEqual({ kind: "not_listed", because: "Tato Studio lists the color spaces of this window's project only, not /elsewhere." });
  });

  it("ends a view's learn as the view stops it, starts another or closes", async () => {
    const { connection, hostServices, bridge } = await connectedView(DJ_DECK_MANIFEST, {});
    const learnsEnded: number[] = [];
    let learns = 0;
    hostServices.learnAnExternalControl = (ended) => {
      learns += 1;
      const learn = learns;
      return new Promise((resolve) =>
        ended.addEventListener("abort", () => {
          learnsEnded.push(learn);
          resolve({ kind: "learned", learned: { control: null, acted_as_a_button: false } });
        }),
      );
    };
    const stopped = connection.learnAnExternalControl();
    connection.stopLearningAnExternalControl();
    expect(await stopped).toMatchObject({ kind: "learned", learned: { control: null } });
    const replaced = connection.learnAnExternalControl();
    void connection.learnAnExternalControl();
    await replaced;
    await messagesDelivered();
    expect(learnsEnded).toEqual([1, 2]);
    bridge.close();
    expect(learnsEnded).toEqual([1, 2, 3]);
  });

  it("lists, learns and changes the controls of the window's project, each refusal in Studio's or the runtime's words", async () => {
    const { connection } = await connectedView(DJ_DECK_MANIFEST, {});
    expect(await connection.listExternalControlsInTheProject("/set")).toEqual({ kind: "listed", listing: EXTERNAL_CONTROLS_LISTING });
    expect(await connection.listExternalControlsInTheProject("/elsewhere")).toEqual({ kind: "not_listed", because: "Tato Studio lists the controls of this window's project only, not /elsewhere." });
    expect(await connection.learnAnExternalControl()).toEqual({ kind: "learned", learned: { control: { kind: "osc", address: "/mixer/fader/1" }, acted_as_a_button: false } });
    expect(await connection.changeTheExternalControlsOfTheProject("/set", { kind: "remove_binding", binding: "a-uuid" })).toEqual({ kind: "done" });
    expect(await connection.changeTheExternalControlsOfTheProject("/set", { kind: "set_osc_listening", listening: true, port: 9000, from_other_machines: false })).toEqual({
      kind: "refused",
      because: "set_osc_listening failed: port 9000 is taken",
    });
    expect(await connection.setRemoteEventsOfTheProject("/set", { taking: true })).toEqual({ kind: "set", set: { remote_events: { taking: true, port: 9010, from_other_machines: false }, token: "a-token" } });
    expect(await connection.setRemoteEventsOfTheProject("/set", { taking: true, port: 80 })).toEqual({ kind: "not_set", because: "port 80 is taken" });
  });

  it("starts, changes and exports a performance recording as asked, a refusal in Studio's or the runtime's words", async () => {
    const { connection } = await connectedView(DJ_DECK_MANIFEST, {});
    expect(await connection.startAPerformanceRecordingOfTheProject("/set")).toEqual({ kind: "done" });
    expect(await connection.startAPerformanceRecordingOfTheProject("/set", { counts_shader_numbers: true }), "asked to count").toEqual({ kind: "refused", because: "This graphics card counts nothing." });
    expect(await connection.startAPerformanceRecordingOfTheProject("/elsewhere")).toEqual({ kind: "refused", because: "Tato Studio records this window's project only, not /elsewhere." });
    expect(await connection.changeAPerformanceRecording("r1", { kind: "rename", name: "Before the bloom" })).toEqual({ kind: "done" });
    expect(await connection.changeAPerformanceRecording("r9", { kind: "delete" })).toEqual({ kind: "refused", because: "no recording is named r9" });
    expect(await connection.exportAPerformanceRecording("r1", "Before the bloom")).toEqual({
      kind: "exported",
      exported: { path: "/home/sam/Documents/Before the bloom.pftrace", notice: "It names the project's nodes." },
    });
    expect(await connection.exportAPerformanceRecording("not-chosen", "Before the bloom")).toEqual({ kind: "nothing_chosen" });
    expect(await connection.exportAPerformanceRecording("r9", "Before the bloom")).toEqual({ kind: "not_exported", because: "no recording is named r9" });
  });

  it("reads a stretch, the pictures, a block, the totals, the log lines and a block by its name of a performance recording, a refusal in the runtime's words", async () => {
    const { connection } = await connectedView(DJ_DECK_MANIFEST, {});
    expect(await connection.readAStretchOfAPerformanceRecording("r1", { from_ns: 40, to_ns: null, pixels: 800 })).toEqual({ kind: "read", read: anEmptyStretchFrom(40) });
    expect(await connection.readAStretchOfAPerformanceRecording("r9", { from_ns: 0, to_ns: 10, pixels: 800 })).toEqual({ kind: "not_read", because: "no recording is named r9" });
    expect(await connection.readThePicturesOfAPerformanceRecording("r1", 3)).toEqual({ kind: "read", read: aPictureOfTheRow(3) });
    expect(await connection.readThePicturesOfAPerformanceRecording("r9", null)).toEqual({ kind: "not_read", because: "no recording is named r9" });
    const block = { row: 1, depth: 0, from_ns: 40, to_ns: 40 };
    expect(await connection.readABlockOfAPerformanceRecording("r1", block)).toEqual({ kind: "read", read: aBlockBeginningAt(40) });
    expect(await connection.readABlockOfAPerformanceRecording("r9", block)).toEqual({ kind: "not_read", because: "no recording is named r9" });
    const part = { from_ns: 40, to_ns: 90 };
    expect(await connection.readTheTotalsOfAPerformanceRecording("r1", part)).toEqual({ kind: "read", read: totalsOfThePart(part) });
    expect(await connection.readTheTotalsOfAPerformanceRecording("r9", part)).toEqual({ kind: "not_read", because: "no recording is named r9" });
    expect(await connection.readTheLogLinesOfAPerformanceRecording("r1", part)).toEqual({ kind: "read", read: logLinesOfThePart(part) });
    expect(await connection.readTheLogLinesOfAPerformanceRecording("r9", part)).toEqual({ kind: "not_read", because: "no recording is named r9" });
    expect(await connection.readTheLatePicturesOfAPerformanceRecording("r1", 3)).toEqual({ kind: "read", read: noLatePicturesOfTheRow(3) });
    expect(await connection.readTheMeshesOfAPerformanceRecording("r1")).toEqual({ kind: "read", read: THE_ROAD_ALONE });
    expect(await connection.readTheMeshesOfAPerformanceRecording("r9")).toEqual({ kind: "not_read", because: "no recording is named r9" });
    expect(await connection.readTheShaderNumbersOfAPerformanceRecording("r1")).toEqual({ kind: "read", read: THE_LIGHTS_ALONE });
    expect(await connection.readTheShaderNumbersOfAPerformanceRecording("r9")).toEqual({ kind: "not_read", because: "no recording is named r9" });
    expect(await connection.readTheLatePicturesOfAPerformanceRecording("r9", null)).toEqual({ kind: "not_read", because: "no recording is named r9" });
    const search = { words: "render", number: null, from_ns: 40 };
    expect(await connection.findABlockOfAPerformanceRecording("r1", search)).toEqual({ kind: "read", read: theBlockFound(search) });
    expect(await connection.findABlockOfAPerformanceRecording("r9", search)).toEqual({ kind: "not_read", because: "no recording is named r9" });
  });

  it("compares two performance recordings and exports a table of what they came to, a refusal in the runtime's or Studio's words", async () => {
    const { connection } = await connectedView(DJ_DECK_MANIFEST, {});
    expect(await connection.compareTwoPerformanceRecordings("r1", "r2")).toEqual({ kind: "read", read: theTwoCompared("r1", "r2") });
    expect(await connection.compareTwoPerformanceRecordings("r9", "r2")).toEqual({ kind: "not_read", because: "no recording is named r9" });
    expect(await connection.exportATableComparingPerformanceRecordings("Node,A,B", "Before and after")).toEqual({ kind: "exported", exported: { path: "/home/sam/Documents/Before and after.csv", notice: "Node,A,B" } });
    expect(await connection.exportATableComparingPerformanceRecordings("", "Before and after")).toEqual({ kind: "not_exported", because: "the disk is full" });
  });

  it("follows a node's finished pictures, and reads what ran in one tick, a refusal in the runtime's words", async () => {
    const { connection } = await connectedView(DJ_DECK_MANIFEST, {});
    const given: FinishedPicturesReading[] = [];
    connection.watchFinishedPictures("/set", "mix", (reading) => given.push(reading));
    await messagesDelivered();
    expect(given).toEqual([{ kind: "not_told", because: "mix of /set is not told" }]);
    expect(await connection.readAProjectTick("/set", { tick: 7, beat_epoch: 0 })).toEqual({ kind: "read", read: { nodes: [] } });
    expect(await connection.readAProjectTick("/set", { tick: 8, beat_epoch: 0 })).toEqual({ kind: "not_read", because: "no tick 8" });
  });

  it("reads the past hour of a project, a refusal in the runtime's words", async () => {
    const { connection } = await connectedView(DJ_DECK_MANIFEST, {});
    expect(await connection.readThePastHour("/set", { nodes: ["mix"], wires: [] })).toMatchObject({ kind: "read", read: { measured: { nodes: [], wires: [] }, edits: [] } });
    expect(await connection.readThePastHour("/set", { nodes: [], wires: ["L1"] })).toEqual({ kind: "not_read", because: "/set has no hour" });
  });

  it("reads an asset's preview picture, a refusal in the runtime's words", async () => {
    const { connection, assetChangesAsked } = await connectedView(DJ_DECK_MANIFEST, {});
    expect(await connection.readAssetPreviewInTheProject("/set", "a-uuid")).toEqual({
      kind: "read",
      picture: {
        picture_url: "data:image/png;base64,iVBORw0KGgo=",
        pixel_width: 512,
        pixel_height: 288,
      },
    });
    expect(await connection.readAssetPreviewInTheProject("/set", "c-uuid")).toEqual({
      kind: "not_read",
      because: "read_asset_preview failed: asset c-uuid has no preview picture; the runtime makes one for an image",
    });
    expect(assetChangesAsked).toEqual([
      ["read_preview", "/set", "a-uuid"],
      ["read_preview", "/set", "c-uuid"],
    ]);
  });

  it("lists the layout's areas for a view type, marking the asking view's own, and shows the view type in one", async () => {
    const { connection, viewTypesShownInAreas } = await connectedView(DJ_DECK_MANIFEST, {});
    const readings: unknown[] = [];
    connection.watchAreasForTheViewType("acme-dj:deck", (reading) => readings.push(reading));
    connection.watchAreasForTheViewType("acme-dj:nowhere", (reading) => readings.push(reading));
    await messagesDelivered();
    expect(readings).toEqual([
      {
        kind: "areas_listed",
        view_title: "DJ Deck",
        areas: [
          { area_id: "viewer", shows_view_title: "Viewer", shows_the_view_type: false, is_the_asking_views_area: false },
          { area_id: "properties", shows_view_title: "Properties", shows_the_view_type: false, is_the_asking_views_area: true },
        ],
      },
      { kind: "not_a_view_type" },
    ]);
    expect(await connection.showViewTypeInArea("acme-dj:deck", "viewer")).toEqual({ kind: "done" });
    expect(await connection.showViewTypeInArea("acme-dj:deck", "gone")).toEqual({ kind: "refused", because: "The layout shown has no area gone." });
    expect(viewTypesShownInAreas).toEqual([
      { viewTypeId: "acme-dj:deck", areaId: "viewer" },
      { viewTypeId: "acme-dj:deck", areaId: "gone" },
    ]);
  });

  it("opens the project's Modules and Marketplace window on the section asked, and says why when it can't", async () => {
    const { connection, modulesAndMarketplaceSectionsOpened } = await connectedView(DJ_DECK_MANIFEST, {});
    expect(await connection.openModulesAndMarketplace("marketplace")).toEqual({ kind: "done" });
    expect(await connection.openModulesAndMarketplace("added_to_this_project")).toEqual({ kind: "refused", because: "Only a project's studio window opens its Modules and Marketplace window." });
    expect(modulesAndMarketplaceSectionsOpened).toEqual(["marketplace", "added_to_this_project"]);
  });

  it("reads the Marketplace and adds one of its packages to the open project, and says why when it can't", async () => {
    const { connection } = await connectedView(DJ_DECK_MANIFEST, {});
    expect(await connection.readTheMarketplace()).toEqual({
      kind: "read",
      entries: [{ kind: "package", name: "tatolab-camera", title: "Camera", summary: "Captures frames from a camera.", nodes: [{ name: "CameraSource", summary: "Frames from one camera." }], runs_on_this_machine: true, needs_a_newer_runtime: false }],
    });
    expect(await connection.addFromTheMarketplace("tatolab-camera")).toEqual({ kind: "added", folder: "tatolab-camera" });
    expect(await connection.addFromTheMarketplace("tatolab-lens")).toEqual({ kind: "not_added", because: "The catalog lists nothing named tatolab-lens." });
  });

  it("reads the project's history and undoes through it", async () => {
    const { connection, undosAsked } = await connectedView(DJ_DECK_MANIFEST, {});
    const readings: ProjectTransactionsReading[] = [];
    connection.watchProjectTransactions("/set", (reading) => readings.push(reading));
    const author = { kind: "agent", name: "claude-code" } as const;
    const undone = await connection.undoInTheProject("/set", author);
    const redone = await connection.redoInTheProject("/set", author);
    await messagesDelivered();
    expect(readings).toEqual([{ kind: "not_read", because: "No runtime follows /set." }]);
    expect(undone).toEqual({ kind: "applied", transaction: UNDO_APPLIED });
    expect(undosAsked).toEqual([{ projectFolder: "/set", author }]);
    expect(redone).toEqual({ kind: "not_applied", because: "redo failed: claude-code has nothing to redo" });
  });
});
