import { connectToTatoAppOverPort, type ViewInputEvent, type ViewSettings } from "@tatolab/tato-app-view-sdk";
import { afterEach, describe, expect, it } from "vitest";
import type { PythonLanguageServerConnectionEvent, StudioSelection, StudioViewNodeAddress, ViewHeaderRow, ViewOpenedOn } from "./studio_view_contract";
import { TatolabViewBridge } from "./tatolab_view_bridge";
import {
  DECK_A_TARGET,
  DECK_B_TARGET,
  DECK_SETTINGS_MANIFEST,
  DJ_DECK_MANIFEST,
  COMP_FILE_READ,
  VIEW_OUTPUT_VALUE_REFUSAL,
  bridgesOpen,
  closeTheBridgesAndConnectionsOpen,
  connectedView,
  connectionsOpen,
  messagesDelivered,
  recordingAreaServices,
  recordingHostServices,
} from "./tatolab_view_bridge_test_support";

afterEach(closeTheBridgesAndConnectionsOpen);

describe("a view's connection to Studio, through the one bridge every view is served by", () => {
  it("is told its id, contract, placement, declared ports and declared capabilities as it connects", async () => {
    const { connection } = await connectedView({ ...DJ_DECK_MANIFEST, capabilities: ["read.selection", "camera"] }, {});
    expect(connection.grant).toEqual({
      view_type_id: "acme-dj:deck",
      contract: "1.1",
      placement: "node",
      inputs: [{ name: "deck_a", family: "channels", pin_type: { type: "audio" } }],
      outputs: [
        { name: "crossfader", family: "array", pin_type: { type: "tensor" } },
        { name: "play_a", family: "array", pin_type: { type: "tensor" } },
        { name: "cover", family: "image", pin_type: { type: "texture" } },
      ],
      capabilities: ["read.selection", "camera"],
    });
  });

  it("reads the open project, the selection and a comp's graph, and selects", async () => {
    const { connection, selection } = await connectedView(DJ_DECK_MANIFEST, {});
    const selectionsSeen: StudioSelection[] = [];
    const refusals: string[] = [];
    const openProjectReadings: string[] = [];
    connection.watchOpenProject((reading) => openProjectReadings.push(reading.kind));
    connection.watchSelection((seen) => selectionsSeen.push(seen));
    connection.watchCompGraph("set", () => undefined, (because) => refusals.push(because));
    await messagesDelivered();
    selection.publish({ kind: "node", comp: "set", node: "mixer" });
    const selectAnswer = await connection.select({ kind: "nothing" });
    await messagesDelivered();

    expect(openProjectReadings).toEqual(["none_open"]);
    expect(selectionsSeen).toEqual([{ kind: "nothing" }, { kind: "node", comp: "set", node: "mixer" }]);
    expect(refusals).toEqual([]);
    expect(selectAnswer).toEqual({ kind: "done" });
  });

  it("asks the studio to select", async () => {
    const { connection, selectionsAsked } = await connectedView(DJ_DECK_MANIFEST, {});
    expect(await connection.select({ kind: "node", comp: "set", node: "deck_a" })).toEqual({ kind: "done" });
    expect(selectionsAsked).toEqual([{ kind: "node", comp: "set", node: "deck_a" }]);
  });

  it("reads an input from the output wired into it, says why when nothing is, and reopens it on the output wired in next", async () => {
    const { connection, bridge, portViewersOpened } = await connectedView(DJ_DECK_MANIFEST, { deck_a: { kind: "unwired", because: "Nothing is wired into deck_a." } });
    const inputEvents: ViewInputEvent[] = [];
    connection.watchInput("deck_a", (inputEvent) => inputEvents.push(inputEvent));
    await messagesDelivered();
    bridge.rewireInputs({ deck_a: { kind: "wired", target: DECK_A_TARGET, wired_from_words: "deck_a_player › audio" } });
    portViewersOpened[0]?.onEvent({ kind: "reopening", because: "the project reloaded" });
    await messagesDelivered();
    bridge.rewireInputs({ deck_a: { kind: "wired", target: DECK_A_TARGET, wired_from_words: "deck_a_player › audio" } });
    bridge.rewireInputs({ deck_a: { kind: "wired", target: DECK_B_TARGET, wired_from_words: "deck_b_player › audio" } });

    expect(inputEvents).toEqual([
      { kind: "unwired", because: "Nothing is wired into deck_a." },
      { kind: "reopening", because: "the project reloaded" },
    ]);
    expect(portViewersOpened.map((opened) => [opened.target, opened.closed])).toEqual([
      [DECK_A_TARGET, true],
      [DECK_B_TARGET, false],
    ]);
  });

  it("is refused an input it did not declare, and closes the input's port viewer when it stops watching", async () => {
    const { connection, portViewersOpened } = await connectedView(DJ_DECK_MANIFEST, { deck_a: { kind: "wired", target: DECK_A_TARGET, wired_from_words: "deck_a_player › audio" } });
    const refusals: string[] = [];
    connection.watchInput("deck_z", () => undefined, (because) => refusals.push(because));
    const stopWatchingDeckA = connection.watchInput("deck_a", () => undefined);
    await messagesDelivered();
    stopWatchingDeckA();
    await messagesDelivered();

    expect(refusals).toEqual(["DJ Deck declares no input named deck_z."]);
    expect(portViewersOpened.map((opened) => opened.closed)).toEqual([true]);
  });

  it("sets what it sends on a declared output, live, on its node's input of that name, refused an undeclared output, and the runtime's refusal in its own words", async () => {
    const deckNode: StudioViewNodeAddress = { kind: "addressed", graph: { project_folder: "/set", comp_asset: "s-uuid", level: [] }, node_id: "id-dj-deck" };
    const { connection, graphTransactionsAsked } = await connectedView(DJ_DECK_MANIFEST, {}, undefined, deckNode);

    expect(await connection.sendOutput("tempo", 0.5)).toEqual({ kind: "refused", because: "DJ Deck declares no output named tempo." });
    expect(await connection.sendOutput("crossfader", 0.42)).toEqual({ kind: "done" });
    expect(await connection.sendOutput("play_a", { playing: true })).toEqual({ kind: "refused", because: VIEW_OUTPUT_VALUE_REFUSAL.runtime_words });
    expect(graphTransactionsAsked).toEqual([
      { projectFolder: "/set", operations: [{ operation: "set_node_input_value", comp: "s-uuid", node: "id-dj-deck", input: "crossfader", value: 0.42 }], mode: "live", idempotencyKey: null },
      { projectFolder: "/set", operations: [{ operation: "set_node_input_value", comp: "s-uuid", node: "id-dj-deck", input: "play_a", value: { playing: true } }], mode: "live", idempotencyKey: null },
    ]);
  });

  it("is refused a value on an Image output, which a panel never writes, sending nothing", async () => {
    const deckNode: StudioViewNodeAddress = { kind: "addressed", graph: { project_folder: "/set", comp_asset: "s-uuid", level: [] }, node_id: "id-dj-deck" };
    const { connection, graphTransactionsAsked } = await connectedView(DJ_DECK_MANIFEST, {}, undefined, deckNode);

    expect(await connection.sendOutput("cover", { frame: 1 })).toEqual({ kind: "refused", because: "DJ Deck writes no value on its Image output cover; a panel writes Array, Channels and Records outputs." });
    expect(graphTransactionsAsked).toEqual([]);
  });

  it("sets what it sends at the address its node was given last, once the comp's asset becomes known", async () => {
    const { connection, bridge, graphTransactionsAsked } = await connectedView(DJ_DECK_MANIFEST, {}, undefined, { kind: "not_addressed", because: "The runtime's graph of Set names no comp asset, so nothing is set on its Deck node." });
    expect(await connection.sendOutput("crossfader", 0.1)).toEqual({ kind: "refused", because: "The runtime's graph of Set names no comp asset, so nothing is set on its Deck node." });

    bridge.readdress({ kind: "addressed", graph: { project_folder: "/set", comp_asset: "s-uuid", level: [] }, node_id: "id-dj-deck" });
    expect(await connection.sendOutput("crossfader", 0.2)).toEqual({ kind: "done" });
    expect(graphTransactionsAsked).toEqual([{ projectFolder: "/set", operations: [{ operation: "set_node_input_value", comp: "s-uuid", node: "id-dj-deck", input: "crossfader", value: 0.2 }], mode: "live", idempotencyKey: null }]);
  });

  it("answers why Studio sent nothing when the write never reached the runtime", async () => {
    const deckNode: StudioViewNodeAddress = { kind: "addressed", graph: { project_folder: "/set", comp_asset: "s-uuid", level: [] }, node_id: "id-dj-deck" };
    const { connection, hostServices } = await connectedView(DJ_DECK_MANIFEST, {}, undefined, deckNode);
    hostServices.transactInTheProject = async () => ({ kind: "not_sent", because: "No runtime answers." });

    expect(await connection.sendOutput("crossfader", 0.42)).toEqual({ kind: "refused", because: "No runtime answers." });
  });

  it("is refused an output while its node has no address a value is set at, writing nothing", async () => {
    const { connection, graphTransactionsAsked } = await connectedView(DJ_DECK_MANIFEST, {}, undefined, { kind: "not_addressed", because: "The runtime's graph of set names no comp asset, so no value is set on DJ Deck's node." });

    expect(await connection.sendOutput("crossfader", 0.42)).toEqual({ kind: "refused", because: "The runtime's graph of set names no comp asset, so no value is set on DJ Deck's node." });
    expect(graphTransactionsAsked).toEqual([]);
  });

  it("is refused an output while it shows in an area with no node, writing nothing", async () => {
    const { connection, graphTransactionsAsked } = await connectedView(DJ_DECK_MANIFEST, {});

    expect(await connection.sendOutput("crossfader", 0.42)).toEqual({ kind: "refused", because: "DJ Deck shows in an area and has no node, so what it sends on crossfader reaches no project." });
    expect(graphTransactionsAsked).toEqual([]);
  });

  it("stops every watch and port viewer when the studio closes the view", async () => {
    const { connection, bridge, selection, portViewersOpened } = await connectedView(DJ_DECK_MANIFEST, { deck_a: { kind: "wired", target: DECK_A_TARGET, wired_from_words: "deck_a_player › audio" } });
    const selectionsSeen: StudioSelection[] = [];
    connection.watchSelection((seen) => selectionsSeen.push(seen));
    connection.watchInput("deck_a", () => undefined);
    await messagesDelivered();
    bridge.close();
    selection.publish({ kind: "nothing" });
    selection.publish({ kind: "node", comp: "set", node: "mixer" });
    await messagesDelivered();

    expect(selectionsSeen).toEqual([{ kind: "nothing" }]);
    expect(portViewersOpened.map((opened) => opened.closed)).toEqual([true]);
  });

  it("hands a view an Image frame as the VideoFrame itself, transferred with no copy", async () => {
    const host = recordingHostServices();
    const postedToTheView: { message: unknown; transfer: Transferable[] }[] = [];
    const listenersOfThePort: ((event: MessageEvent<unknown>) => void)[] = [];
    const portDouble = {
      postMessage: (message: unknown, transfer: Transferable[]) => {
        postedToTheView.push({ message, transfer });
      },
      addEventListener: (_type: string, listener: (event: MessageEvent<unknown>) => void) => {
        listenersOfThePort.push(listener);
      },
      removeEventListener: () => undefined,
      start: () => undefined,
      close: () => undefined,
    };
    const framesClosed: string[] = [];
    const videoFrame = Object.assign(Object.create(null), { timestamp: 33_000, close: () => framesClosed.push("frame") });
    const bridge = new TatolabViewBridge(
      portDouble,
      "acme-dj:deck",
      { ...DJ_DECK_MANIFEST, inputs: [{ name: "deck_a", family: "image", pin_type: { type: "texture" } }] },
      host.hostServices,
      recordingAreaServices(undefined).areaServices,
      { deck_a: { kind: "wired", target: DECK_A_TARGET, wired_from_words: "camera › video" } },
      null,
    );
    bridgesOpen.push(bridge);
    bridge.start();
    for (const listener of listenersOfThePort) listener(new MessageEvent("message", { data: { kind: "watch", watch_id: 1, subject: { kind: "input", input: "deck_a" } } }));
    host.portViewersOpened[0]?.onEvent({ kind: "image_frame", video_frame: videoFrame, format_wire_name: "bgra8", picture: { color_space: { names: "no_color_space" }, holds_8_bit_channels: true, shown_through: "stored_values" }, skipped_since_last_read: 0 });

    const framesPosted = postedToTheView.filter((posted) => posted.transfer.length > 0);
    expect(framesPosted).toHaveLength(1);
    expect(framesPosted[0]?.transfer[0]).toBe(videoFrame);
    expect(framesPosted[0]?.message).toMatchObject({ kind: "watched", watch_id: 1, watched: { subject: "input", reading: { kind: "image_frame", format_wire_name: "bgra8" } } });
    expect(framesClosed).toEqual([]);
  });

  it("hands a view an Image frame's pixels with their buffer transferred, not copied", () => {
    const host = recordingHostServices();
    const postedToTheView: { message: unknown; transfer: Transferable[] }[] = [];
    const listenersOfThePort: ((event: MessageEvent<unknown>) => void)[] = [];
    const portDouble = {
      postMessage: (message: unknown, transfer: Transferable[]) => {
        postedToTheView.push({ message, transfer });
      },
      addEventListener: (_type: string, listener: (event: MessageEvent<unknown>) => void) => {
        listenersOfThePort.push(listener);
      },
      removeEventListener: () => undefined,
      start: () => undefined,
      close: () => undefined,
    };
    const bridge = new TatolabViewBridge(
      portDouble,
      "acme-dj:deck",
      { ...DJ_DECK_MANIFEST, inputs: [{ name: "deck_a", family: "image", pin_type: { type: "texture" } }] },
      host.hostServices,
      recordingAreaServices(undefined).areaServices,
      { deck_a: { kind: "wired", target: DECK_A_TARGET, wired_from_words: "camera › video" } },
      null,
    );
    bridgesOpen.push(bridge);
    bridge.start();
    for (const listener of listenersOfThePort) listener(new MessageEvent("message", { data: { kind: "watch", watch_id: 1, subject: { kind: "input", input: "deck_a" } } }));
    const pixels = new Uint8Array(16);
    host.portViewersOpened[0]?.onEvent({ kind: "image_pixels", width: 2, height: 2, format_wire_name: "bgra32", picture: { color_space: { names: "no_color_space" }, holds_8_bit_channels: true, shown_through: "stored_values" }, bytes_per_row: 8, pixels, timestamp_microseconds: 0, skipped_since_last_read: 0 });

    const picturesPosted = postedToTheView.filter((posted) => posted.transfer.length > 0);
    expect(picturesPosted).toHaveLength(1);
    expect(picturesPosted[0]?.transfer[0]).toBe(pixels.buffer);
    expect(picturesPosted[0]?.message).toMatchObject({ kind: "watched", watch_id: 1, watched: { subject: "input", reading: { kind: "image_pixels", format_wire_name: "bgra32" } } });
  });

  it("tells the port viewer a watch or an input reads that the view took its picture's pixels, once for each picture", async () => {
    const { connection, portViewersOpened } = await connectedView(
      { ...DJ_DECK_MANIFEST, inputs: [{ name: "deck_a", family: "image", pin_type: { type: "texture" } }] },
      { deck_a: { kind: "wired", target: DECK_A_TARGET, wired_from_words: "camera › video" } },
    );
    connection.watchInput("deck_a", () => undefined);
    connection.watchPortViewer(DECK_A_TARGET, () => undefined);
    await messagesDelivered();
    expect(portViewersOpened).toHaveLength(2);

    for (const opened of portViewersOpened) {
      opened.onEvent({ kind: "message", reading: { message: "bytes", byte_length: 8 }, pin_type: null, skipped_since_last_read: 0 });
      opened.onEvent({ kind: "image_pixels", width: 1, height: 1, format_wire_name: "rgba32", picture: { color_space: { names: "no_color_space" }, holds_8_bit_channels: true, shown_through: "stored_values" }, bytes_per_row: 4, pixels: new Uint8Array(4), timestamp_microseconds: 0, skipped_since_last_read: 0 });
    }
    await messagesDelivered();

    expect(portViewersOpened.map((opened) => opened.picturePixelsTaken)).toEqual([1, 1]);
  });

  it("counts a picture taken after its input is rewired for the port viewer that sent it, not the one wired in since", async () => {
    const { connection, bridge, portViewersOpened } = await connectedView(
      { ...DJ_DECK_MANIFEST, inputs: [{ name: "deck_a", family: "image", pin_type: { type: "texture" } }] },
      { deck_a: { kind: "wired", target: DECK_A_TARGET, wired_from_words: "camera › video" } },
    );
    connection.watchInput("deck_a", () => undefined);
    await messagesDelivered();
    const sendAPicture = (portViewer: number) =>
      portViewersOpened[portViewer]?.onEvent({ kind: "image_pixels", width: 1, height: 1, format_wire_name: "rgba32", picture: { color_space: { names: "no_color_space" }, holds_8_bit_channels: true, shown_through: "stored_values" }, bytes_per_row: 4, pixels: new Uint8Array(4), timestamp_microseconds: 0, skipped_since_last_read: 0 });

    sendAPicture(0);
    bridge.rewireInputs({ deck_a: { kind: "wired", target: { ...DECK_A_TARGET, port: "depth" }, wired_from_words: "camera › depth" } });
    await messagesDelivered();
    expect(portViewersOpened.map((opened) => opened.picturePixelsTaken)).toEqual([1, 0]);

    sendAPicture(1);
    await messagesDelivered();
    expect(portViewersOpened.map((opened) => opened.picturePixelsTaken)).toEqual([1, 1]);
  });

  it("hands the view its area's settings checked against what it declares, keeps ones that fit, and refuses ones that do not, naming the setting", async () => {
    const { connection, saved } = await connectedView(DECK_SETTINGS_MANIFEST, {}, { zoom: 3, show_waveform: "yes" });
    const settingsSeen: ViewSettings[] = [];
    connection.watchSettings((settings) => settingsSeen.push(settings));
    await messagesDelivered();
    const keptAnswer = await connection.rememberSettings({ zoom: 2 });
    const refusedAnswer = await connection.rememberSettings({ zoom: 0 });
    await messagesDelivered();

    expect(settingsSeen).toEqual([
      { show_waveform: true, zoom: 1 },
      { show_waveform: true, zoom: 2 },
    ]);
    expect(keptAnswer).toEqual({ kind: "done" });
    expect(refusedAnswer.kind === "refused" ? refusedAnswer.because : "kept").toContain("`zoom`:");
    expect(saved.readLatest()).toEqual({ saved: { show_waveform: true, zoom: 2 } });
  });

  it("sets a node view's changed settings on its node as one edit, keeps none with its area, and says why where they are not set", async () => {
    const deckNode: StudioViewNodeAddress = { kind: "addressed", graph: { project_folder: "/set", comp_asset: "s-uuid", level: [] }, node_id: "id-dj-deck" };
    const { connection, bridge, saved, graphTransactionsAsked, hostServices } = await connectedView(DJ_DECK_MANIFEST, {}, { zoom: 2 }, deckNode);

    expect(await connection.rememberSettings({ zoom: 2, show_waveform: true })).toEqual({ kind: "done" });
    expect(graphTransactionsAsked).toEqual([]);
    expect(await connection.rememberSettings({ zoom: 3, show_waveform: false })).toEqual({ kind: "done" });
    expect(graphTransactionsAsked).toEqual([
      {
        projectFolder: "/set",
        operations: [
          { operation: "set_node_input_value", comp: "s-uuid", node: "id-dj-deck", input: "show_waveform", value: false },
          { operation: "set_node_input_value", comp: "s-uuid", node: "id-dj-deck", input: "zoom", value: 3 },
        ],
        mode: "commit",
        idempotencyKey: null,
      },
    ]);
    expect(saved.readLatest()).toEqual({ saved: { zoom: 2 } });
    expect(await connection.rememberSettings({ zoom: 2, show_waveform: false })).toEqual({ kind: "done" });
    expect(graphTransactionsAsked[1]?.operations).toEqual([{ operation: "set_node_input_value", comp: "s-uuid", node: "id-dj-deck", input: "zoom", value: 2 }]);
    expect(await connection.rememberSettings({ zoom: 0 })).toMatchObject({ kind: "refused", because: expect.stringContaining("`zoom`:") });

    hostServices.transactInTheProject = async () => ({ kind: "refused", refusal: VIEW_OUTPUT_VALUE_REFUSAL });
    expect(await connection.rememberSettings({ zoom: 4 })).toEqual({ kind: "refused", because: VIEW_OUTPUT_VALUE_REFUSAL.runtime_words });
    bridge.readdress({ kind: "not_addressed", because: "The runtime's graph of Set names no comp asset, so nothing is set on its Deck node." });
    expect(await connection.rememberSettings({ zoom: 4 })).toEqual({ kind: "refused", because: "The runtime's graph of Set names no comp asset, so nothing is set on its Deck node." });
    expect(graphTransactionsAsked).toHaveLength(2);
  });

  it("refuses a node view's settings while it has no node, keeping none with its area", async () => {
    const { connection, saved } = await connectedView(DJ_DECK_MANIFEST, {}, { zoom: 2 });

    expect(await connection.rememberSettings({ zoom: 3 })).toEqual({ kind: "refused", because: "DJ Deck shows its node's settings, and has no node, so its settings reach no project." });
    expect(saved.readLatest()).toEqual({ saved: { zoom: 2 } });
  });

  it("opens a view of a type on a file, tells views of that type what they were opened on, and says why when no area can show it", async () => {
    const { connection, viewsOpened } = await connectedView(DJ_DECK_MANIFEST, {});
    const openedOnSeen: ViewOpenedOn[] = [];
    connection.watchOpenedOn((openedOn) => openedOnSeen.push(openedOn));
    await messagesDelivered();
    const openedAnswer = await connection.openView("acme-dj:deck", { kind: "file", file: "/set/crate.m3u" });
    const notOpenedAnswer = await connection.openView("acme-dj:nowhere", { kind: "file", file: "/set/crate.m3u" });
    await messagesDelivered();

    expect(openedAnswer).toEqual({ kind: "done" });
    expect(notOpenedAnswer).toEqual({ kind: "refused", because: "No area shows acme-dj:nowhere." });
    expect(viewsOpened.map((opened) => opened.viewTypeId)).toEqual(["acme-dj:deck", "acme-dj:nowhere"]);
    expect(openedOnSeen).toEqual([null, { kind: "file", file: "/set/crate.m3u", opening_id: "opening-1" }]);
  });

  it("tells the view where its own header row lies after Studio's view-type menu, and again when the menu's width changes", async () => {
    const { connection, headerRow } = await connectedView(DJ_DECK_MANIFEST, {});
    const headerRowsSeen: ViewHeaderRow[] = [];
    connection.watchHeaderRow((seen) => headerRowsSeen.push(seen));
    await messagesDelivered();
    headerRow.publish({ leading_inset_px: 96, height_px: 30 });
    await messagesDelivered();

    expect(headerRowsSeen).toEqual([
      { leading_inset_px: 120, height_px: 30 },
      { leading_inset_px: 96, height_px: 30 },
    ]);
  });

  it("expands the view's area and puts the layout back when the view asks, telling it each time", async () => {
    const { connection, isExpanded } = await connectedView(DJ_DECK_MANIFEST, {});
    const expansionsSeen: boolean[] = [];
    connection.watchAreaExpansion((seen) => expansionsSeen.push(seen));
    await messagesDelivered();

    expect(await connection.expandTheArea(true)).toEqual({ kind: "done" });
    expect(isExpanded.readLatest()).toBe(true);
    isExpanded.publish(false);
    await messagesDelivered();
    expect(expansionsSeen).toEqual([false, true, false]);
  });

  it("reads a project file, saying why in the reader's words when it was not read", async () => {
    const { connection } = await connectedView(DJ_DECK_MANIFEST, {});

    expect(await connection.readProjectFile("/set/project.py")).toEqual({ kind: "read", file_read: COMP_FILE_READ });
    expect(await connection.readProjectFile("/elsewhere.py")).toEqual({ kind: "not_read", because: "/elsewhere.py is not in the project." });
  });

  it("starts a Python language server for the watch, carries its messages both ways, and stops it with the watch", async () => {
    const { connection, languageServers, languageServerMessagesSent } = await connectedView(DJ_DECK_MANIFEST, {});
    const eventsSeen: PythonLanguageServerConnectionEvent[] = [];
    const languageServer = connection.connectToPythonLanguageServer("/set", (event) => eventsSeen.push(event));
    await messagesDelivered();
    languageServer.send({ jsonrpc: "2.0", id: 1, method: "initialize" });
    languageServers[0]?.onEvent({ kind: "message", message: { jsonrpc: "2.0", id: 1, result: {} } });
    await messagesDelivered();
    languageServer.close();
    await messagesDelivered();

    expect(languageServers.map((opened) => [opened.projectFolder, opened.closed])).toEqual([["/set", true]]);
    expect(languageServerMessagesSent).toEqual([{ jsonrpc: "2.0", id: 1, method: "initialize" }]);
    expect(eventsSeen).toEqual([{ kind: "message", message: { jsonrpc: "2.0", id: 1, result: {} } }]);
  });

  it("ignores a message that is not the contract's, and answers the next one", async () => {
    const host = recordingHostServices();
    const channel = new MessageChannel();
    const bridge = new TatolabViewBridge(channel.port1, "acme-dj:deck", DJ_DECK_MANIFEST, host.hostServices, recordingAreaServices(undefined).areaServices);
    bridgesOpen.push(bridge);
    const connecting = connectToTatoAppOverPort(channel.port2);
    bridge.start();
    const connection = await connecting;
    connectionsOpen.push(connection);
    channel.port2.postMessage({ kind: "ask", ask_id: 99, ask: { kind: "delete_everything" } });
    channel.port2.postMessage({ kind: "watch", watch_id: "one", subject: { kind: "selection" } });

    expect(await connection.select({ kind: "nothing" })).toEqual({ kind: "done" });
    expect(host.selectionsAsked).toEqual([{ kind: "nothing" }]);
  });
});
