// @vitest-environment happy-dom
import { act, fireEvent, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { TatolabBackend } from "./backend/tatolab_backend";
import { createMockTatolabBackend } from "../../mock/mock_tatolab_backend";
import { readMockTatolabOptions } from "../../mock/mock_tatolab_options";
import { MOCK_RECORDED_VIDEO_CAPTURE_DEVICES } from "../../mock/mock_recordings";
import { mountedWindowOverTheMock, PULSE_STAGE_MAIN_STREAM, coreViewPage, cleanUpTheWindowsOfEarlierTests, tagOfTheStudiosControl, IMAGE_FILE, nodeTypesListingImageFile } from "./tatolab_window_view_test_support";
import { fireInputControlEvent, type ControlledPin, type InputControlElement, type InputControlState } from "@tatolab/tato-app-view-sdk/node_ui";

/** A capture device menu as a person picks a device on one, standing in for the Studio's own, which its package's tests open and choose in. */
abstract class StandInCaptureDeviceControl extends HTMLElement implements InputControlElement<"string"> {
  #stopWatching: (() => void) | null = null;
  #held = "";
  #listed: { readonly id: string; readonly name: string }[] = [];
  // It watches from its pin on, since happy-dom calls no connectedCallback on an element put into a frame's page from outside it.
  set pin(pin: ControlledPin<"string">) {
    this.#stopWatching?.();
    this.#stopWatching = this.watchTheDevices(pin.studio, (listed) => {
      this.#listed = listed;
      this.#draw();
    });
  }
  /** Watches the machine's devices of the control's kind, handing on each listing's devices, none when it was refused. */
  protected abstract watchTheDevices(studio: ControlledPin<"string">["studio"], listener: (listed: { readonly id: string; readonly name: string }[]) => void): () => void;
  disconnectedCallback(): void {
    this.#stopWatching?.();
    this.#stopWatching = null;
  }
  set value(deviceId: string) {
    this.#held = deviceId;
    this.#draw();
  }
  set state(_state: InputControlState) {}
  /** The names of the machine's devices, as the Studio listed them. */
  get deviceNames(): string[] {
    return this.#listed.map((device) => device.name);
  }
  /** The id the control holds. */
  get held(): string {
    return this.#held;
  }
  choose(deviceId: string): void {
    this.#held = deviceId;
    this.#draw();
    fireInputControlEvent(this, "change", deviceId);
  }
  #draw(): void {
    this.textContent = this.#held;
  }
}

/** The audio capture device menu's stand-in. */
class StandInAudioCaptureDeviceControl extends StandInCaptureDeviceControl {
  protected watchTheDevices(studio: ControlledPin<"string">["studio"], listener: (listed: { readonly id: string; readonly name: string }[]) => void): () => void {
    return studio.watchAudioCaptureDevices((reading) => listener(reading.kind === "listed" ? reading.listing.devices.map(({ id, name }) => ({ id, name })) : []));
  }
}

/** The camera menu's stand-in. */
class StandInVideoCaptureDeviceControl extends StandInCaptureDeviceControl {
  protected watchTheDevices(studio: ControlledPin<"string">["studio"], listener: (listed: { readonly id: string; readonly name: string }[]) => void): () => void {
    return studio.watchVideoCaptureDevices((reading) => listener(reading.kind === "listed" ? [...reading.listing.devices] : []));
  }
}

customElements.define(tagOfTheStudiosControl("string", "audio_capture_device"), StandInAudioCaptureDeviceControl);
customElements.define(tagOfTheStudiosControl("string", "video_capture_device"), StandInVideoCaptureDeviceControl);

afterEach(cleanUpTheWindowsOfEarlierTests);

/**
 * The mock `backend`'s node types as `nodeTypesListingImageFile` gives them, Image File's described with a stand-in `device_id`
 * input as Microphone Source, or with `control` Camera Source, declares its own: the mock's graph holds neither, so a test of a
 * device menu puts the input on a node it holds.
 */
function nodeTypesListingImageFileWithACaptureDeviceInput(
  backend: Pick<TatolabBackend, "listNodeTypes" | "describeNodeTypes">,
  control: "audio_capture_device" | "video_capture_device" = "audio_capture_device",
): Pick<TatolabBackend, "listNodeTypes" | "describeNodeTypes"> {
  const listingImageFile = nodeTypesListingImageFile(backend);
  return {
    listNodeTypes: listingImageFile.listNodeTypes,
    describeNodeTypes: async (projectDirectory, nodeTypes) => {
      const described = await listingImageFile.describeNodeTypes(projectDirectory, nodeTypes);
      const deviceIdInput = {
        name: "device_id",
        documentation: "Backend-named capture device, as the runtime lists it. Unset: the backend's default device.",
        pin_type: { kind: "is", pin_type: { type: "string" } },
        flow: "value",
        annotations: { control },
        mode: "wire_or_value",
        default_value: null,
        lifetime: "kept",
        value_json_schema: { anyOf: [{ type: "string" }, { type: "null" }], default: null },
      } as const;
      return {
        node_types: described.node_types.map((nodeType) => (nodeType.node_type !== IMAGE_FILE || "not_described_because" in nodeType ? nodeType : { ...nodeType, inputs: [...nodeType.inputs, deviceIdInput] })),
      };
    },
  };
}

describe("the studio's capture device controls", () => {
  it("draws the audio capture device control for an input naming a capture device, lists it the machine's audio inputs, sends the device it picks, and shows it a value set elsewhere", { timeout: 30_000 }, async () => {
    const mockBackend = createMockTatolabBackend(readMockTatolabOptions(new URLSearchParams("state=node-not-ready")));
    const deviceValuesSent: unknown[] = [];
    await mountedWindowOverTheMock("state=node-not-ready", {
      ...mockBackend,
      ...nodeTypesListingImageFileWithACaptureDeviceInput(mockBackend),
      transactInTheOpenProject: async (operations, mode, idempotencyKey) => {
        for (const operation of operations) {
          if (operation.operation === "set_node_input_value" && operation.input === "device_id") deviceValuesSent.push("value" in operation ? operation.value : "no value");
        }
        return mockBackend.transactInTheOpenProject(operations, mode, idempotencyKey);
      },
    });
    const streamGraph = coreViewPage("stream_graph", "stream-graph");
    fireEvent.click(await waitFor(() => streamGraph.querySelector<HTMLElement>('[data-node-graph-card="posterimage"]') ?? expect.unreachable("no Image File card"), { timeout: 5000 }));

    const properties = () => coreViewPage("properties");
    const deviceControl = () => {
      const control = properties().querySelector('[data-properties-port="device_id"] [data-input-control="device_id"]')?.firstElementChild;
      return control instanceof StandInAudioCaptureDeviceControl ? control : expect.unreachable("no audio capture device control");
    };
    await waitFor(
      () =>
        expect(deviceControl().deviceNames).toEqual([
          "Elgato Wave XLR Mono",
          "Cam Link 4K Digital Stereo (IEC958)",
          "What the default output plays (now Monitor of GA102 High Definition Audio Controller Digital Stereo (HDMI))",
          "Monitor of GA102 High Definition Audio Controller Digital Stereo (HDMI)",
          "Monitor of Elgato Wave XLR Analog Stereo",
        ]),
      { timeout: 5000 },
    );
    deviceControl().choose("alsa_output.pci-0000_0b_00.1.hdmi-stereo.monitor");
    await waitFor(() => expect(deviceValuesSent).toEqual(["alsa_output.pci-0000_0b_00.1.hdmi-stereo.monitor"]), { timeout: 5000 });

    const graph = await mockBackend.describeStreamGraph(PULSE_STAGE_MAIN_STREAM);
    const imageFile = graph.nodes.find((node) => node.name === "posterimage") ?? expect.unreachable("no Image File in the graph");
    await act(async () => mockBackend.transactInTheOpenProject([{ operation: "set_node_input_value", stream: graph.asset ?? "", node: imageFile.id, input: "device_id", value: "alsa_input.usb-gone.mono" }], "commit", null));
    await waitFor(() => expect(deviceControl().held).toBe("alsa_input.usb-gone.mono"), { timeout: 5000 });
  });

  it("draws the camera control for an input naming a camera, lists it the machine's cameras, sends the camera it picks, and shows it a value set elsewhere", { timeout: 30_000 }, async () => {
    const mockBackend = createMockTatolabBackend(readMockTatolabOptions(new URLSearchParams("state=node-not-ready")));
    const deviceValuesSent: unknown[] = [];
    await mountedWindowOverTheMock("state=node-not-ready", {
      ...mockBackend,
      ...nodeTypesListingImageFileWithACaptureDeviceInput(mockBackend, "video_capture_device"),
      transactInTheOpenProject: async (operations, mode, idempotencyKey) => {
        for (const operation of operations) {
          if (operation.operation === "set_node_input_value" && operation.input === "device_id") deviceValuesSent.push("value" in operation ? operation.value : "no value");
        }
        return mockBackend.transactInTheOpenProject(operations, mode, idempotencyKey);
      },
    });
    const streamGraph = coreViewPage("stream_graph", "stream-graph");
    fireEvent.click(await waitFor(() => streamGraph.querySelector<HTMLElement>('[data-node-graph-card="posterimage"]') ?? expect.unreachable("no Image File card"), { timeout: 5000 }));

    const properties = () => coreViewPage("properties");
    const cameraControl = () => {
      const control = properties().querySelector('[data-properties-port="device_id"] [data-input-control="device_id"]')?.firstElementChild;
      return control instanceof StandInVideoCaptureDeviceControl ? control : expect.unreachable("no camera control");
    };
    await waitFor(() => expect(cameraControl().deviceNames).toEqual(MOCK_RECORDED_VIDEO_CAPTURE_DEVICES.devices.map((device) => device.name)), { timeout: 5000 });
    const recordedCamera = MOCK_RECORDED_VIDEO_CAPTURE_DEVICES.devices[0] ?? expect.unreachable("the recording lists no camera");
    cameraControl().choose(recordedCamera.id);
    await waitFor(() => expect(deviceValuesSent).toEqual([recordedCamera.id]), { timeout: 5000 });

    const graph = await mockBackend.describeStreamGraph(PULSE_STAGE_MAIN_STREAM);
    const imageFile = graph.nodes.find((node) => node.name === "posterimage") ?? expect.unreachable("no Image File in the graph");
    await act(async () => mockBackend.transactInTheOpenProject([{ operation: "set_node_input_value", stream: graph.asset ?? "", node: imageFile.id, input: "device_id", value: "/dev/video9" }], "commit", null));
    await waitFor(() => expect(cameraControl().held).toBe("/dev/video9"), { timeout: 5000 });
  });
});
