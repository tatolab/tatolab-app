// The mock's external controls: one MIDI controller connected, whose seventh knob is moved a moment
// after a learn begins, OSC off until a person turns it on, and the bindings the window saves.

import type { ExternalControlBindingListed, ListExternalControlsToolResult } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { TatolabBackend } from "../src/renderer/backend/tatolab_backend";
import { MOCK_COMMAND_LATENCY_MILLISECONDS } from "./mock_tatolab_simulation_constants";
import { sleep, type MockTatolabSimulation } from "./mock_tatolab_simulation";

const MOCK_MIDI_CONTROLLER = "nanoKONTROL2";
const UNTIL_THE_KNOB_IS_MOVED_MILLISECONDS = 1_500;

/** The commands on the open project's external controls, answering from `simulation`'s runtime and open project. */
export function mockExternalControlsBackendOf(simulation: MockTatolabSimulation): Pick<TatolabBackend, "listExternalControlsOfTheOpenProject" | "learnAnExternalControl" | "changeTheExternalControlsOfTheOpenProject"> {
  let osc: ListExternalControlsToolResult["osc"] = { listening: false, port: 9000, from_other_machines: false };
  let bindings: readonly ExternalControlBindingListed[] = [];
  const refuseUnlessTheRuntimeAnswersForAnOpenProject = (): void => {
    if (simulation.openProjectReading.kind !== "read") throw "No project is open in this window.";
    if (simulation.mockStatus.runtime_state !== "running") throw simulation.noRuntimeAnswersRefusal();
  };
  return {
    listExternalControlsOfTheOpenProject: async () => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      refuseUnlessTheRuntimeAnswersForAnOpenProject();
      return {
        midi_devices: [{ name: MOCK_MIDI_CONTROLLER, sends: true, takes: true }],
        osc,
        bindings: bindings.map((binding) => ({ ...binding, control_is_heard: binding.control.kind === "osc" ? osc.listening : binding.control.device === MOCK_MIDI_CONTROLLER })),
      };
    },
    learnAnExternalControl: async () => {
      await sleep(UNTIL_THE_KNOB_IS_MOVED_MILLISECONDS);
      refuseUnlessTheRuntimeAnswersForAnOpenProject();
      return { control: { kind: "midi", device: MOCK_MIDI_CONTROLLER, channel: 1, message: "control_change", number: 7 }, acted_as_a_button: false };
    },
    changeTheExternalControlsOfTheOpenProject: async (change) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      refuseUnlessTheRuntimeAnswersForAnOpenProject();
      switch (change.kind) {
        case "set_binding": {
          const saved = { ...change.binding, binding: change.binding.binding ?? crypto.randomUUID(), control_is_heard: true };
          bindings = bindings.some(({ binding }) => binding === saved.binding) ? bindings.map((listed) => (listed.binding === saved.binding ? saved : listed)) : [...bindings, saved];
          return;
        }
        case "remove_binding":
          bindings = bindings.filter(({ binding }) => binding !== change.binding);
          return;
        case "set_osc_listening":
          osc = { listening: change.listening, port: change.port, from_other_machines: change.from_other_machines };
      }
    },
  };
}
