import type { ListedComp } from "@tatolab/tato-app-view-sdk/studio_readings";
import { Effect } from "effect";
import { expect, test } from "vitest";
import type { BeatAsAPresenterFindsIt, PinType, PortViewerEvent, PortViewerImageFrameFacts } from "../shared/tatolab_backend_contract.js";
import { RuntimeViewerCallFailed, type OpenedRuntimeViewer, type RuntimeViewerConnection, type RuntimeViewerTarget } from "./runtime_viewer_control_connection.js";
import { failedWith, succeeded, type Result } from "./result.js";
import type { ImageFrameNotHandedOver } from "./runtime_port_viewer_reads.js";
import { PORT_VIEWER_REOPEN_AFTER_MS, RuntimePortViewers, type WindowShowingPortViewers } from "./runtime_port_viewers.js";
import type { RuntimeViewerChannelReaderOfTheAddon, RuntimeViewerImageFrame, RuntimeViewerMessageRead, SharedTextureImportOfARuntimeViewerFrame } from "./runtime_viewer_image_frame_import.js";
import type { TatolabAppLog } from "./tatolab_app_log.js";

const SILENT_TATOLAB_APP_LOG: TatolabAppLog = { error: () => undefined, warn: () => undefined, info: () => undefined, debug: () => undefined };

const CAMERA_VIDEO = { comp: "studio", node_id: "camera-id", port: "video" };

/** The pin type the stand-in runtime's `open_viewer` answers for each port it types; it answers none for any other. */
const PIN_TYPE_ANSWERED_BY_PORT: Readonly<Record<string, PinType>> = { video: { type: "texture" }, audio: { type: "audio" }, level: { type: "float" } };

const DMA_BUF_FRAME: RuntimeViewerImageFrame = {
  heldFrameId: 3,
  width: 640,
  height: 480,
  formatWireName: "bgra32",
  electronPixelFormat: "bgra",
  bytesPerRow: 2560,
  dmaBufPlanes: [{ fd: 40, stride: 2560, offset: 0, size: 1_228_800 }],
  dmaBufModifier: "0",
  cpuReadBytes: null,
  readByTheCpuBecause: null,
  ioSurface: null,
  ntHandle: null,
  colorSpaceId: 1,
  colorSpaceName: "sRGB - Display",
  colorSpaceEncoding: "sdr-video",
  holds8BitChannels: true,
};

/** What the window is told of `DMA_BUF_FRAME`'s color. */
const DMA_BUF_FRAME_PICTURE = { color_space: { names: "a_color_space", name: "sRGB - Display", encoding: "sdr-video" }, holds_8_bit_channels: true, shown_through: "stored_values" } as const;

function listedStudioComp(state: string, action: string | null): ListedComp {
  return {
    comp: CAMERA_VIDEO.comp,
    project_id: CAMERA_VIDEO.comp,
    display_name: "studio",
    location: null,
    state,
    node_count: state === "running" ? 2 : null,
    failed_because: null,
    capture_devices_whose_access_was_never_asked_for: [], time_held: false, condition: null,
    action,
    step: null,
  };
}

const NO_DESCRIPTOR_READING = { startsGroup: true, channelsBlock: null, packetsCodec: null, arrayAttributes: null, recordsJson: null, unreadableBecause: null };

function imageMessage(imageFrame: RuntimeViewerImageFrame): RuntimeViewerMessageRead {
  return { messageLayout: "image_frame", timestampNs: 1_000_000, skippedSinceLastRead: 2, imageFrame, payload: null, ...NO_DESCRIPTOR_READING };
}

class FakeChannelReader implements RuntimeViewerChannelReaderOfTheAddon {
  readonly messagesToRead: (RuntimeViewerMessageRead | null | Error)[] = [];
  readonly releasedHeldFrameIds: number[] = [];
  closed = false;
  readsMade = 0;
  tellAWriteCame: ((failure: Error | null) => void) | null = null;
  followRefusal: Error | null = null;

  readLatestMessage(): Promise<RuntimeViewerMessageRead | null> {
    this.readsMade += 1;
    const next = this.messagesToRead.shift() ?? null;
    return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
  }

  readEveryMessage(): Promise<RuntimeViewerMessageRead[]> {
    this.readsMade += 1;
    const messagesReadNow: RuntimeViewerMessageRead[] = [];
    for (let next = this.messagesToRead.shift(); next !== undefined; next = this.messagesToRead.shift()) {
      if (next instanceof Error) return Promise.reject(next);
      if (next !== null) messagesReadNow.push(next);
    }
    return Promise.resolve(messagesReadNow);
  }

  followWrites(tellAWriteCame: (failure: Error | null) => void): void {
    if (this.followRefusal !== null) throw this.followRefusal;
    this.tellAWriteCame = tellAWriteCame;
  }

  releaseHeldImageFrame(heldFrameId: number): void {
    this.releasedHeldFrameIds.push(heldFrameId);
  }

  close(): void {
    this.closed = true;
  }
}

class FakeViewerConnection implements RuntimeViewerConnection {
  readonly openedTargets: RuntimeViewerTarget[] = [];
  readonly closedViewers: string[] = [];
  readonly presentationsReported: Parameters<RuntimeViewerConnection["reportPresentation"]>[0][] = [];
  openRefusal: string | null = null;
  /** A defect each open dies of, as a call that breaks rather than answers. */
  openBreaksWith: Error | null = null;
  private heldOpens: (() => void)[] | null = null;
  private whyItClosedOnce: string | null = null;
  private readonly closedListeners: ((whyItClosed: string) => void)[] = [];

  /** Hold every open from now on until `releaseHeldOpens`, as a runtime slow to answer `open_viewer`. */
  holdOpens(): void {
    this.heldOpens = [];
  }

  releaseHeldOpens(): void {
    const heldOpens = this.heldOpens ?? [];
    this.heldOpens = null;
    for (const release of heldOpens) release();
  }

  openViewer(target: RuntimeViewerTarget): Effect.Effect<OpenedRuntimeViewer, RuntimeViewerCallFailed> {
    const answered = Effect.callback<void>((resume) => {
      if (this.heldOpens === null) resume(Effect.void);
      else this.heldOpens.push(() => resume(Effect.void));
    });
    return answered.pipe(Effect.andThen(this.openAnswered(target)));
  }

  private openAnswered(target: RuntimeViewerTarget): Effect.Effect<OpenedRuntimeViewer, RuntimeViewerCallFailed> {
    return Effect.suspend(() => {
      this.openedTargets.push(target);
      if (this.openBreaksWith !== null) return Effect.die(this.openBreaksWith);
      if (this.openRefusal !== null) return Effect.fail(new RuntimeViewerCallFailed({ words: this.openRefusal, theRuntimeRefusedIt: true }));
      return Effect.succeed({
        viewer: `${target.project_id}/${target.node_id}/${target.port}`,
        project_id: target.project_id,
        node_id: target.node_id,
        node_name: target.node_id.replace(/-id$/, ""),
        port: target.port,
        iceoryx2_domain_root: "/tmp/tatolab/iceoryx2",
        channel: `${target.comp}/${target.node_id}/${target.port}`,
        wake_service: `${target.node_id}/notify`,
        pin_type: PIN_TYPE_ANSWERED_BY_PORT[target.port] ?? null,
        viewer_reads: target.port === "audio" ? "every_message" : "latest_message",
        display_view: target.display_view === undefined ? null : { ...target.display_view, color_space: "sRGB - Display" },
        surface_share_address: "/tmp/tatolab/surface-share.sock",
      });
    });
  }

  closeViewer(viewer: string): Effect.Effect<string, RuntimeViewerCallFailed> {
    return Effect.sync(() => {
      this.closedViewers.push(viewer);
      return viewer;
    });
  }

  reportPresentation(presentation: Parameters<RuntimeViewerConnection["reportPresentation"]>[0]): Effect.Effect<BeatAsAPresenterFindsIt, RuntimeViewerCallFailed> {
    return Effect.sync(() => {
      this.presentationsReported.push(presentation);
      return "driven_by_this_presenter";
    });
  }

  get whyItClosed(): Effect.Effect<string> {
    return Effect.callback<string>((resume) => {
      if (this.whyItClosedOnce !== null) resume(Effect.succeed(this.whyItClosedOnce));
      else this.closedListeners.push((why) => resume(Effect.succeed(why)));
    });
  }

  get isOpen(): Effect.Effect<boolean> {
    return Effect.sync(() => this.whyItClosedOnce === null);
  }

  get close(): Effect.Effect<void> {
    return Effect.sync(() => this.closeBecause("closed by the app"));
  }

  isOpenNow(): boolean {
    return this.whyItClosedOnce === null;
  }

  dropByTheRuntime(whyItClosed: string): void {
    this.closeBecause(whyItClosed);
  }

  private closeBecause(why: string): void {
    if (this.whyItClosedOnce !== null) return;
    this.whyItClosedOnce = why;
    for (const listener of this.closedListeners.splice(0)) listener(why);
  }
}

class FakeWindowShowingPortViewers implements WindowShowingPortViewers {
  readonly portViewerEvents: PortViewerEvent[] = [];
  /** What Electron answers each frame's import with, in words, or `null` where it imports them. */
  importRefusal: string | null = null;
  readonly imageFramesReceived: { imageFrame: SharedTextureImportOfARuntimeViewerFrame; frameFacts: PortViewerImageFrameFacts; letGo: () => void }[] = [];

  sendTheWindowAPortViewerEvent(event: PortViewerEvent): void {
    this.portViewerEvents.push(event);
  }

  sendTheWindowAnImageFrame(imageFrame: SharedTextureImportOfARuntimeViewerFrame, frameFacts: PortViewerImageFrameFacts, whenTheWindowLetsGo: () => void): Promise<Result<void, ImageFrameNotHandedOver>> {
    if (this.importRefusal !== null) {
      whenTheWindowLetsGo();
      return Promise.resolve(failedWith({ kind: "electron_did_not_import_it", words: this.importRefusal }));
    }
    this.imageFramesReceived.push({ imageFrame, frameFacts, letGo: whenTheWindowLetsGo });
    return Promise.resolve(succeeded(undefined));
  }
}

/** Let every fiber the port viewers forked run to its next wait: a shared opening runs in a fiber of its own, a few turns of the event loop after the one that asked for it. */
async function settle(): Promise<void> {
  for (let turn = 0; turn < 5; turn += 1) await new Promise((settled) => setImmediate(settled));
}

function harness() {
  const connections: FakeViewerConnection[] = [];
  const channelReaders: FakeChannelReader[] = [];
  const waits: { afterMs: number; then: () => void }[] = [];
  let addonRefusal: string | null = null;
  let followRefusal: Error | null = null;
  let heldConnectionOpenings: (() => void)[] | null = null;
  let openRefusalOfEachNewConnection: string | null = null;
  const clock = { nowMs: 0 };
  const projectStatesTheRuntimeLists = new Map([[CAMERA_VIDEO.comp, "running"]]);
  const runtimePortViewers = new RuntimePortViewers({
    openTheViewerConnection: Effect.callback<void>((resume) => {
      if (heldConnectionOpenings === null) resume(Effect.void);
      else heldConnectionOpenings.push(() => resume(Effect.void));
    }).pipe(
      Effect.andThen(
        Effect.sync(() => {
          const connection = new FakeViewerConnection();
          connection.openRefusal = openRefusalOfEachNewConnection;
          connections.push(connection);
          return connection;
        }),
      ),
    ),
    openAChannelReader: () => {
      if (addonRefusal !== null) return failedWith(addonRefusal);
      const channelReader = new FakeChannelReader();
      channelReader.followRefusal = followRefusal;
      channelReaders.push(channelReader);
      return succeeded(channelReader);
    },
    viewerProcessId: 4242,
    waitBeforeReopening: Effect.callback<void>((resume) => {
      waits.push({ afterMs: PORT_VIEWER_REOPEN_AFTER_MS, then: () => resume(Effect.void) });
    }),
    projectStateTheRuntimeListsNow: (comp) => projectStatesTheRuntimeLists.get(comp) ?? null,
    projectIdTheRuntimeListsNow: (comp) => comp,
    monotonicNowMs: () => clock.nowMs,
    tatolabAppLog: SILENT_TATOLAB_APP_LOG,
  });
  const writeAndSettle = async () => {
    for (const channelReader of channelReaders) if (!channelReader.closed) channelReader.tellAWriteCame?.(null);
    await settle();
  };
  return {
    runtimePortViewers,
    connections,
    channelReaders,
    waits,
    clock,
    writeAndSettle,
    /** Hold every connection opening from now on until `releaseHeldConnectionOpenings`, as a runtime slow to accept the connection. */
    holdConnectionOpenings: () => {
      heldConnectionOpenings = [];
    },
    releaseHeldConnectionOpenings: () => {
      const held = heldConnectionOpenings ?? [];
      heldConnectionOpenings = null;
      for (const release of held) release();
    },
    /** Refuse every open on each connection opened from now on, in `refusal`'s words. */
    refuseOpensOnNewConnections: (refusal: string) => {
      openRefusalOfEachNewConnection = refusal;
    },
    refuseInTheAddon: (refusal: string) => {
      addonRefusal = refusal;
    },
    refuseToFollowWrites: (refusal: Error) => {
      followRefusal = refusal;
    },
    projectStatesTheRuntimeLists,
  };
}

test("a_port_viewer_opens_a_runtime_viewer_as_the_main_process_reads_its_latest_message_and_follows_its_writes", async () => {
  const { runtimePortViewers, connections, channelReaders } = harness();

  const opened = await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, new FakeWindowShowingPortViewers());
  await settle();

  expect(opened).toEqual({ ok: true, value: { port_viewer: "port-viewer-1" } });
  expect(connections[0]?.openedTargets).toEqual([{ ...CAMERA_VIDEO, project_id: "studio", viewer_process_id: 4242 }]);
  expect(channelReaders[0]?.readsMade).toBe(1);
  expect(channelReaders[0]?.tellAWriteCame).not.toBeNull();
});

test("a_port_viewer_reads_once_per_write_and_reads_again_after_a_write_that_came_during_a_read", async () => {
  const { runtimePortViewers, channelReaders } = harness();
  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, new FakeWindowShowingPortViewers());
  await settle();
  const channelReader = channelReaders[0];

  channelReader?.tellAWriteCame?.(null);
  channelReader?.tellAWriteCame?.(null);
  channelReader?.tellAWriteCame?.(null);
  await settle();

  expect(channelReader?.readsMade).toBe(3);
  await settle();
  expect(channelReader?.readsMade).toBe(3);
});

test("a_port_viewer_whose_writes_cannot_be_followed_does_not_open_and_closes_its_reader_and_runtime_viewer", async () => {
  const { runtimePortViewers, connections, channelReaders, refuseToFollowWrites } = harness();
  refuseToFollowWrites(new Error("this viewer's writes are already followed"));

  const opened = await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, new FakeWindowShowingPortViewers());

  expect(opened.ok).toBe(false);
  expect(channelReaders[0]?.closed).toBe(true);
  expect(connections[0]?.closedViewers).toEqual(["studio/camera-id/video"]);
});

test("a_viewer_that_stops_hearing_writes_ends_every_port_viewer_of_that_port", async () => {
  const { runtimePortViewers, channelReaders } = harness();
  const windowShowingPortViewers = new FakeWindowShowingPortViewers();
  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, windowShowingPortViewers);
  await settle();

  channelReaders[0]?.tellAWriteCame?.(new Error("the viewer stopped hearing writes: the event service went away"));

  expect(windowShowingPortViewers.portViewerEvents).toEqual([
    { port_viewer: "port-viewer-1", kind: "ended", because: "The viewer stopped reading camera › video: the viewer stopped hearing writes: the event service went away", recovery: "shows_once_the_node_runs" },
  ]);
  expect(channelReaders[0]?.closed).toBe(true);
});

test("two_windows_viewing_one_port_share_one_runtime_viewer_and_one_connection", async () => {
  const { runtimePortViewers, connections, channelReaders } = harness();

  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, new FakeWindowShowingPortViewers());
  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, new FakeWindowShowingPortViewers());
  await runtimePortViewers.openAPortViewer({ ...CAMERA_VIDEO, port: "depth" }, new FakeWindowShowingPortViewers());

  expect(connections).toHaveLength(1);
  expect(connections[0]?.openedTargets.map((target) => target.port)).toEqual(["video", "depth"]);
  expect(channelReaders).toHaveLength(2);
});

const SDR_VIEW = { display: "sRGB - Display", view: "ACES 2.0 - SDR 100 nits (Rec.709)" };

test("a_port_viewed_as_written_and_through_a_display_view_is_two_runtime_viewers_each_on_a_connection_of_its_own", async () => {
  const { runtimePortViewers, connections, channelReaders } = harness();
  const asWritten = new FakeWindowShowingPortViewers();
  const throughTheView = new FakeWindowShowingPortViewers();

  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, asWritten);
  await runtimePortViewers.openAPortViewer({ ...CAMERA_VIDEO, display_view: SDR_VIEW }, throughTheView);
  await runtimePortViewers.openAPortViewer({ ...CAMERA_VIDEO, port: "depth", display_view: SDR_VIEW }, throughTheView);

  expect(connections).toHaveLength(2);
  expect(connections[0]?.openedTargets).toEqual([{ ...CAMERA_VIDEO, project_id: "studio", viewer_process_id: 4242 }]);
  expect(connections[1]?.openedTargets).toEqual([
    { ...CAMERA_VIDEO, project_id: "studio", viewer_process_id: 4242, display_view: SDR_VIEW },
    { ...CAMERA_VIDEO, project_id: "studio", port: "depth", viewer_process_id: 4242, display_view: SDR_VIEW },
  ]);
  expect(channelReaders).toHaveLength(3);

  channelReaders[0]?.messagesToRead.push(imageMessage(DMA_BUF_FRAME));
  channelReaders[1]?.messagesToRead.push(imageMessage({ ...DMA_BUF_FRAME, heldFrameId: 4 }));
  channelReaders[0]?.tellAWriteCame?.(null);
  channelReaders[1]?.tellAWriteCame?.(null);
  await settle();
  expect(asWritten.imageFramesReceived.map((received) => received.frameFacts.picture.shown_through)).toEqual(["stored_values"]);
  expect(throughTheView.imageFramesReceived.map((received) => [received.frameFacts.port_viewer, received.frameFacts.picture.shown_through])).toEqual([["port-viewer-2", "display_view"]]);

  runtimePortViewers.closeAPortViewer("port-viewer-2", throughTheView);
  await settle();
  expect(connections[1]?.closedViewers).toEqual(["studio/camera-id/video"]);
  expect(connections[1]?.isOpenNow()).toBe(true);
  expect(connections[0]?.closedViewers).toEqual([]);
  expect(channelReaders[0]?.closed).toBe(false);

  // The display view's connection closes with its last viewer; the one as written stays.
  runtimePortViewers.closeAPortViewer("port-viewer-3", throughTheView);
  runtimePortViewers.closeAPortViewer("port-viewer-1", asWritten);
  await settle();
  expect(connections.map((connection) => connection.isOpenNow())).toEqual([true, false]);
  await runtimePortViewers.openAPortViewer({ ...CAMERA_VIDEO, display_view: SDR_VIEW }, throughTheView);
  expect(connections).toHaveLength(3);
  expect(connections[2]?.openedTargets).toEqual([{ ...CAMERA_VIDEO, project_id: "studio", viewer_process_id: 4242, display_view: SDR_VIEW }]);
});

test("a_display_view_connection_whose_open_the_runtime_refuses_closes_and_the_one_as_written_stays", async () => {
  const { runtimePortViewers, connections, refuseOpensOnNewConnections } = harness();
  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, new FakeWindowShowingPortViewers());
  refuseOpensOnNewConnections("open_viewer failed: the setup has no view `Filmic`");
  const refusing = runtimePortViewers.openAPortViewer({ ...CAMERA_VIDEO, display_view: { display: "sRGB - Display", view: "Filmic" } }, new FakeWindowShowingPortViewers());
  expect(await refusing).toEqual({ ok: false, failure: expect.stringContaining("no view `Filmic`") });
  await settle();
  expect(connections.map((connection) => connection.isOpenNow())).toEqual([true, false]);
});

test("a_display_view_port_viewer_closed_while_its_port_reopens_lets_its_connections_go", async () => {
  const { runtimePortViewers, connections, waits, refuseOpensOnNewConnections } = harness();
  const throughTheView = new FakeWindowShowingPortViewers();
  await runtimePortViewers.openAPortViewer({ ...CAMERA_VIDEO, display_view: SDR_VIEW }, throughTheView);

  connections[0]?.dropByTheRuntime("the runtime restarted");
  refuseOpensOnNewConnections("open_viewer failed: the runtime is starting");
  await settle();
  waits[0]?.then();
  await settle();
  expect(connections).toHaveLength(2);
  expect(throughTheView.portViewerEvents.at(-1)).toEqual({ port_viewer: "port-viewer-1", kind: "reopening", because: "open_viewer failed: the runtime is starting" });

  runtimePortViewers.closeAPortViewer("port-viewer-1", throughTheView);
  await settle();
  expect(connections.map((connection) => connection.isOpenNow())).toEqual([false, false]);
});

test("a_display_view_port_viewer_closed_while_its_reopening_is_still_opening_lets_its_connection_go_once_the_opening_ends", async () => {
  const { runtimePortViewers, connections, waits, holdConnectionOpenings, releaseHeldConnectionOpenings } = harness();
  const throughTheView = new FakeWindowShowingPortViewers();
  await runtimePortViewers.openAPortViewer({ ...CAMERA_VIDEO, display_view: SDR_VIEW }, throughTheView);

  connections[0]?.dropByTheRuntime("the runtime restarted");
  await settle();
  holdConnectionOpenings();
  waits[0]?.then();
  await settle();
  runtimePortViewers.closeAPortViewer("port-viewer-1", throughTheView);
  await settle();
  releaseHeldConnectionOpenings();
  await settle();
  expect(connections).toHaveLength(2);
  expect(connections.map((connection) => connection.isOpenNow())).toEqual([false, false]);
});

test("a_display_view_port_whose_reopening_ends_lets_its_connection_go", async () => {
  const { runtimePortViewers, connections, waits, refuseInTheAddon } = harness();
  const throughTheView = new FakeWindowShowingPortViewers();
  await runtimePortViewers.openAPortViewer({ ...CAMERA_VIDEO, display_view: SDR_VIEW }, throughTheView);

  connections[0]?.dropByTheRuntime("the runtime restarted");
  refuseInTheAddon("the addon cannot read this channel");
  await settle();
  waits[0]?.then();
  await settle();
  expect(throughTheView.portViewerEvents.at(-1)).toMatchObject({ kind: "ended", recovery: "open_the_port_again" });
  expect(connections.map((connection) => connection.isOpenNow())).toEqual([false, false]);
});

test("a_dropped_display_view_connection_reopens_only_the_viewers_it_held", async () => {
  const { runtimePortViewers, connections, channelReaders, waits } = harness();
  const asWritten = new FakeWindowShowingPortViewers();
  const throughTheView = new FakeWindowShowingPortViewers();
  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, asWritten);
  await runtimePortViewers.openAPortViewer({ ...CAMERA_VIDEO, display_view: SDR_VIEW }, throughTheView);

  connections[1]?.dropByTheRuntime("the display view's connection closed");
  await settle();

  expect(asWritten.portViewerEvents).toEqual([]);
  expect(throughTheView.portViewerEvents).toEqual([{ port_viewer: "port-viewer-2", kind: "reopening", because: "the display view's connection closed" }]);
  expect(channelReaders.map((channelReader) => channelReader.closed)).toEqual([false, true]);
  waits[0]?.then();
  await settle();
  expect(connections).toHaveLength(3);
  expect(connections[2]?.openedTargets).toEqual([{ ...CAMERA_VIDEO, project_id: "studio", viewer_process_id: 4242, display_view: SDR_VIEW }]);

  runtimePortViewers.closeEveryPortViewer();
  await settle();
  expect(connections.map((connection) => connection.isOpenNow())).toEqual([false, false, false]);
});

test("an_image_frame_reaches_every_window_and_is_released_once_the_last_lets_go", async () => {
  const { runtimePortViewers, channelReaders, writeAndSettle } = harness();
  const firstWindow = new FakeWindowShowingPortViewers();
  const secondWindow = new FakeWindowShowingPortViewers();
  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, firstWindow);
  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, secondWindow);
  const channelReader = channelReaders[0];
  channelReader?.messagesToRead.push(imageMessage(DMA_BUF_FRAME));

  await writeAndSettle();

  expect(firstWindow.imageFramesReceived[0]?.frameFacts).toEqual({ port_viewer: "port-viewer-1", format_wire_name: "bgra32", picture: DMA_BUF_FRAME_PICTURE, skipped_since_last_read: 2 });
  expect(secondWindow.imageFramesReceived[0]?.imageFrame.codedSize).toEqual({ width: 640, height: 480 });
  firstWindow.imageFramesReceived[0]?.letGo();
  expect(channelReader?.releasedHeldFrameIds).toEqual([]);
  secondWindow.imageFramesReceived[0]?.letGo();
  expect(channelReader?.releasedHeldFrameIds).toEqual([3]);
});

test("a_port_viewer_whose_frames_electron_keeps_refusing_ends_saying_why_rather_than_freeze", async () => {
  const { runtimePortViewers, channelReaders, clock, writeAndSettle } = harness();
  const windowShowingPortViewers = new FakeWindowShowingPortViewers();
  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, windowShowingPortViewers);
  const anotherFrameAt = async (nowMs: number) => {
    clock.nowMs = nowMs;
    channelReaders[0]?.messagesToRead.push(imageMessage(DMA_BUF_FRAME));
    await writeAndSettle();
  };

  windowShowingPortViewers.importRefusal = "GPU is not available";
  await anotherFrameAt(0);
  windowShowingPortViewers.importRefusal = null;
  await anotherFrameAt(1_900);
  windowShowingPortViewers.importRefusal = "GPU is not available";
  await anotherFrameAt(2_100);
  await anotherFrameAt(4_000);
  expect(windowShowingPortViewers.portViewerEvents).toEqual([]);

  await anotherFrameAt(4_100);
  expect(windowShowingPortViewers.portViewerEvents).toMatchObject([{ kind: "ended", recovery: "open_the_port_again" }]);
  expect(JSON.stringify(windowShowingPortViewers.portViewerEvents)).toContain("GPU is not available");
});

test("a_frame_that_crossed_as_cpu_memory_reaches_the_window_as_its_pixels_and_is_released_at_once", async () => {
  const { runtimePortViewers, channelReaders, writeAndSettle } = harness();
  const windowShowingPortViewers = new FakeWindowShowingPortViewers();
  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, windowShowingPortViewers);
  const cpuReadBytes = Buffer.from([9, 8, 7, 6]);
  channelReaders[0]?.messagesToRead.push(imageMessage({ ...DMA_BUF_FRAME, dmaBufPlanes: null, dmaBufModifier: null, cpuReadBytes }));

  await writeAndSettle();

  expect(windowShowingPortViewers.portViewerEvents).toEqual([
    {
      port_viewer: "port-viewer-1",
      kind: "image_pixels",
      width: 640, height: 480,
      format_wire_name: "bgra32",
      picture: DMA_BUF_FRAME_PICTURE,
      bytes_per_row: 2560,
      pixels: new Uint8Array([9, 8, 7, 6]),
      timestamp_microseconds: 1_000,
      skipped_since_last_read: 2,
    },
  ]);
  expect(channelReaders[0]?.releasedHeldFrameIds).toEqual([3]);
});

test("a_port_viewers_next_pixels_wait_until_the_window_that_opened_it_has_taken_the_last_while_another_windows_go_on", async () => {
  const { runtimePortViewers, channelReaders, writeAndSettle } = harness();
  const slowWindow = new FakeWindowShowingPortViewers();
  const quickWindow = new FakeWindowShowingPortViewers();
  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, slowWindow);
  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, quickWindow);

  for (let written = 0; written < 3; written += 1) {
    channelReaders[0]?.messagesToRead.push(imageMessage({ ...DMA_BUF_FRAME, dmaBufPlanes: null, dmaBufModifier: null, cpuReadBytes: Buffer.from([9, 8, 7, 6]) }));
    await writeAndSettle();
    runtimePortViewers.noticePicturePixelsTaken("port-viewer-2", quickWindow);
    runtimePortViewers.noticePicturePixelsTaken("port-viewer-1", quickWindow);
  }
  expect(quickWindow.portViewerEvents).toHaveLength(3);
  expect(slowWindow.portViewerEvents).toHaveLength(1);

  runtimePortViewers.noticePicturePixelsTaken("port-viewer-1", slowWindow);
  expect(slowWindow.portViewerEvents).toHaveLength(2);
});

test("a_frame_electron_cannot_import_and_that_has_no_pixels_ends_the_port_viewer_saying_why", async () => {
  const { runtimePortViewers, channelReaders, writeAndSettle } = harness();
  const windowShowingPortViewers = new FakeWindowShowingPortViewers();
  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, windowShowingPortViewers);
  channelReaders[0]?.messagesToRead.push(imageMessage({ ...DMA_BUF_FRAME, formatWireName: "rgba64", electronPixelFormat: null }));

  await writeAndSettle();

  expect(windowShowingPortViewers.portViewerEvents).toEqual([{ port_viewer: "port-viewer-1", kind: "ended", because: "Electron cannot import a rgba64 frame as a shared texture", recovery: "open_the_port_again" }]);
  expect(channelReaders[0]?.closed).toBe(true);
});

test("a_message_of_another_kind_reaches_the_window_read_by_its_kind_with_the_pin_type_open_viewer_answered", async () => {
  const { runtimePortViewers, channelReaders, writeAndSettle } = harness();
  const windowShowingPortViewers = new FakeWindowShowingPortViewers();
  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, windowShowingPortViewers);
  channelReaders[0]?.messagesToRead.push({ messageLayout: "records_message", timestampNs: 5, skippedSinceLastRead: 0, imageFrame: null, payload: Buffer.alloc(48), ...NO_DESCRIPTOR_READING, recordsJson: '{"label":"face"}' });

  await writeAndSettle();

  expect(windowShowingPortViewers.portViewerEvents).toEqual([
    { port_viewer: "port-viewer-1", kind: "message", reading: { message: "records_message", record: { label: "face" } }, pin_type: { type: "texture" }, skipped_since_last_read: 0 },
  ]);
});

test("a_typed_number_ports_latest_message_reaches_the_window_with_its_pin_type_and_an_untyped_ports_with_none", async () => {
  const { runtimePortViewers, channelReaders, writeAndSettle } = harness();
  const windowShowingTheLevel = new FakeWindowShowingPortViewers();
  const windowShowingTheDetections = new FakeWindowShowingPortViewers();
  await runtimePortViewers.openAPortViewer({ ...CAMERA_VIDEO, port: "level" }, windowShowingTheLevel);
  await runtimePortViewers.openAPortViewer({ ...CAMERA_VIDEO, port: "detections" }, windowShowingTheDetections);
  channelReaders[0]?.messagesToRead.push({ messageLayout: "records_message", timestampNs: 5, skippedSinceLastRead: 0, imageFrame: null, payload: Buffer.alloc(8), ...NO_DESCRIPTOR_READING, recordsJson: "0.5" });
  channelReaders[1]?.messagesToRead.push({ messageLayout: "records_message", timestampNs: 5, skippedSinceLastRead: 0, imageFrame: null, payload: Buffer.alloc(8), ...NO_DESCRIPTOR_READING, recordsJson: '{"label":"face"}' });

  await writeAndSettle();

  expect(windowShowingTheLevel.portViewerEvents).toEqual([{ port_viewer: "port-viewer-1", kind: "message", reading: { message: "records_message", record: 0.5 }, pin_type: { type: "float" }, skipped_since_last_read: 0 }]);
  expect(windowShowingTheDetections.portViewerEvents).toEqual([
    { port_viewer: "port-viewer-2", kind: "message", reading: { message: "records_message", record: { label: "face" } }, pin_type: null, skipped_since_last_read: 0 },
  ]);
});

test("a_viewer_the_runtime_says_reads_every_message_hands_each_message_of_a_read_to_the_window_in_order", async () => {
  const { runtimePortViewers, channelReaders, writeAndSettle } = harness();
  const windowShowingPortViewers = new FakeWindowShowingPortViewers();
  await runtimePortViewers.openAPortViewer({ ...CAMERA_VIDEO, port: "audio" }, windowShowingPortViewers);
  const recordOf = (frame: number) => ({ messageLayout: "records_message", timestampNs: frame, skippedSinceLastRead: 0, imageFrame: null, payload: Buffer.alloc(8), ...NO_DESCRIPTOR_READING, recordsJson: `{"frame":${frame}}` });
  channelReaders[0]?.messagesToRead.push(recordOf(1), recordOf(2), recordOf(3));

  await writeAndSettle();

  expect(windowShowingPortViewers.portViewerEvents.map((portViewerEvent) => portViewerEvent.kind === "message" && portViewerEvent.reading)).toEqual([
    { message: "records_message", record: { frame: 1 } },
    { message: "records_message", record: { frame: 2 } },
    { message: "records_message", record: { frame: 3 } },
  ]);
});

test("a_windows_refresh_is_reported_as_the_windows_own_on_the_project_its_port_viewer_shows_and_refused_from_any_other_window", async () => {
  const { runtimePortViewers, connections } = harness();
  const studioWindow = new FakeWindowShowingPortViewers();
  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, studioWindow);
  await settle();
  const presentation = { port_viewer: "port-viewer-1", sequence: 7, presented_at_ns: 10, sent_at_ns: 12 };

  expect(await runtimePortViewers.reportAPresentation(presentation, studioWindow, 3)).toEqual(succeeded("driven_by_this_presenter"));
  const reported = [{ project_id: "studio", presenter: "tato-app-4242/window-3", sequence: 7, presented_at_ns: 10, sent_at_ns: 12 }];
  expect(connections[0]?.presentationsReported).toEqual(reported);

  const refused = failedWith("the window holds no port viewer `port-viewer-1` open");
  expect(await runtimePortViewers.reportAPresentation(presentation, new FakeWindowShowingPortViewers(), 4)).toEqual(refused);
  runtimePortViewers.closeAPortViewer("port-viewer-1", studioWindow);
  await settle();
  expect(await runtimePortViewers.reportAPresentation(presentation, studioWindow, 3)).toEqual(refused);
  expect(connections[0]?.presentationsReported).toEqual(reported);
});

test("the_runtimes_refusal_to_open_a_viewer_is_answered_in_its_own_words", async () => {
  const { runtimePortViewers, connections } = harness();
  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, new FakeWindowShowingPortViewers());
  const connection = connections[0];
  if (connection === undefined) throw new Error("the connection was not opened");
  connection.openRefusal = "no node named `mic` in project `studio`";

  const refused = await runtimePortViewers.openAPortViewer({ ...CAMERA_VIDEO, node_id: "mic-id" }, new FakeWindowShowingPortViewers());

  expect(refused).toEqual({ ok: false, failure: "no node named `mic` in project `studio`" });
});

test("a_port_viewer_opened_before_its_project_runs_waits_saying_why_and_opens_once_the_project_runs", async () => {
  const { runtimePortViewers, connections, channelReaders, waits, projectStatesTheRuntimeLists } = harness();
  const windowShowingPortViewers = new FakeWindowShowingPortViewers();
  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, windowShowingPortViewers);
  runtimePortViewers.closeThePortViewersOf(windowShowingPortViewers);
  const connection = connections[0];
  if (connection === undefined) throw new Error("the connection was not opened");
  projectStatesTheRuntimeLists.set(CAMERA_VIDEO.comp, "preparing");
  const notRunningYet = "Link error: node `camera-id` (camera) of the comp `studio` is not running, so its port `video` writes nothing yet";
  connection.openRefusal = notRunningYet;

  const waiting = await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, windowShowingPortViewers);

  expect(waiting).toEqual(succeeded({ port_viewer: "port-viewer-2" }));
  expect(waits.map((wait) => wait.afterMs)).toEqual([PORT_VIEWER_REOPEN_AFTER_MS]);
  waits[0]?.then();
  await settle();
  expect(windowShowingPortViewers.portViewerEvents).toEqual([{ port_viewer: "port-viewer-2", kind: "reopening", because: notRunningYet }]);
  expect(waits).toHaveLength(2);

  projectStatesTheRuntimeLists.set(CAMERA_VIDEO.comp, "running");
  connection.openRefusal = null;
  waits[1]?.then();
  await settle();

  expect(channelReaders).toHaveLength(2);
  expect(channelReaders[1]?.closed).toBe(false);
  expect(waits).toHaveLength(2);
});

test("a_viewer_on_a_failed_or_closing_project_is_refused_in_the_runtimes_words_rather_than_waited_out", async () => {
  const { runtimePortViewers, connections, waits, projectStatesTheRuntimeLists } = harness();
  const windowShowingPortViewers = new FakeWindowShowingPortViewers();
  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, windowShowingPortViewers);
  runtimePortViewers.closeThePortViewersOf(windowShowingPortViewers);
  const connection = connections[0];
  if (connection === undefined) throw new Error("the connection was not opened");
  connection.openRefusal = "node `camera-id` is not running";

  for (const state of ["failed", "closing"]) {
    projectStatesTheRuntimeLists.set(CAMERA_VIDEO.comp, state);
    expect(await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, windowShowingPortViewers)).toEqual({ ok: false, failure: "node `camera-id` is not running" });
  }
  expect(waits).toEqual([]);
});

test("two_windows_waiting_for_one_ports_comp_share_one_wait", async () => {
  const { runtimePortViewers, connections, waits, projectStatesTheRuntimeLists } = harness();
  const firstWindow = new FakeWindowShowingPortViewers();
  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, firstWindow);
  runtimePortViewers.closeThePortViewersOf(firstWindow);
  const connection = connections[0];
  if (connection === undefined) throw new Error("the connection was not opened");
  projectStatesTheRuntimeLists.set(CAMERA_VIDEO.comp, "preparing");
  connection.openRefusal = "node `camera-id` is not running";
  const secondWindow = new FakeWindowShowingPortViewers();

  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, firstWindow);
  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, secondWindow);
  expect(waits).toHaveLength(1);
  waits[0]?.then();
  await settle();

  expect(firstWindow.portViewerEvents).toEqual([{ port_viewer: "port-viewer-2", kind: "reopening", because: "node `camera-id` is not running" }]);
  expect(secondWindow.portViewerEvents).toEqual([{ port_viewer: "port-viewer-3", kind: "reopening", because: "node `camera-id` is not running" }]);
  expect(waits).toHaveLength(2);
});

test("a_refusal_on_a_project_that_is_not_running_from_the_addon_is_not_waited_out", async () => {
  const { runtimePortViewers, waits, refuseInTheAddon, projectStatesTheRuntimeLists } = harness();
  projectStatesTheRuntimeLists.set(CAMERA_VIDEO.comp, "preparing");
  refuseInTheAddon("this build carries no viewer addon");

  const refused = await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, new FakeWindowShowingPortViewers());

  expect(refused).toEqual({ ok: false, failure: "this build carries no viewer addon" });
  expect(waits).toEqual([]);
});

test("a_port_viewer_waiting_for_its_project_stops_waiting_when_its_window_closes_it", async () => {
  const { runtimePortViewers, connections, waits, projectStatesTheRuntimeLists } = harness();
  const windowShowingPortViewers = new FakeWindowShowingPortViewers();
  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, windowShowingPortViewers);
  runtimePortViewers.closeThePortViewersOf(windowShowingPortViewers);
  const connection = connections[0];
  if (connection === undefined) throw new Error("the connection was not opened");
  projectStatesTheRuntimeLists.set(CAMERA_VIDEO.comp, "preparing");
  connection.openRefusal = "node `camera-id` is not running";
  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, windowShowingPortViewers);
  const opensAskedBeforeClosing = connection.openedTargets.length;

  runtimePortViewers.closeThePortViewersOf(windowShowingPortViewers);
  waits[0]?.then();
  await settle();

  expect(connection.openedTargets).toHaveLength(opensAskedBeforeClosing);
  expect(waits).toHaveLength(1);
});

test("the_addons_refusal_closes_the_runtime_viewer_it_could_not_read", async () => {
  const { runtimePortViewers, connections, refuseInTheAddon } = harness();
  refuseInTheAddon('the viewer could not subscribe to studio/camera-id/video: ChannelNotOpen("studio/camera-id/video")');

  const refused = await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, new FakeWindowShowingPortViewers());

  expect(refused.ok).toBe(false);
  expect(connections[0]?.closedViewers).toEqual(["studio/camera-id/video"]);
});

test("the_runtime_viewer_closes_when_its_last_window_closes", async () => {
  const { runtimePortViewers, connections, channelReaders } = harness();
  const firstWindow = new FakeWindowShowingPortViewers();
  const secondWindow = new FakeWindowShowingPortViewers();
  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, firstWindow);
  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, secondWindow);

  runtimePortViewers.closeThePortViewersOf(firstWindow);
  expect(connections[0]?.closedViewers).toEqual([]);
  runtimePortViewers.closeThePortViewersOf(secondWindow);

  expect(connections[0]?.closedViewers).toEqual(["studio/camera-id/video"]);
  expect(channelReaders[0]?.closed).toBe(true);
});

test("a_dropped_connection_tells_the_windows_and_reopens_their_port_on_a_new_one", async () => {
  const { runtimePortViewers, connections, channelReaders, waits } = harness();
  const windowShowingPortViewers = new FakeWindowShowingPortViewers();
  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, windowShowingPortViewers);

  connections[0]?.dropByTheRuntime("the runtime stopped");
  await settle();

  expect(windowShowingPortViewers.portViewerEvents).toEqual([{ port_viewer: "port-viewer-1", kind: "reopening", because: "the runtime stopped" }]);
  expect(channelReaders[0]?.closed).toBe(true);
  expect(waits.map((wait) => wait.afterMs)).toEqual([PORT_VIEWER_REOPEN_AFTER_MS]);
  waits[0]?.then();
  await settle();

  expect(connections).toHaveLength(2);
  expect(connections[1]?.openedTargets).toEqual([{ ...CAMERA_VIDEO, project_id: "studio", viewer_process_id: 4242 }]);
  expect(channelReaders).toHaveLength(2);
});

test("a_reload_of_the_project_reopens_its_port_once_the_runtime_lists_it_without_the_project_action", async () => {
  const { runtimePortViewers, connections, channelReaders, waits } = harness();
  const windowShowingPortViewers = new FakeWindowShowingPortViewers();
  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, windowShowingPortViewers);

  runtimePortViewers.noticeStatus({ projects: [listedStudioComp("preparing", "action-reload")] });
  expect(waits).toHaveLength(0);
  runtimePortViewers.noticeStatus({ projects: [listedStudioComp("running", null)] });

  expect(windowShowingPortViewers.portViewerEvents).toEqual([
    { port_viewer: "port-viewer-1", kind: "reopening", because: "camera › video was replaced as its project loaded again." },
  ]);
  expect(channelReaders[0]?.closed).toBe(true);
  expect(connections[0]?.closedViewers).toEqual(["studio/camera-id/video"]);
  waits[0]?.then();
  await settle();

  expect(connections[0]?.openedTargets).toHaveLength(2);
  expect(channelReaders).toHaveLength(2);
});

test("a_reload_listed_preparing_then_running_reopens_the_port_once", async () => {
  const { runtimePortViewers, waits } = harness();
  const windowShowingPortViewers = new FakeWindowShowingPortViewers();
  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, windowShowingPortViewers);

  runtimePortViewers.noticeStatus({ projects: [listedStudioComp("preparing", "action-reload")] });
  runtimePortViewers.noticeStatus({ projects: [listedStudioComp("running", null)] });

  expect(windowShowingPortViewers.portViewerEvents.map((event) => event.kind)).toEqual(["reopening"]);
  expect(waits).toHaveLength(1);
});

test("a_project_listed_closing_then_closed_is_not_reopened", async () => {
  const { runtimePortViewers, waits } = harness();
  const windowShowingPortViewers = new FakeWindowShowingPortViewers();
  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, windowShowingPortViewers);

  runtimePortViewers.noticeStatus({ projects: [listedStudioComp("closing", "action-close")] });
  runtimePortViewers.noticeStatus({ projects: [listedStudioComp("closed", null)] });

  expect(windowShowingPortViewers.portViewerEvents).toEqual([]);
  expect(waits).toHaveLength(0);
});

test("a_project_listed_running_throughout_keeps_its_runtime_viewer", async () => {
  const { runtimePortViewers, channelReaders, waits } = harness();
  const windowShowingPortViewers = new FakeWindowShowingPortViewers();
  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, windowShowingPortViewers);

  runtimePortViewers.noticeStatus({ projects: [listedStudioComp("running", null)] });
  runtimePortViewers.noticeStatus({ projects: null });
  runtimePortViewers.noticeStatus({ projects: [listedStudioComp("running", null)] });

  expect(windowShowingPortViewers.portViewerEvents).toEqual([]);
  expect(channelReaders[0]?.closed).toBe(false);
  expect(waits).toHaveLength(0);
});

test("a_failed_read_ends_every_port_viewer_of_that_port", async () => {
  const { runtimePortViewers, channelReaders, writeAndSettle } = harness();
  const windowShowingPortViewers = new FakeWindowShowingPortViewers();
  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, windowShowingPortViewers);
  channelReaders[0]?.messagesToRead.push(new Error("the channel's publisher went away"));

  await writeAndSettle();

  expect(windowShowingPortViewers.portViewerEvents).toEqual([
    { port_viewer: "port-viewer-1", kind: "ended", because: "The viewer stopped reading camera › video: the channel's publisher went away", recovery: "shows_once_the_node_runs" },
  ]);
});

test("quitting_closes_the_connection_which_takes_its_viewers_with_it_and_lets_go_of_their_channels", async () => {
  const { runtimePortViewers, connections, channelReaders } = harness();
  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, new FakeWindowShowingPortViewers());

  runtimePortViewers.closeEveryPortViewer();
  await settle();

  expect(connections[0]?.isOpenNow()).toBe(false);
  expect(connections[0]?.closedViewers).toEqual([]);
  expect(channelReaders[0]?.closed).toBe(true);
});

test("a_connection_that_opens_as_the_app_quits_is_closed", async () => {
  const { runtimePortViewers, connections, holdConnectionOpenings, releaseHeldConnectionOpenings } = harness();
  holdConnectionOpenings();
  const opening = runtimePortViewers.openAPortViewer(CAMERA_VIDEO, new FakeWindowShowingPortViewers());
  await settle();

  runtimePortViewers.closeEveryPortViewer();
  releaseHeldConnectionOpenings();
  expect(await opening).toEqual({ ok: false, failure: "the app is quitting" });
  await settle();

  expect(connections).toHaveLength(1);
  expect(connections[0]?.isOpenNow()).toBe(false);
});

test("a_window_closing_its_last_viewer_of_a_port_while_another_waits_for_the_port_to_reopen_hands_the_reopened_viewer_to_the_one_waiting", async () => {
  const { runtimePortViewers, connections, channelReaders, waits, projectStatesTheRuntimeLists } = harness();
  const firstWindow = new FakeWindowShowingPortViewers();
  const secondWindow = new FakeWindowShowingPortViewers();
  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, firstWindow);
  runtimePortViewers.closeThePortViewersOf(firstWindow);
  const connection = connections[0];
  if (connection === undefined) throw new Error("the connection was not opened");
  projectStatesTheRuntimeLists.set(CAMERA_VIDEO.comp, "preparing");
  connection.openRefusal = "node `camera-id` is not running";
  expect(await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, firstWindow)).toEqual(succeeded({ port_viewer: "port-viewer-2" }));
  projectStatesTheRuntimeLists.set(CAMERA_VIDEO.comp, "running");
  connection.openRefusal = null;
  connection.holdOpens();
  waits[0]?.then();
  await settle();

  const secondOpening = runtimePortViewers.openAPortViewer(CAMERA_VIDEO, secondWindow);
  runtimePortViewers.closeThePortViewersOf(firstWindow);
  await settle();
  connection.releaseHeldOpens();

  expect(await secondOpening).toEqual(succeeded({ port_viewer: "port-viewer-3" }));
  await settle();
  expect(channelReaders).toHaveLength(2);
  expect(channelReaders[1]?.closed).toBe(false);
  expect(connection.closedViewers).toEqual(["studio/camera-id/video"]);
});

test("a_reopening_that_breaks_ends_its_port_viewers_saying_they_can_be_opened_again", async () => {
  const { runtimePortViewers, connections, waits, projectStatesTheRuntimeLists } = harness();
  const windowShowingPortViewers = new FakeWindowShowingPortViewers();
  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, windowShowingPortViewers);
  runtimePortViewers.closeThePortViewersOf(windowShowingPortViewers);
  const connection = connections[0];
  if (connection === undefined) throw new Error("the connection was not opened");
  projectStatesTheRuntimeLists.set(CAMERA_VIDEO.comp, "preparing");
  connection.openRefusal = "node `camera-id` is not running";
  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, windowShowingPortViewers);
  connection.openBreaksWith = new Error("the socket broke mid-call");

  waits[0]?.then();
  await settle();

  expect(windowShowingPortViewers.portViewerEvents).toEqual([
    { port_viewer: "port-viewer-2", kind: "ended", because: "reopening the port broke: the socket broke mid-call", recovery: "open_the_port_again" },
  ]);
  expect(waits).toHaveLength(1);
});

test("a_window_closes_only_the_port_viewers_it_opened", async () => {
  const { runtimePortViewers, connections } = harness();
  const firstWindow = new FakeWindowShowingPortViewers();
  const secondWindow = new FakeWindowShowingPortViewers();
  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, firstWindow);

  runtimePortViewers.closeAPortViewer("port-viewer-1", secondWindow);
  expect(connections[0]?.closedViewers).toEqual([]);
  runtimePortViewers.closeAPortViewer("port-viewer-1", firstWindow);

  expect(connections[0]?.closedViewers).toEqual(["studio/camera-id/video"]);
});

test("two_windows_opening_one_port_at_once_share_one_opening_of_its_runtime_viewer", async () => {
  const { runtimePortViewers, connections, channelReaders } = harness();

  const [first, second] = await Promise.all([
    runtimePortViewers.openAPortViewer(CAMERA_VIDEO, new FakeWindowShowingPortViewers()),
    runtimePortViewers.openAPortViewer(CAMERA_VIDEO, new FakeWindowShowingPortViewers()),
  ]);

  expect([first, second]).toEqual([succeeded({ port_viewer: "port-viewer-1" }), succeeded({ port_viewer: "port-viewer-2" })]);
  expect(connections).toHaveLength(1);
  expect(connections[0]?.openedTargets).toHaveLength(1);
  expect(channelReaders).toHaveLength(1);
});

test("a_port_the_addon_refuses_as_it_reopens_ends_saying_it_can_be_opened_again", async () => {
  const { runtimePortViewers, connections, waits, refuseInTheAddon } = harness();
  const windowShowingPortViewers = new FakeWindowShowingPortViewers();
  await runtimePortViewers.openAPortViewer(CAMERA_VIDEO, windowShowingPortViewers);
  connections[0]?.dropByTheRuntime("the runtime stopped");
  await settle();
  refuseInTheAddon("this build carries no viewer addon");

  waits[0]?.then();
  await settle();

  expect(windowShowingPortViewers.portViewerEvents).toEqual([
    { port_viewer: "port-viewer-1", kind: "reopening", because: "the runtime stopped" },
    { port_viewer: "port-viewer-1", kind: "ended", because: "this build carries no viewer addon", recovery: "open_the_port_again" },
  ]);
  expect(connections[1]?.closedViewers).toEqual(["studio/camera-id/video"]);
  expect(waits).toHaveLength(1);
});
