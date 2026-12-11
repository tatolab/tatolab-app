// The control of a String input annotated `video_capture_device`: a menu of the machine's cameras, as
// the runtime's `list_video_capture_devices` lists them, Default camera first.

import { captureDeviceMenuKind, devicesForTheDeviceMenuOf } from "./capture_device_menu.ts";
import { ListingMenu } from "./listing_menu.ts";
import { type CaptureDeviceListed, DEFAULT_CAMERA_WORDS } from "./capture_device_choices.ts";

const VIDEO_CAPTURE_DEVICES = captureDeviceMenuKind({
  defaultWords: DEFAULT_CAMERA_WORDS,
  refusalLead: "The machine's cameras weren't listed:",
  watchTheDevices: (studio, listener) => studio.watchVideoCaptureDevices((reading) => listener(devicesForTheDeviceMenuOf(reading))),
});

/** The menu of the machine's cameras, for a String input naming one. */
export default class VideoCaptureDeviceMenu extends ListingMenu<readonly CaptureDeviceListed[]> {
  protected readonly kind = VIDEO_CAPTURE_DEVICES;
}
