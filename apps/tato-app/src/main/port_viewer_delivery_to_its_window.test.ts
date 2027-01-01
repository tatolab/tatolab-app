import { expect, test } from "vitest";
import type { PortViewerEvent, PortViewerImageFrameFacts } from "../shared/tatolab_backend_contract.js";
import { PortViewerDeliveryToItsWindow } from "./port_viewer_delivery_to_its_window.js";
import { succeeded } from "./result.js";

function pixels(firstByte: number, skippedSinceLastRead = 0): PortViewerEvent {
  return {
    port_viewer: "port-viewer-1",
    kind: "image_pixels",
    width: 1,
    height: 1,
    format_wire_name: "rgba32",
    picture: { color_space: { names: "no_color_space" }, holds_8_bit_channels: true, shown_through: "stored_values" },
    bytes_per_row: 4,
    pixels: new Uint8Array([firstByte, 0, 0, 0]),
    timestamp_microseconds: 0,
    skipped_since_last_read: skippedSinceLastRead,
  };
}

function deliveryToARecordingWindow() {
  const eventsSent: PortViewerEvent[] = [];
  const delivery = new PortViewerDeliveryToItsWindow({
    sendTheWindowAPortViewerEvent: (event) => eventsSent.push(event),
    sendTheWindowAnImageFrame: () => Promise.resolve(succeeded(undefined)),
  });
  return { delivery, eventsSent };
}

test("one picture is on its way at a time, and only the latest written meanwhile follows, counting those it passed over", () => {
  const { delivery, eventsSent } = deliveryToARecordingWindow();
  for (let written = 1; written <= 500; written += 1) delivery.sendTheWindowAPortViewerEvent(pixels(written % 256, written === 2 ? 3 : 0));
  expect(eventsSent).toEqual([pixels(1)]);

  delivery.noticePicturePixelsTaken();
  // 498 pictures passed over here, and the 3 the port's reader had passed over before the second.
  expect(eventsSent).toEqual([pixels(1), pixels(500 % 256, 501)]);

  delivery.noticePicturePixelsTaken();
  expect(eventsSent).toHaveLength(2);
  delivery.sendTheWindowAPortViewerEvent(pixels(7));
  expect(eventsSent.at(-1)).toEqual(pixels(7));
});

test("an event or a shared texture written after a waiting picture drops it, so it never shows in their place", () => {
  const { delivery, eventsSent } = deliveryToARecordingWindow();
  const reopening: PortViewerEvent = { port_viewer: "port-viewer-1", kind: "reopening", because: "the runtime stopped" };
  delivery.sendTheWindowAPortViewerEvent(pixels(1));
  delivery.sendTheWindowAPortViewerEvent(pixels(2));
  delivery.sendTheWindowAPortViewerEvent(reopening);
  delivery.noticePicturePixelsTaken();
  expect(eventsSent).toEqual([pixels(1), reopening]);

  delivery.sendTheWindowAPortViewerEvent(pixels(3));
  delivery.sendTheWindowAPortViewerEvent(pixels(4));
  void delivery.sendTheWindowAnImageFrame(Object.create(null), Object.create(null), () => undefined);
  delivery.noticePicturePixelsTaken();
  expect(eventsSent).toEqual([pixels(1), reopening, pixels(3)]);
});

/** A delivery to a window that holds every Image frame it is handed until the test has it let go. */
function deliveryToAWindowHoldingItsImageFrames() {
  const imageFramesHanded: { formatWireName: string; skipped: number; letGo: () => void }[] = [];
  const delivery = new PortViewerDeliveryToItsWindow({
    sendTheWindowAPortViewerEvent: () => undefined,
    sendTheWindowAnImageFrame: (_imageFrame, frameFacts, whenTheWindowLetsGo) => {
      imageFramesHanded.push({ formatWireName: frameFacts.format_wire_name, skipped: frameFacts.skipped_since_last_read, letGo: whenTheWindowLetsGo });
      return Promise.resolve(succeeded(undefined));
    },
  });
  const released: string[] = [];
  const write = (name: string, skippedSinceLastRead = 0) => {
    const frameFacts: PortViewerImageFrameFacts = {
      port_viewer: "port-viewer-1",
      format_wire_name: name,
      picture: { color_space: { names: "no_color_space" }, holds_8_bit_channels: true, shown_through: "stored_values" },
      skipped_since_last_read: skippedSinceLastRead,
    };
    return delivery.sendTheWindowAnImageFrame(Object.create(null), frameFacts, () => released.push(name));
  };
  return { delivery, imageFramesHanded, released, write };
}

test("a window that lets go of no image frame is handed three, one more than its page keeps, and only the newest waits, those it passes over released at once", async () => {
  const { imageFramesHanded, released, write } = deliveryToAWindowHoldingItsImageFrames();
  const passedOver = [...Array(20).keys()].map((written) => write(`frame-${written}`, written === 4 ? 5 : 0))[3];
  expect(imageFramesHanded.map(({ formatWireName }) => formatWireName)).toEqual(["frame-0", "frame-1", "frame-2"]);
  expect(released).toEqual([...Array(16).keys()].map((index) => `frame-${index + 3}`));
  expect(await passedOver).toMatchObject({ ok: false, failure: { kind: "the_window_did_not_take_it" } });

  imageFramesHanded[0]?.letGo();
  // 16 frames passed over here, and the 5 the port's reader had passed over before one of them.
  expect(imageFramesHanded.at(-1)).toMatchObject({ formatWireName: "frame-19", skipped: 21 });
  imageFramesHanded[1]?.letGo();
  expect(imageFramesHanded).toHaveLength(4);
  void write("frame-20");
  expect(imageFramesHanded.at(-1)).toMatchObject({ formatWireName: "frame-20", skipped: 0 });
});

test("a window off screen is sent no picture as pixels, and the newest at once when it is back", () => {
  const { delivery, eventsSent } = deliveryToARecordingWindow();
  delivery.noticeTheWindowIsOnScreen(false);
  for (let written = 1; written <= 50; written += 1) delivery.sendTheWindowAPortViewerEvent(pixels(written));
  delivery.noticePicturePixelsTaken();
  expect(eventsSent).toEqual([]);
  delivery.noticeTheWindowIsOnScreen(true);
  expect(eventsSent).toEqual([pixels(50, 49)]);
  delivery.sendTheWindowAPortViewerEvent(pixels(51));
  expect(eventsSent).toHaveLength(1);
});

test("an image frame waiting is released, never handed over, once an event or pixels follow it or its port viewer lets go", () => {
  const followedBy: ((delivery: PortViewerDeliveryToItsWindow) => void)[] = [
    (delivery) => delivery.sendTheWindowAPortViewerEvent({ port_viewer: "port-viewer-1", kind: "reopening", because: "the runtime stopped" }),
    (delivery) => delivery.sendTheWindowAPortViewerEvent(pixels(1)),
    (delivery) => delivery.letGoOfTheImageFrameWaiting(),
  ];
  for (const follow of followedBy) {
    const { delivery, imageFramesHanded, released, write } = deliveryToAWindowHoldingItsImageFrames();
    for (let written = 0; written < 4; written += 1) void write(`frame-${written}`);
    follow(delivery);
    expect(released).toEqual(["frame-3"]);
    imageFramesHanded[0]?.letGo();
    expect(imageFramesHanded).toHaveLength(3);
  }
});
