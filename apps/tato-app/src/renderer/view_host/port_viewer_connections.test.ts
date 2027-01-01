import { expect, test } from "vitest";
import type { PortViewerEvent, PortViewerImageFrameFacts, PortViewerPresentation } from "../../shared/tatolab_backend_contract";
import { PortViewerConnections } from "./port_viewer_connections";
import type { PortViewerConnectionEvent } from "./studio_view_contract";

const CAMERA_VIDEO = { comp: "studio", node_id: "camera-id", port: "video" };

function fakePortViewerBackend() {
  const eventListeners: ((event: PortViewerEvent) => void)[] = [];
  const imageFrameListeners: ((videoFrame: VideoFrame, frameFacts: PortViewerImageFrameFacts) => void)[] = [];
  const closedPortViewers: string[] = [];
  const picturePixelsTakenOf: string[] = [];
  const onScreenTold: boolean[] = [];
  const presentationsReported: PortViewerPresentation[] = [];
  const refreshesAskedFor: ((refreshedAtMs: number) => void)[] = [];
  let openRefusal: string | null = null;
  return {
    backend: {
      openPortViewer: async () => {
        if (openRefusal !== null) throw openRefusal;
        return "port-viewer-1";
      },
      closePortViewer: async (portViewer: string) => {
        closedPortViewers.push(portViewer);
      },
      tellTheAppPicturePixelsWereTaken: async (portViewer: string) => {
        picturePixelsTakenOf.push(portViewer);
      },
      tellTheAppThePortViewersWindowIsOnScreen: async (isOnScreen: boolean) => {
        onScreenTold.push(isOnScreen);
      },
      reportPortViewerPresentation: async (presentation: PortViewerPresentation) => {
        presentationsReported.push(presentation);
        return "driven_by_this_presenter" as const;
      },
      onPortViewerEvent: (listener: (event: PortViewerEvent) => void) => {
        eventListeners.push(listener);
        return () => undefined;
      },
      onPortViewerImageFrame: (listener: (videoFrame: VideoFrame, frameFacts: PortViewerImageFrameFacts) => void) => {
        imageFrameListeners.push(listener);
        return () => undefined;
      },
    },
    display: {
      requestTheNextRefresh: (whenRefreshed: (refreshedAtMs: number) => void) => refreshesAskedFor.push(whenRefreshed),
      cancelTheNextRefresh: () => refreshesAskedFor.splice(0),
      nowMs: () => 1_000,
      hasTheFocus: () => true,
    },
    refreshTheDisplay: () => refreshesAskedFor.splice(0).forEach((whenRefreshed) => whenRefreshed(1_000)),
    presentationsReported,
    sendAnEvent: (event: PortViewerEvent) => eventListeners.forEach((listener) => listener(event)),
    sendAnImageFrame: (videoFrame: VideoFrame, frameFacts: PortViewerImageFrameFacts) => imageFrameListeners.forEach((listener) => listener(videoFrame, frameFacts)),
    closedPortViewers,
    picturePixelsTakenOf,
    onScreenTold,
    refuseToOpen: (refusal: string) => {
      openRefusal = refusal;
    },
  };
}

function aVideoFrameThatCountsItsCloses(): { videoFrame: VideoFrame; closes: () => number } {
  let closes = 0;
  const videoFrame = new Proxy(Object.create(null), {
    get: (_target, property) => (property === "close" ? () => (closes += 1) : undefined),
  });
  return { videoFrame, closes: () => closes };
}

const settled = () => new Promise((settle) => setTimeout(settle, 0));

test("a port viewer's events and frames reach the connection that opened it, and frames for no connection are closed", async () => {
  const fake = fakePortViewerBackend();
  const connections = new PortViewerConnections(fake.backend, fake.display);
  const eventsHeard: PortViewerConnectionEvent["kind"][] = [];
  connections.watchPortViewer(CAMERA_VIDEO, (event) => eventsHeard.push(event.kind));
  const frameForNoConnection = aVideoFrameThatCountsItsCloses();
  fake.sendAnImageFrame(frameForNoConnection.videoFrame, { port_viewer: "port-viewer-1", format_wire_name: "bgra32", picture: { color_space: { names: "no_color_space" }, holds_8_bit_channels: true, shown_through: "stored_values" }, skipped_since_last_read: 0 });
  await settled();

  fake.sendAnImageFrame(aVideoFrameThatCountsItsCloses().videoFrame, { port_viewer: "port-viewer-1", format_wire_name: "bgra32", picture: { color_space: { names: "no_color_space" }, holds_8_bit_channels: true, shown_through: "stored_values" }, skipped_since_last_read: 0 });
  fake.sendAnEvent({ port_viewer: "port-viewer-1", kind: "message", reading: { message: "records_message", record: { label: "face" } }, pin_type: null, skipped_since_last_read: 0 });
  fake.sendAnEvent({ port_viewer: "port-viewer-9", kind: "message", reading: { message: "records_message", record: { label: "face" } }, pin_type: null, skipped_since_last_read: 0 });
  fake.sendAnEvent({ port_viewer: "port-viewer-1", kind: "reopening", because: "the runtime stopped" });

  expect(eventsHeard).toEqual(["image_frame", "message", "reopening"]);
  expect(frameForNoConnection.closes()).toBe(1);
});

test("the app is told each time the window comes on screen or goes off it", () => {
  const fake = fakePortViewerBackend();
  const connections = new PortViewerConnections(fake.backend, fake.display);
  for (const isOnScreen of [true, false, true]) connections.tellTheAppTheWindowIsOnScreen(isOnScreen);
  expect(fake.onScreenTold).toEqual([true, false, true]);
});

test("an end ends the connection once, and closing a connection closes its port viewer", async () => {
  const fake = fakePortViewerBackend();
  const connections = new PortViewerConnections(fake.backend, fake.display);
  const eventsHeard: PortViewerConnectionEvent[] = [];
  const portViewerConnection = connections.watchPortViewer(CAMERA_VIDEO, (event) => eventsHeard.push(event));
  await settled();

  portViewerConnection.close();
  fake.sendAnEvent({ port_viewer: "port-viewer-1", kind: "ended", because: "stopped", recovery: "shows_once_the_node_runs" });
  await settled();

  expect(eventsHeard).toEqual([]);
  expect(fake.closedPortViewers).toEqual(["port-viewer-1"]);
});

test("a refused open ends the connection in the runtime's words", async () => {
  const fake = fakePortViewerBackend();
  fake.refuseToOpen("no node named `mic` in project `studio`");
  const connections = new PortViewerConnections(fake.backend, fake.display);
  const eventsHeard: PortViewerConnectionEvent[] = [];
  connections.watchPortViewer({ ...CAMERA_VIDEO, node_id: "mic-id" }, (event) => eventsHeard.push(event));
  await settled();

  expect(eventsHeard).toEqual([{ kind: "ended", because: "no node named `mic` in project `studio`", recovery: "open_the_port_again" }]);
});

test("a message reaches the view read by its kind with the pin type its port carries, and with none for a port with none", async () => {
  const fake = fakePortViewerBackend();
  const connections = new PortViewerConnections(fake.backend, fake.display);
  const eventsHeard: PortViewerConnectionEvent[] = [];
  connections.watchPortViewer(CAMERA_VIDEO, (event) => eventsHeard.push(event));
  await settled();

  fake.sendAnEvent({ port_viewer: "port-viewer-1", kind: "message", reading: { message: "records_message", record: 0.5 }, pin_type: { type: "float" }, skipped_since_last_read: 2 });
  fake.sendAnEvent({ port_viewer: "port-viewer-1", kind: "message", reading: { message: "bytes", byte_length: 8 }, pin_type: null, skipped_since_last_read: 0 });

  expect(eventsHeard).toEqual([
    { kind: "message", reading: { message: "records_message", record: 0.5 }, pin_type: { type: "float" }, skipped_since_last_read: 2 },
    { kind: "message", reading: { message: "bytes", byte_length: 8 }, pin_type: null, skipped_since_last_read: 0 },
  ]);
});

test("the display's refreshes are reported from a port viewer's first picture until it reopens, reads another message, ends or closes", async () => {
  const theWindowShowsAPicture = async () => {
    const fake = fakePortViewerBackend();
    const portViewerConnection = new PortViewerConnections(fake.backend, fake.display).watchPortViewer(CAMERA_VIDEO, () => undefined);
    await settled();
    fake.refreshTheDisplay();
    expect(fake.presentationsReported).toEqual([]);
    fake.sendAnImageFrame(aVideoFrameThatCountsItsCloses().videoFrame, { port_viewer: "port-viewer-1", format_wire_name: "bgra32", picture: { color_space: { names: "no_color_space" }, holds_8_bit_channels: true, shown_through: "stored_values" }, skipped_since_last_read: 0 });
    fake.refreshTheDisplay();
    expect(fake.presentationsReported.map((presentation) => presentation.port_viewer)).toEqual(["port-viewer-1"]);
    return { fake, portViewerConnection };
  };
  const eventsThatEndAPicture: PortViewerEvent[] = [
    { port_viewer: "port-viewer-1", kind: "reopening", because: "the runtime stopped" },
    { port_viewer: "port-viewer-1", kind: "message", reading: { message: "bytes", byte_length: 8 }, pin_type: null, skipped_since_last_read: 0 },
    { port_viewer: "port-viewer-1", kind: "ended", because: "stopped", recovery: "shows_once_the_node_runs" },
  ];

  for (const event of eventsThatEndAPicture) {
    const { fake } = await theWindowShowsAPicture();
    fake.sendAnEvent(event);
    fake.refreshTheDisplay();
    expect(fake.presentationsReported).toHaveLength(1);
  }
  const { fake, portViewerConnection } = await theWindowShowsAPicture();
  portViewerConnection.close();
  fake.refreshTheDisplay();
  expect(fake.presentationsReported).toHaveLength(1);
});

test("the app is told a picture's pixels were taken once its reader read them, at once when no reader is there yet, and not after a close", async () => {
  const picturePixels: PortViewerEvent = { port_viewer: "port-viewer-1", kind: "image_pixels", width: 1, height: 1, format_wire_name: "rgba32", picture: { color_space: { names: "no_color_space" }, holds_8_bit_channels: true, shown_through: "stored_values" }, bytes_per_row: 4, pixels: new Uint8Array(4), timestamp_microseconds: 0, skipped_since_last_read: 0 };
  const fake = fakePortViewerBackend();
  const portViewerConnection = new PortViewerConnections(fake.backend, fake.display).watchPortViewer(CAMERA_VIDEO, () => undefined);
  fake.sendAnEvent(picturePixels);
  expect(fake.picturePixelsTakenOf).toEqual(["port-viewer-1"]);
  await settled();

  fake.sendAnEvent(picturePixels);
  expect(fake.picturePixelsTakenOf).toHaveLength(1);
  portViewerConnection.picturePixelsTaken();
  expect(fake.picturePixelsTakenOf).toEqual(["port-viewer-1", "port-viewer-1"]);

  portViewerConnection.close();
  portViewerConnection.picturePixelsTaken();
  expect(fake.picturePixelsTakenOf).toHaveLength(2);
});
