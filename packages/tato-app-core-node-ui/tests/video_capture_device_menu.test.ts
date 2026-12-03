import type { ControlledPin, InputControlElementClass, NodeUiElementHost } from "@tatolab/tato-app-view-sdk/node_ui";
import type { VideoCaptureDevicesReading } from "@tatolab/tato-app-view-sdk/studio_readings";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import VideoCaptureDeviceMenu from "../node_ui/video_capture_device_menu.ts";
import { eventsFiredBy, NO_STUDIO_CALLS } from "./control_test_support.ts";

vi.mock("@tatolab/tato-app-view-sdk/node_ui/input_control.css", () => ({ default: new CSSStyleSheet() }));

customElements.define("tato-studio-video_capture_device_menu-test", VideoCaptureDeviceMenu);

/** The control-plane stub's fixed listing, as streamlib's stub runtime answers `list_video_capture_devices`. */
const STUB_LISTING: VideoCaptureDevicesReading = {
  kind: "listed",
  listing: {
    video_backend: "stub-video",
    devices: [
      { id: "stub-built-in-camera", name: "Stub Built-in Camera" },
      { id: "stub-usb-camera", name: "Stub USB Camera" },
    ],
  },
};

/** A Studio that hands each watch of the cameras to `tell`, and counts the watches still open; it lists no audio device. */
function studioListingTheCameras() {
  const listeners = new Set<(reading: VideoCaptureDevicesReading) => void>();
  const studio: NodeUiElementHost = {
    ...NO_STUDIO_CALLS,
    watchVideoCaptureDevices: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  const tell = (reading: VideoCaptureDevicesReading) => {
    for (const listener of listeners) listener(reading);
  };
  return { studio, tell, watchesOpen: () => listeners.size };
}

function mountedMenu(studio: NodeUiElementHost, value: string): VideoCaptureDeviceMenu {
  const control = new VideoCaptureDeviceMenu();
  const pin: ControlledPin<"string"> = {
    declaration: { input_name: "device_id", label: "device_id", pin_type: { type: "string" }, annotations: { control: "video_capture_device" }, may_be_unset: true },
    surface: "properties",
    studio,
  };
  control.pin = pin;
  control.state = "editable";
  control.value = value;
  document.body.append(control);
  return control;
}

/** Opens the menu the control draws, as a click on it does, and answers each entry it offers. */
async function openedMenuOf(control: VideoCaptureDeviceMenu): Promise<HTMLElement[]> {
  const trigger = await vi.waitFor(() => {
    const button = control.querySelector<HTMLButtonElement>("button[aria-label=device_id]");
    if (button === null) throw new Error("the control draws no menu yet");
    return button;
  });
  trigger.click();
  return vi.waitFor(() => {
    const entries = [...document.querySelectorAll<HTMLElement>("[role=menuitem]")];
    if (entries.length === 0) throw new Error("the menu is not open");
    return entries;
  });
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("the camera menu", () => {
  it("is the class the Studio defines for a String input", () => {
    expectTypeOf(VideoCaptureDeviceMenu).toExtend<InputControlElementClass<"string">>();
  });

  it("offers Default camera then each camera the runtime lists, and fires one change carrying the id chosen", async () => {
    const { studio, tell } = studioListingTheCameras();
    const control = mountedMenu(studio, "");
    tell(STUB_LISTING);
    const fired = eventsFiredBy(control);
    const entries = await openedMenuOf(control);
    expect(entries.map((entry) => entry.textContent)).toEqual(["Default camera", "Stub Built-in Camera", "Stub USB Camera"]);
    entries[2]?.click();
    (await openedMenuOf(control))[0]?.click();
    expect(fired).toEqual([
      { name: "change", value: "stub-usb-camera" },
      { name: "change", value: "" },
    ]);
  });

  it("is its input's whole pill in Properties while the cameras are listed, as one field ringed by the pill", async () => {
    const { studio, tell } = studioListingTheCameras();
    const control = mountedMenu(studio, "");
    tell(STUB_LISTING);
    await openedMenuOf(control);
    expect(control.hasAttribute("data-fills-the-pill")).toBe(true);
    expect(control.querySelector("button[aria-label=device_id]")?.hasAttribute("data-fills-the-pill")).toBe(true);
  });

  it("says a refused listing of the cameras under the menu, and ends its watch as it is taken off", async () => {
    const { studio, tell, watchesOpen } = studioListingTheCameras();
    const control = mountedMenu(studio, "/dev/video0");
    expect(watchesOpen()).toBe(1);
    tell({ kind: "not_listed", because: "No runtime answers." });
    await vi.waitFor(() => expect(control.textContent).toContain("The machine's cameras weren't listed:"));
    expect(control.hasAttribute("data-fills-the-pill")).toBe(false);
    expect(control.textContent).toContain("No runtime answers.");
    control.remove();
    expect(watchesOpen()).toBe(0);
  });
});
