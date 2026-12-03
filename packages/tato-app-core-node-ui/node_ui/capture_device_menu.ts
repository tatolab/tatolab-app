// The menu a String input naming a capture device is drawn as: the design system's menu of the
// machine's devices of one kind, as the runtime lists them, each by its name. Choosing an entry other
// than the one held is one `change` carrying its id, and the default entry carries the empty id, on
// which the backend opens its own default; a menu has no move to show live, so it fires no `input`. A
// refused listing is said under the menu. Each kind's control, the audio capture device menu and the
// camera menu, says what it lists and how it watches the machine's devices of that kind.
// The menu is the design system's React part, which the Studio supplies by name. It is drawn from a
// root in the control's own children, which its shadow root shows through a slot so the design
// system's stylesheet applies; the root and the watch of the machine's devices are made as the
// control is connected and ended as it is taken off. In Properties the menu is its input's whole pill, but
// for a refused listing, whose line under it the pill grows to hold.

import { PropertyChoiceField } from "@tatolab/tato-app-view-sdk/design_system/property_fields";
import { RefusalLine } from "@tatolab/tato-app-view-sdk/design_system/refusal_line";
import { fireInputControlEvent, type ControlledPin, type InputControlElement, type InputControlState, type NodeUiElementHost } from "@tatolab/tato-app-view-sdk/node_ui";
import controlStyles from "@tatolab/tato-app-view-sdk/node_ui/input_control.css" with { type: "css" };
import { createElement, Fragment } from "react";
import { createRoot, type Root } from "react-dom/client";
import { captureDeviceChoicesOf, chosenCaptureDeviceChoice, type CaptureDeviceListed, type CaptureDevicesForTheDeviceMenu } from "./capture_device_choices.ts";

/** A listing of the machine's devices as the Studio reads it: the runtime's answer, or why it was not listed. */
export type CaptureDevicesReadingOf<Listing extends { readonly devices: readonly CaptureDeviceListed[] }> = { kind: "listed"; listing: Listing } | { kind: "not_listed"; because: string };

/** The menu's devices from a reading of them. */
export function devicesForTheDeviceMenuOf(reading: CaptureDevicesReadingOf<{ readonly devices: readonly CaptureDeviceListed[] }>): CaptureDevicesForTheDeviceMenu {
  return reading.kind === "listed" ? { kind: "listed", devices: reading.listing.devices } : { kind: "refused", because: reading.because };
}

/** What a kind of device's menu says and how it watches the machine's devices of that kind. */
export interface CaptureDeviceMenuKind {
  /** The words of the first entry, the backend's own default. */
  readonly defaultWords: string;
  /** The lead of the line said under the menu when the machine's devices were not listed. */
  readonly refusalLead: string;
  /** Watches the machine's devices of this kind through `studio`, handing each listing to `listener` as the menu holds it. */
  watchTheDevices(studio: NodeUiElementHost, listener: (devices: CaptureDevicesForTheDeviceMenu) => void): () => void;
}

/** The menu of the machine's devices of one kind, for a String input naming one. */
export abstract class CaptureDeviceMenu extends HTMLElement implements InputControlElement<"string"> {
  readonly #partElement = document.createElement("div");
  #partRoot: Root | null = null;
  #studio: NodeUiElementHost | null = null;
  #stopWatchingTheDevices: (() => void) | null = null;
  #fieldId = "";
  #label = "";
  #devices: CaptureDevicesForTheDeviceMenu = { kind: "not_listed_yet" };
  #chosen = "";
  #editable = false;

  /** What this menu lists. */
  protected abstract readonly kind: CaptureDeviceMenuKind;

  constructor() {
    super();
    const shadow = this.attachShadow({ mode: "open", delegatesFocus: true });
    shadow.adoptedStyleSheets = [controlStyles];
    const slot = document.createElement("slot");
    slot.className = "slot-of-the-part";
    shadow.append(slot);
  }

  set pin({ declaration, studio }: ControlledPin<"string">) {
    this.#studio = studio;
    this.#fieldId = `capture-device-menu-${declaration.input_name}-${crypto.randomUUID()}`;
    this.#label = declaration.label;
    this.#drawThePart();
  }

  /** An input that holds no value reads its default device, as an empty id does. */
  set value(deviceId: string | null) {
    this.#chosen = deviceId ?? "";
    this.#drawThePart();
  }

  set state(state: InputControlState) {
    this.#editable = state === "editable";
    this.#drawThePart();
  }

  connectedCallback(): void {
    if (this.#partElement.parentNode !== this) this.append(this.#partElement);
    this.#partRoot ??= createRoot(this.#partElement);
    const studio = this.#studio;
    if (studio !== null) this.#stopWatchingTheDevices ??= this.kind.watchTheDevices(studio, (devices) => this.#devicesRead(devices));
    this.#drawThePart();
  }

  disconnectedCallback(): void {
    this.#stopWatchingTheDevices?.();
    this.#stopWatchingTheDevices = null;
    const partRoot = this.#partRoot;
    this.#partRoot = null;
    partRoot?.unmount();
  }

  #devicesRead(devices: CaptureDevicesForTheDeviceMenu): void {
    this.#devices = devices;
    this.#drawThePart();
  }

  #deviceChosen(deviceId: string): void {
    if (!this.#editable || deviceId === this.#chosen) return;
    this.#chosen = deviceId;
    this.#drawThePart();
    fireInputControlEvent(this, "change", deviceId);
  }

  #drawThePart(): void {
    const choices = captureDeviceChoicesOf(this.#devices, this.#chosen, this.kind.defaultWords);
    const devices = this.#devices;
    this.toggleAttribute("data-fills-the-pill", devices.kind !== "refused");
    this.#partRoot?.render(
      createElement(
        Fragment,
        null,
        createElement(PropertyChoiceField, {
          fieldId: this.#fieldId,
          words: chosenCaptureDeviceChoice(choices, this.#chosen)?.words ?? "",
          label: this.#label,
          fillsThePill: devices.kind !== "refused",
          choices: this.#editable ? choices.map((choice) => ({ words: choice.words, onChosen: () => this.#deviceChosen(choice.device_id) })) : undefined,
        }),
        devices.kind === "refused" ? createElement(RefusalLine, { lead: this.kind.refusalLead, words: devices.because, layout: "under_field" }) : null,
      ),
    );
  }
}
