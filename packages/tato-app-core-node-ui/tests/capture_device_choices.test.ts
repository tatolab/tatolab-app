import { expect, test } from "vitest";
import type { AudioCaptureDeviceOnTheWire } from "@tatolab/tato-app-view-sdk/studio_readings";
import { captureDeviceChoicesOf, DEFAULT_CAMERA_WORDS, DEFAULT_INPUT_WORDS } from "../node_ui/capture_device_choices.ts";

const STUB_DEVICES: AudioCaptureDeviceOnTheWire[] = [
  { id: "stub-microphone", name: "Stub Microphone", kind: "input" },
  { id: "@DEFAULT_MONITOR@", name: "What the default output plays (now Monitor of Stub Speakers)", kind: "output_monitor" },
  { id: "stub-speakers.monitor", name: "Monitor of Stub Speakers", kind: "output_monitor" },
];

test("the menu offers Default input first, the empty id, then each device the runtime lists by its name, in its order", () => {
  expect(captureDeviceChoicesOf({ kind: "listed", listing: STUB_DEVICES }, "", DEFAULT_INPUT_WORDS)).toEqual([
    { words: DEFAULT_INPUT_WORDS, device_id: "" },
    { words: "Stub Microphone", device_id: "stub-microphone" },
    { words: "What the default output plays (now Monitor of Stub Speakers)", device_id: "@DEFAULT_MONITOR@" },
    { words: "Monitor of Stub Speakers", device_id: "stub-speakers.monitor" },
  ]);
  expect(DEFAULT_INPUT_WORDS).toBe("Default input");
});

test("a saved device the machine does not list stays in the menu, last and marked as missing, and is the one chosen", () => {
  const choices = captureDeviceChoicesOf({ kind: "listed", listing: STUB_DEVICES }, "alsa_input.usb-gone.mono", DEFAULT_INPUT_WORDS);
  expect(choices.at(-1)).toEqual({ words: "alsa_input.usb-gone.mono (missing)", device_id: "alsa_input.usb-gone.mono" });
  expect(choices).toHaveLength(5);
  expect(choices.find((choice) => choice.device_id === "alsa_input.usb-gone.mono")).toEqual(choices.at(-1));
});

test("a saved device the machine lists is chosen by its name, and no device saved is Default input", () => {
  const choices = captureDeviceChoicesOf({ kind: "listed", listing: STUB_DEVICES }, "stub-speakers.monitor", DEFAULT_INPUT_WORDS);
  expect(choices).toHaveLength(4);
  expect(choices.find((choice) => choice.device_id === "stub-speakers.monitor")?.words).toBe("Monitor of Stub Speakers");
  expect(choices.find((choice) => choice.device_id === "")?.words).toBe(DEFAULT_INPUT_WORDS);
});

test("while the devices are not listed, or their listing was refused, a saved device shows by its id, not marked as missing", () => {
  for (const devices of [{ kind: "not_listed_yet" }, { kind: "refused", because: "No runtime answers." }] as const) {
    expect(captureDeviceChoicesOf(devices, "stub-microphone", DEFAULT_INPUT_WORDS)).toEqual([
      { words: DEFAULT_INPUT_WORDS, device_id: "" },
      { words: "stub-microphone", device_id: "stub-microphone" },
    ]);
  }
});

test("a device named like an earlier entry, as ALSA names its default PCM Default input, is told apart by its id", () => {
  const alsaDevices: AudioCaptureDeviceOnTheWire[] = [
    { id: "default", name: "Default input", kind: "input" },
    { id: "pulse", name: "PulseAudio Sound Server", kind: "input" },
    { id: "sysdefault:CARD=USB", name: "USB Audio", kind: "input" },
    { id: "front:CARD=USB,DEV=0", name: "USB Audio", kind: "input" },
  ];
  expect(captureDeviceChoicesOf({ kind: "listed", listing: alsaDevices }, "", DEFAULT_INPUT_WORDS).map((choice) => choice.words)).toEqual([
    DEFAULT_INPUT_WORDS,
    "Default input (default)",
    "PulseAudio Sound Server",
    "USB Audio",
    "USB Audio (front:CARD=USB,DEV=0)",
  ]);
});

test("a camera menu offers Default camera first, then each camera the runtime lists by its name", () => {
  const cameras = [
    { id: "/dev/video0", name: "Integrated Camera" },
    { id: "/dev/video2", name: "USB Webcam" },
  ];
  expect(captureDeviceChoicesOf({ kind: "listed", listing: cameras }, "/dev/video2", DEFAULT_CAMERA_WORDS)).toEqual([
    { words: DEFAULT_CAMERA_WORDS, device_id: "" },
    { words: "Integrated Camera", device_id: "/dev/video0" },
    { words: "USB Webcam", device_id: "/dev/video2" },
  ]);
  expect(DEFAULT_CAMERA_WORDS).toBe("Default camera");
});
