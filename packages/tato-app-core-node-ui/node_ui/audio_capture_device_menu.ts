// The control of a String input annotated `audio_capture_device`: a menu of the machine's audio
// inputs and output monitors, as the runtime's `list_audio_capture_devices` lists them, Default input
// first.

import { captureDeviceMenuKind, devicesForTheDeviceMenuOf } from "./capture_device_menu.ts";
import { ListingMenu } from "./listing_menu.ts";
import { type CaptureDeviceListed, DEFAULT_INPUT_WORDS } from "./capture_device_choices.ts";

const AUDIO_CAPTURE_DEVICES = captureDeviceMenuKind({
  defaultWords: DEFAULT_INPUT_WORDS,
  refusalLead: "The machine's audio inputs weren't listed:",
  watchTheDevices: (studio, listener) => studio.watchAudioCaptureDevices((reading) => listener(devicesForTheDeviceMenuOf(reading))),
});

/** The menu of the machine's audio capture devices, for a String input naming one. */
export default class AudioCaptureDeviceMenu extends ListingMenu<readonly CaptureDeviceListed[]> {
  protected readonly kind = AUDIO_CAPTURE_DEVICES;
}
