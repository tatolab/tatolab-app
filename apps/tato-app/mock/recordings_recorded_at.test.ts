import { expect, test } from "vitest";
import { CONTROL_CONTRACT_VERSION } from "@tatolab/runtime-client";
import recordedAt from "./recordings_recorded_at.json";

/** Each recording under `recordings/`, by its name without `.json`. */
const RECORDINGS = Object.keys(import.meta.glob("./recordings/*.json")).map((path) => path.replace(/^\.\/recordings\//, "").replace(/\.json$/, ""));

/**
 * The recordings still from a runtime of an older contract, each to be recorded again from such a runtime: the device listings,
 * which need a machine with PipeWire's virtual devices and a V4L2 camera. A recording leaves this list once it is recorded again,
 * and none joins it.
 */
const RECORDINGS_STILL_FROM_AN_OLDER_CONTRACT: ReadonlySet<string> = new Set(["pipewire-machine-list-audio-capture-devices-result", "v4l2-machine-list-video-capture-devices-result"]);

const CONTRACT_VERSION_OF_EACH_RECORDING: Readonly<Record<string, { readonly contract_version: number }>> = recordedAt;

test("each recording names the contract version of the runtime it was recorded from", () => {
  expect(RECORDINGS.length).toBeGreaterThan(0);
  expect(Object.keys(CONTRACT_VERSION_OF_EACH_RECORDING).sort()).toEqual([...RECORDINGS].sort());
});

test("every recording is from the contract the app reads, but those still to be recorded again", () => {
  const olderThanTheApp = RECORDINGS.filter((recording) => !RECORDINGS_STILL_FROM_AN_OLDER_CONTRACT.has(recording) && (CONTRACT_VERSION_OF_EACH_RECORDING[recording]?.contract_version ?? 0) < CONTROL_CONTRACT_VERSION);
  expect(olderThanTheApp).toEqual([]);
  expect([...RECORDINGS_STILL_FROM_AN_OLDER_CONTRACT].filter((recording) => (CONTRACT_VERSION_OF_EACH_RECORDING[recording]?.contract_version ?? 0) >= CONTROL_CONTRACT_VERSION)).toEqual([]);
});

test("no recording calls an input a setting, which no runtime of the contract the app reads says", () => {
  const recordingTexts = import.meta.glob<string>("./recordings/*.json", { query: "?raw", import: "default", eager: true });
  const callingAnInputASetting = Object.entries(recordingTexts).filter(([, text]) => /\bsettings?\b/i.test(text)).map(([path]) => path);
  expect(callingAnInputASetting).toEqual([]);
});
