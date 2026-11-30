import { expect, test } from "vitest";
import { CONTROL_CONTRACT_VERSION } from "@tatolab/runtime-client";
import recordedAt from "./recordings_recorded_at.json";

/** Each recording under `recordings/`, by its name without `.json`. */
const RECORDINGS = Object.keys(import.meta.glob("./recordings/*.json")).map((path) => path.replace(/^\.\/recordings\//, "").replace(/\.json$/, ""));

/**
 * The recordings made before the runtime served the contract the app reads, each still to be recorded again from such a
 * runtime. The every-pin-kind sample's answers name its nodes and ports, so they are recorded again together, from one run of the
 * sample. A recording leaves this list once it is recorded again, and none joins it.
 */
const RECORDINGS_STILL_FROM_AN_OLDER_CONTRACT: ReadonlySet<string> = new Set([
  "every-pin-kind-describe-node-types-result",
  "every-pin-kind-describe-node-types-result-with-marked-inputs",
  "every-pin-kind-graph-result-of-main",
  "every-pin-kind-graph-result-of-main-with-marked-inputs",
  "every-pin-kind-link-candidates-of-the-beat-count-output-among-node-type-ports",
  "every-pin-kind-link-candidates-of-the-beat-count-output-among-placed-ports",
  "every-pin-kind-link-candidates-of-the-glow-image-input-among-node-type-ports",
  "every-pin-kind-link-candidates-of-the-glow-image-input-among-placed-ports",
  "every-pin-kind-link-candidates-of-the-sweep-result-output-among-placed-ports",
  "every-pin-kind-link-candidates-of-the-tally-records-output-among-node-type-ports",
  "every-pin-kind-link-candidates-of-the-tally-records-output-among-placed-ports",
  "every-pin-kind-list-node-types-result",
  "every-pin-kind-transact-refusal-for-a-records-output-into-a-float-input",
  "every-pin-kind-transact-refusal-for-a-sweep-output-into-a-float-input",
  "every-pin-kind-transact-refusal-for-words-as-a-float-value",
  "pipewire-machine-list-audio-capture-devices-result",
  "pulse-stage-describe-node-types-result",
  "pulse-stage-graph-result-of-main",
  "pulse-stage-list-node-types-result",
]);

const CONTRACT_VERSION_OF_EACH_RECORDING: Readonly<Record<string, { readonly contract_version: number }>> = recordedAt;

test("each recording names the contract version of the runtime it was recorded from", () => {
  expect(RECORDINGS.length).toBeGreaterThan(0);
  expect(Object.keys(CONTRACT_VERSION_OF_EACH_RECORDING).sort()).toEqual([...RECORDINGS].sort());
});

test("a recording is from the contract the app reads, but for those still to be recorded again", () => {
  const olderThanTheApp = RECORDINGS.filter((recording) => (CONTRACT_VERSION_OF_EACH_RECORDING[recording]?.contract_version ?? 0) < CONTROL_CONTRACT_VERSION);
  expect([...olderThanTheApp].sort()).toEqual([...RECORDINGS_STILL_FROM_AN_OLDER_CONTRACT].sort());
});
