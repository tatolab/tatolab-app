import { expect, test } from "vitest";
import type { PortViewerEvent } from "../shared/tatolab_backend_contract.js";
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
