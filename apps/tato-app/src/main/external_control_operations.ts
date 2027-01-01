// The runtime's operations on what moves a project's inputs from outside it: keys, MIDI and OSC
// controls, and the events other programs send.

import type { ExternalControlsChange, KeyOfAKeyboard, LearnExternalControlToolResult, ListExternalControlsToolResult, ProjectTransactionAuthor, RemoteEventsAsked, SetRemoteEventsToolResult } from "../shared/tatolab_backend_contract.js";
import { Effect } from "effect";
import type { RuntimeControlFailure } from "./runtime_control_failures.js";
import { authorOnTheWire, RuntimeControl } from "./tatolab_runtime_control_operation_call.js";

/** The external controls of the project in `projectDirectory`, the runtime's `list_external_controls` answer passed on as the contract types it. */
export function listExternalControls(projectDirectory: string): Effect.Effect<ListExternalControlsToolResult, RuntimeControlFailure, RuntimeControl> {
  return RuntimeControl.use((runtimeControl) => runtimeControl.call("list_external_controls", { project_directory: projectDirectory }));
}

/** The control a person moves for the project in `projectDirectory` within the half minute the runtime's `learn_external_control` waits by itself. */
export function learnExternalControl(projectDirectory: string): Effect.Effect<LearnExternalControlToolResult, RuntimeControlFailure, RuntimeControl> {
  return RuntimeControl.use((runtimeControl) => runtimeControl.call("learn_external_control", { project_directory: projectDirectory }));
}

/** The external controls of the project in `projectDirectory` changed as `change` says, a binding as one transaction recorded under `author`. */
export function changeExternalControls(projectDirectory: string, change: ExternalControlsChange, author: ProjectTransactionAuthor): Effect.Effect<void, RuntimeControlFailure, RuntimeControl> {
  return RuntimeControl.use((runtimeControl): Effect.Effect<unknown, RuntimeControlFailure> => {
    switch (change.kind) {
      case "set_binding":
        return runtimeControl.call("set_external_control_binding", { project_directory: projectDirectory, ...change.binding, author: authorOnTheWire(author) });
      case "remove_binding":
        return runtimeControl.call("remove_external_control_binding", { project_directory: projectDirectory, binding: change.binding, author: authorOnTheWire(author) });
      case "set_osc_listening":
        return runtimeControl.call("set_osc_listening", { listening: change.listening, port: change.port, from_other_machines: change.from_other_machines });
    }
  }).pipe(Effect.asVoid);
}

/** That `key` was pressed, `position` 1, or let go, 0, told to the open project `projectId` through the runtime's `report_external_control_move`. */
export function reportAKey(projectId: string, key: KeyOfAKeyboard, position: 0 | 1): Effect.Effect<void, RuntimeControlFailure, RuntimeControl> {
  return RuntimeControl.use((runtimeControl) => runtimeControl.call("report_external_control_move", { project_id: projectId, control: key, position })).pipe(Effect.asVoid);
}

/** The events other programs send the project in `projectDirectory` taken or refused from now on as `asked`, answering its token while they are taken. */
export function setRemoteEvents(projectDirectory: string, asked: RemoteEventsAsked): Effect.Effect<SetRemoteEventsToolResult, RuntimeControlFailure, RuntimeControl> {
  return RuntimeControl.use((runtimeControl) => runtimeControl.call("set_remote_events", { project_directory: projectDirectory, ...asked }));
}
