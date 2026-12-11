// What a menu of the machine's capture devices of one kind, audio inputs or cameras, lists: the
// runtime's listing of that kind, each device by its name, the default entry first, as
// `captureDeviceChoicesOf` makes them. Each kind's control says what it lists and how it watches the
// machine's devices of that kind.

import type { NodeUiElementHost } from "@tatolab/tato-app-view-sdk/node_ui";
import { captureDeviceChoicesOf, type CaptureDeviceListed, type CaptureDevicesForTheDeviceMenu } from "./capture_device_choices.ts";
import type { ListingMenuKind } from "./listing_menu.ts";

/** What a kind of device's menu says and how it watches the machine's devices of that kind. */
export interface CaptureDeviceMenuKind {
  /** The words of the first entry, the backend's own default. */
  readonly defaultWords: string;
  /** The lead of the line said under the menu when the machine's devices were not listed. */
  readonly refusalLead: string;
  /** Watches the machine's devices of this kind through `studio`, handing each listing to `listener` as the menu holds it. */
  watchTheDevices(studio: NodeUiElementHost, listener: (devices: CaptureDevicesForTheDeviceMenu) => void): () => void;
}

/** The menu's devices from a reading of them: the runtime's listing, or why it was not listed. */
export function devicesForTheDeviceMenuOf(reading: { kind: "listed"; listing: { readonly devices: readonly CaptureDeviceListed[] } } | { kind: "not_listed"; because: string }): CaptureDevicesForTheDeviceMenu {
  return reading.kind === "listed" ? { kind: "listed", listing: reading.listing.devices } : { kind: "refused", because: reading.because };
}

/** The menu kind listing the devices `kind` watches, each entry setting its device's id, the default entry the empty id. */
export function captureDeviceMenuKind(kind: CaptureDeviceMenuKind): ListingMenuKind<readonly CaptureDeviceListed[]> {
  return {
    refusalLead: kind.refusalLead,
    watchTheListing: (studio, listener) => kind.watchTheDevices(studio, listener),
    choicesOf: (devices, savedDeviceId) => captureDeviceChoicesOf(devices, savedDeviceId, kind.defaultWords).map((choice) => ({ words: choice.words, value: choice.device_id })),
  };
}
