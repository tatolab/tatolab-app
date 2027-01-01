// The mock's external controls: one MIDI controller connected, whose seventh knob is moved a moment
// after a learn begins unless a key is pressed first, OSC and events from other programs off until a person
// turns them on, and the bindings the window saves.

import type { ExternalControlBindingListed, KeyOfAKeyboard, ListExternalControlsToolResult, RemoteEventsOnTheWire } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { TatolabBackend } from "../src/renderer/backend/tatolab_backend";
import { MOCK_PERSON_EDITING_IN_STUDIO } from "./mock_project_transactions";
import { MOCK_COMMAND_LATENCY_MILLISECONDS } from "./mock_tatolab_simulation_constants";
import { sleep, type MockTatolabSimulation } from "./mock_tatolab_simulation";

const MOCK_MIDI_CONTROLLER = "nanoKONTROL2";
const UNTIL_THE_KNOB_IS_MOVED_MILLISECONDS = 1_500;

/** The commands on the open project's external controls, answering from `simulation`'s runtime and open project. */
export function mockExternalControlsBackendOf(simulation: MockTatolabSimulation): Pick<TatolabBackend, "listExternalControlsOfTheOpenProject" | "learnAnExternalControl" | "changeTheExternalControlsOfTheOpenProject" | "reportAKeyToTheOpenProject" | "setRemoteEventsOfTheOpenProject"> {
  let osc: ListExternalControlsToolResult["osc"] = { listening: false, port: 9000, from_other_machines: false };
  let bindings: readonly ExternalControlBindingListed[] = [];
  let remoteEvents: RemoteEventsOnTheWire = { taking: false, port: 9010, from_other_machines: false };
  let token = crypto.randomUUID();
  let learnTheKey: ((key: KeyOfAKeyboard) => void) | null = null;
  const isHeard = (control: ExternalControlBindingListed["control"]): boolean => (control.kind === "osc" ? osc.listening : control.kind !== "midi" || control.device === MOCK_MIDI_CONTROLLER);
  const recordTheChangeOf = (binding: string): void => void simulation.mockProjectTransactions?.record(MOCK_PERSON_EDITING_IN_STUDIO, [{ operation: "change_external_control_binding", binding }], []);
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
        remote_events: remoteEvents,
        bindings: bindings.map((binding) => ({ ...binding, control_is_heard: isHeard(binding.control) })),
      };
    },
    learnAnExternalControl: async () => {
      const keyPressed = new Promise<KeyOfAKeyboard>((resolve) => (learnTheKey = resolve));
      const key = await Promise.race([keyPressed, sleep(UNTIL_THE_KNOB_IS_MOVED_MILLISECONDS)]);
      learnTheKey = null;
      refuseUnlessTheRuntimeAnswersForAnOpenProject();
      if (key !== undefined) return { control: key, acted_as_a_button: true };
      return { control: { kind: "midi", device: MOCK_MIDI_CONTROLLER, channel: 1, message: "control_change", number: 7 }, acted_as_a_button: false };
    },
    reportAKeyToTheOpenProject: async (key, position) => {
      refuseUnlessTheRuntimeAnswersForAnOpenProject();
      // As in the runtime, a modifier is learned as it is let go, since it may be held for the key pressed next.
      if (position === (/^(Control|Shift|Alt|Meta)/.test(key.code) ? 0 : 1)) learnTheKey?.(key);
    },
    setRemoteEventsOfTheOpenProject: async ({ taking, port = remoteEvents.port, from_other_machines: fromOtherMachines = remoteEvents.from_other_machines, replace_token: isReplaced = false }) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      refuseUnlessTheRuntimeAnswersForAnOpenProject();
      remoteEvents = { taking, port, from_other_machines: fromOtherMachines };
      if (isReplaced || !taking) token = crypto.randomUUID();
      return { remote_events: remoteEvents, token: taking ? token : null };
    },
    changeTheExternalControlsOfTheOpenProject: async (change) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      refuseUnlessTheRuntimeAnswersForAnOpenProject();
      switch (change.kind) {
        case "set_binding": {
          const saved = { ...change.binding, binding: change.binding.binding ?? crypto.randomUUID(), control_is_heard: true };
          bindings = bindings.some(({ binding }) => binding === saved.binding) ? bindings.map((listed) => (listed.binding === saved.binding ? saved : listed)) : [...bindings, saved];
          recordTheChangeOf(saved.binding);
          return;
        }
        case "remove_binding":
          bindings = bindings.filter(({ binding }) => binding !== change.binding);
          recordTheChangeOf(change.binding);
          return;
        case "set_osc_listening":
          osc = { listening: change.listening, port: change.port, from_other_machines: change.from_other_machines };
      }
    },
  };
}
