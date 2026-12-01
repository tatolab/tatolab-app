// What an input naming a capture device, an audio input or a camera, offers in its menu, from the
// machine's devices as the runtime lists them: the default entry, the empty id, on which the backend
// opens its own default, then each device, and a saved id the machine does not list, kept and marked
// as missing.

/** The words of an audio capture device menu's first entry, the backend's default device. */
export const DEFAULT_INPUT_WORDS = "Default input";

/** The words of a camera menu's first entry, the first camera the backend finds. */
export const DEFAULT_CAMERA_WORDS = "Default camera";

/** A device the runtime lists: the id a String naming it takes, and the name a person reads. */
export interface CaptureDeviceListed {
  readonly id: string;
  readonly name: string;
}

/** The machine's devices as the menu holds them: listed, not listed yet, or refused in Studio's or the runtime's words. */
export type CaptureDevicesForTheDeviceMenu = { kind: "listed"; devices: readonly CaptureDeviceListed[] } | { kind: "not_listed_yet" } | { kind: "refused"; because: string };

/** One entry of the menu: its words, and the id it sets, the empty id for the backend's default. */
export interface CaptureDeviceChoice {
  readonly words: string;
  readonly device_id: string;
}

/** The menu's entries for an input holding `savedDeviceId`, given the machine's `devices`, the first `defaultWords`; each entry's words are its own, as the menu keys it by them. */
export function captureDeviceChoicesOf(devices: CaptureDevicesForTheDeviceMenu, savedDeviceId: string, defaultWords: string): CaptureDeviceChoice[] {
  const choices: CaptureDeviceChoice[] = [{ words: defaultWords, device_id: "" }];
  const listed = devices.kind === "listed" ? devices.devices : [];
  for (const device of listed) {
    const wordsTaken = choices.some((choice) => choice.words === device.name);
    choices.push({ words: wordsTaken ? `${device.name} (${device.id})` : device.name, device_id: device.id });
  }
  if (savedDeviceId !== "" && !listed.some((device) => device.id === savedDeviceId)) {
    choices.push({ words: devices.kind === "listed" ? `${savedDeviceId} (missing)` : savedDeviceId, device_id: savedDeviceId });
  }
  return choices;
}

/** The entry of `choices` the input holding `savedDeviceId` shows as chosen. */
export function chosenCaptureDeviceChoice(choices: readonly CaptureDeviceChoice[], savedDeviceId: string): CaptureDeviceChoice | undefined {
  return choices.find((choice) => choice.device_id === savedDeviceId);
}
