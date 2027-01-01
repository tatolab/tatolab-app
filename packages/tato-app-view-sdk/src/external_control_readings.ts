// The keys, MIDI and OSC controls and events that move a project's inputs and press its actions, as the
// runtime's `list_external_controls` and `learn_external_control` answer them, and what a view asks to
// change about them.

import type { ExternalControl, ExternalControlBehavior, ExternalControlBindingListed, ExternalControlTarget, LearnExternalControlToolResult, ListExternalControlsToolResult, RemoteEventsOnTheWire, SetRemoteEventsToolResult } from "@tatolab/runtime-client/contract";
import type { JsonValue } from "./studio_readings.js";

export type { ExternalControl, ExternalControlBehavior, ExternalControlBindingListed, ExternalControlTarget, LearnExternalControlToolResult, ListExternalControlsToolResult, RemoteEventsOnTheWire, SetRemoteEventsToolResult };

/** A key of a keyboard: where it is, as `KeyboardEvent.code` names it, and the modifiers held. */
export type KeyOfAKeyboard = Extract<ExternalControl, { kind: "key" }>;

/** The MIDI devices, whether OSC is listened for, and a project's bindings; or why they were not listed, in Studio's or the runtime's words. */
export type ExternalControlsReading = { kind: "listed"; listing: ListExternalControlsToolResult } | { kind: "not_listed"; because: string };

/** The control a person moved; or why none could be heard. */
export type ExternalControlLearning = { kind: "learned"; learned: LearnExternalControlToolResult } | { kind: "left" } | { kind: "not_learned"; because: string };

/** A binding as a view asks for it to be saved. */
export interface ExternalControlBindingAsked {
  /** The binding to replace, by its UUID; absent, one more is made. */
  binding?: string;
  control: ExternalControl;
  target: ExternalControlTarget;
  behavior: ExternalControlBehavior;
  /** The input's value at the control's low end; absent, the runtime's own for the input. */
  low?: JsonValue;
  /** The input's value at the control's high end; absent, the runtime's own for the input. */
  high?: JsonValue;
  /** The number the control sends at its low end, 0 when absent. */
  control_low?: number;
  /** The number the control sends at its high end, 1 when absent. */
  control_high?: number;
}

/** What a person changes about the controls of a project: a binding saved, one removed, or whether the runtime listens for OSC messages. */
export type ExternalControlsChange =
  | { kind: "set_binding"; binding: ExternalControlBindingAsked }
  | { kind: "remove_binding"; binding: string }
  | { kind: "set_osc_listening"; listening: boolean; port: number; from_other_machines: boolean };

/** What a person asks about the events other programs send a project: whether it takes them, and on which port, from where and under which token; each left out, as it was. */
export interface RemoteEventsAsked {
  taking: boolean;
  port?: number;
  from_other_machines?: boolean;
  /** Whether the token is replaced, so programs holding the one before are refused. */
  replace_token?: boolean;
}

/** Whether and where the project takes events now, and the token a program sends with each; or why nothing was changed. */
export type RemoteEventsSetting = { kind: "set"; set: SetRemoteEventsToolResult } | { kind: "not_set"; because: string };
