// The runtime, viewer addon and window the port viewers' tests stand in for, and the port viewers over them.

import type { ListedComp } from "@tatolab/tato-app-view-sdk/studio_readings";
import { Effect } from "effect";
import type { BeatAsAPresenterFindsIt, PinType, PortViewerEvent, PortViewerImageFrameFacts } from "../shared/tatolab_backend_contract.js";
import { RuntimeViewerCallFailed, type OpenedRuntimeViewer, type RuntimeViewerConnection, type RuntimeViewerTarget } from "./runtime_viewer_control_connection.js";
import { failedWith, succeeded, type Result } from "./result.js";
import type { ImageFrameNotHandedOver } from "./runtime_port_viewer_reads.js";
import { PORT_VIEWER_REOPEN_AFTER_MS, PortViewerConnectionNotOpened, RuntimePortViewers, type WindowShowingPortViewers } from "./runtime_port_viewers.js";
import type { RuntimeViewerChannelReaderOfTheAddon, RuntimeViewerImageFrame, RuntimeViewerMessageRead, SharedTextureImportOfARuntimeViewerFrame } from "./runtime_viewer_image_frame_import.js";
import type { TatolabAppLog } from "./tatolab_app_log.js";

const SILENT_TATOLAB_APP_LOG: TatolabAppLog = { error: () => undefined, warn: () => undefined, info: () => undefined, debug: () => undefined };

export const CAMERA_VIDEO = { comp: "studio", node_id: "camera-id", port: "video" };

/** The pin type the stand-in runtime's `open_viewer` answers for each port it types; it answers none for any other. */
const PIN_TYPE_ANSWERED_BY_PORT: Readonly<Record<string, PinType>> = { video: { type: "texture" }, audio: { type: "audio" }, level: { type: "float" } };

export const DMA_BUF_FRAME: RuntimeViewerImageFrame = {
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
export const DMA_BUF_FRAME_PICTURE = { color_space: { names: "a_color_space", name: "sRGB - Display", encoding: "sdr-video" }, holds_8_bit_channels: true, shown_through: "stored_values" } as const;

export function listedStudioComp(state: string, action: string | null): ListedComp {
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

export const NO_DESCRIPTOR_READING = { startsGroup: true, channelsBlock: null, packetsCodec: null, arrayAttributes: null, recordsJson: null, unreadableBecause: null };

export function imageMessage(imageFrame: RuntimeViewerImageFrame): RuntimeViewerMessageRead {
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

export class FakeWindowShowingPortViewers implements WindowShowingPortViewers {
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
export async function settle(): Promise<void> {
  for (let turn = 0; turn < 5; turn += 1) await new Promise((settled) => setImmediate(settled));
}

export function runtimePortViewersHarness() {
  const connections: FakeViewerConnection[] = [];
  const channelReaders: FakeChannelReader[] = [];
  const waits: { afterMs: number; then: () => void }[] = [];
  let addonRefusal: string | null = null;
  let followRefusal: Error | null = null;
  let heldConnectionOpenings: (() => void)[] | null = null;
  let connectionRefusal: string | null = null;
  let openRefusalOfEachNewConnection: string | null = null;
  const clock = { nowMs: 0 };
  const projectStatesTheRuntimeLists = new Map([[CAMERA_VIDEO.comp, "running"]]);
  const listing = { hasBeenMade: true };
  const runtimePortViewers = new RuntimePortViewers({
    openTheViewerConnection: Effect.callback<void>((resume) => {
      if (heldConnectionOpenings === null) resume(Effect.void);
      else heldConnectionOpenings.push(() => resume(Effect.void));
    }).pipe(
      Effect.andThen(
        Effect.suspend(() => {
          if (connectionRefusal !== null) return Effect.fail(new PortViewerConnectionNotOpened({ words: connectionRefusal }));
          const connection = new FakeViewerConnection();
          connection.openRefusal = openRefusalOfEachNewConnection;
          connections.push(connection);
          return Effect.succeed(connection);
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
    theRuntimeHasListedItsProjects: () => listing.hasBeenMade,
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
    /** Open no connection from now on, in `refusal`'s words, as while no runtime answers, or `null` to open them again. */
    refuseConnections: (refusal: string | null) => {
      connectionRefusal = refusal;
    },
    refuseInTheAddon: (refusal: string) => {
      addonRefusal = refusal;
    },
    refuseToFollowWrites: (refusal: Error) => {
      followRefusal = refusal;
    },
    projectStatesTheRuntimeLists,
    /** Whether a runtime answers and has listed its projects. */
    listing,
  };
}
