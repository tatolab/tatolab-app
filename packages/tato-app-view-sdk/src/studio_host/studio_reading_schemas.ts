// Schemas of the readings someone else may hand the Studio back: a value a view sends as JSON, and
// what a layout pin an earlier run kept, or a view's ask, names.

import { Schema } from "effect";
import type { ExternalControlsChange, JsonValue, KeyOfAKeyboard, NodeFileStartingPoint, PortViewerTarget, PortViewerTargetThroughADisplayView, ProjectCompsRecovery, PendingChangeSettling, PerformanceRecordingBlockAsked, PerformanceRecordingChange, PerformanceRecordingPart, PastHourAsked, ProjectTickAsked, PerformanceRecordingSearch, PerformanceRecordingStretchAsked, ProjectTransactionAuthor, RemoteEventsAsked, CompTabAddress, StudioSelection } from "../studio_readings.js";
import { schemaOfThePublicType } from "./schema_of_a_public_type.js";

/** A value as JSON carries it. */
export const jsonValueSchema = schemaOfThePublicType<JsonValue>()(Schema.MutableJson);

const levelSchema = Schema.optional(Schema.mutable(Schema.Array(Schema.String)));
const selectedWireEndSchema = Schema.Struct({ node: Schema.String, port: Schema.String, member: Schema.optional(Schema.String) });

/** What Studio has selected; a selection of nodes names two or more. */
export const studioSelectionSchema = schemaOfThePublicType<StudioSelection>()(
  Schema.Union([
    Schema.Struct({ kind: Schema.Literal("nothing") }),
    Schema.Struct({ kind: Schema.Literal("project"), project_name: Schema.String, project_folder: Schema.NullOr(Schema.String) }),
    Schema.Struct({ kind: Schema.Literal("comp"), comp: Schema.String, project_folder: Schema.String }),
    Schema.Struct({ kind: Schema.Literal("node"), comp: Schema.String, node: Schema.String, level: levelSchema, instance: Schema.optional(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))) }),
    Schema.Struct({ kind: Schema.Literal("nodes"), comp: Schema.String, nodes: Schema.mutable(Schema.Array(Schema.String)).check(Schema.isMinLength(2)), level: levelSchema }),
    Schema.Struct({ kind: Schema.Literal("node_contents_row"), comp: Schema.String, node: Schema.String, path: Schema.String }),
    Schema.Struct({ kind: Schema.Literal("wire"), comp: Schema.String, source: selectedWireEndSchema, target: selectedWireEndSchema, level: levelSchema }),
  ]),
);

/** A project a tab is open on. */
export const compTabAddressSchema = schemaOfThePublicType<CompTabAddress>()(Schema.Struct({ comp: Schema.String, project_name: Schema.String, display_name: Schema.String }));

/** The output port of a running node a port viewer reads. */
export const portViewerTargetSchema = schemaOfThePublicType<PortViewerTarget>()(Schema.Struct({ comp: Schema.String, node_id: Schema.String, port: Schema.String }));

/** The output port of a running node a port viewer reads, and the display view it asks for its pictures through. */
export const portViewerTargetThroughADisplayViewSchema = schemaOfThePublicType<PortViewerTargetThroughADisplayView>()(
  Schema.Struct({ comp: Schema.String, node_id: Schema.String, port: Schema.String, display_view: Schema.optionalKey(Schema.Struct({ display: Schema.String, view: Schema.String })) }),
);

/** What a new node file starts from. */
export const nodeFileStartingPointSchema = schemaOfThePublicType<NodeFileStartingPoint>()(Schema.Literals(["python_node", "picture_effect"]));

/** What a view asks Studio to recover a project's comps with. */
export const projectCompsRecoverySchema = schemaOfThePublicType<ProjectCompsRecovery>()(Schema.Literals(["reload_the_project", "restart_the_runtime"]));

/** Whose change an undo or a redo reverses. */
export const pendingChangeSettlingSchema = schemaOfThePublicType<PendingChangeSettling>()(
  Schema.Union([
    Schema.Struct({ kind: Schema.Literal("accept") }),
    Schema.Struct({ kind: Schema.Literal("undo") }),
    Schema.Struct({
      kind: Schema.Literal("put_values_back"),
      values: Schema.mutable(Schema.Array(Schema.Struct({ comp: Schema.String, node: Schema.String, input: Schema.String, member: Schema.NullOr(Schema.String) }))),
    }),
  ]),
);

export const performanceRecordingChangeSchema = schemaOfThePublicType<PerformanceRecordingChange>()(
  Schema.Union([
    Schema.Struct({ kind: Schema.Literal("stop") }),
    Schema.Struct({ kind: Schema.Literal("add_marker"), name: Schema.String }),
    Schema.Struct({ kind: Schema.Literal("rename"), name: Schema.String }),
    Schema.Struct({ kind: Schema.Literal("keep"), is_kept: Schema.Boolean }),
    Schema.Struct({ kind: Schema.Literal("delete") }),
  ]),
);

const wholeNumberSchema = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));

export const performanceRecordingStretchAskedSchema = schemaOfThePublicType<PerformanceRecordingStretchAsked>()(
  Schema.Struct({ from_ns: wholeNumberSchema, to_ns: Schema.NullOr(wholeNumberSchema), pixels: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)) }),
);

export const performanceRecordingBlockAskedSchema = schemaOfThePublicType<PerformanceRecordingBlockAsked>()(
  Schema.Struct({ row: wholeNumberSchema, depth: wholeNumberSchema, from_ns: wholeNumberSchema, to_ns: wholeNumberSchema }),
);

export const performanceRecordingPartSchema = schemaOfThePublicType<PerformanceRecordingPart>()(Schema.Struct({ from_ns: wholeNumberSchema, to_ns: wholeNumberSchema }));

export const performanceRecordingSearchSchema = schemaOfThePublicType<PerformanceRecordingSearch>()(
  Schema.Struct({ words: Schema.String, number: Schema.NullOr(Schema.Int.check(Schema.isGreaterThanOrEqualTo(1))), from_ns: wholeNumberSchema }),
);

export const pastHourAskedSchema = schemaOfThePublicType<PastHourAsked>()(Schema.Struct({ nodes: Schema.Array(Schema.String), wires: Schema.Array(Schema.String) }));

export const projectTickAskedSchema = schemaOfThePublicType<ProjectTickAsked>()(Schema.Struct({ tick: Schema.Int, beat_epoch: wholeNumberSchema }));

/** The index of a node's row in a performance recording, `null` for the node Studio leaves to the runtime. */
export const performanceRecordingRowSchema = Schema.NullOr(wholeNumberSchema);

export const projectTransactionAuthorSchema = schemaOfThePublicType<ProjectTransactionAuthor>()(Schema.Struct({ kind: Schema.Literals(["person", "agent"]), name: Schema.String }));

/** A key of a keyboard, as a window reports one pressed or let go. */
export const keyOfAKeyboardSchema = schemaOfThePublicType<KeyOfAKeyboard>()(
  Schema.Struct({
    kind: Schema.Literal("key"),
    code: Schema.String,
    ctrl: Schema.optional(Schema.Boolean),
    shift: Schema.optional(Schema.Boolean),
    alt: Schema.optional(Schema.Boolean),
    meta: Schema.optional(Schema.Boolean),
  }),
);

/** What a person asks about the events other programs send a project. */
export const remoteEventsAskedSchema = schemaOfThePublicType<RemoteEventsAsked>()(
  Schema.Struct({ taking: Schema.Boolean, port: Schema.optional(Schema.Int), from_other_machines: Schema.optional(Schema.Boolean), replace_token: Schema.optional(Schema.Boolean) }),
);

const externalControlSchema = Schema.Union([
  keyOfAKeyboardSchema,
  Schema.Struct({ kind: Schema.Literal("event"), name: Schema.String }),
  Schema.Struct({
    kind: Schema.Literal("midi"),
    device: Schema.optional(Schema.NullOr(Schema.String)),
    channel: Schema.Int,
    message: Schema.Literals(["control_change", "note", "pitch_bend", "program_change"]),
    number: Schema.optional(Schema.NullOr(Schema.Int)),
  }),
  Schema.Struct({ kind: Schema.Literal("osc"), address: Schema.String, argument: Schema.optional(Schema.Int) }),
]);

const externalControlTargetSchema = Schema.Union([
  Schema.Struct({ kind: Schema.Literal("input"), node: Schema.String, input: Schema.String, member: Schema.optional(Schema.NullOr(Schema.String)), component: Schema.optional(Schema.NullOr(Schema.String)) }),
  Schema.Struct({ kind: Schema.Literal("action"), action: Schema.String }),
]);

/** What a person changes about the controls that move a project's inputs, as a view asks for it. */
export const externalControlsChangeSchema = schemaOfThePublicType<ExternalControlsChange>()(
  Schema.Union([
    Schema.Struct({
      kind: Schema.Literal("set_binding"),
      binding: Schema.Struct({
        binding: Schema.optional(Schema.String),
        control: externalControlSchema,
        target: externalControlTargetSchema,
        behavior: Schema.Literals(["follow", "toggle", "hold", "fire"]),
        low: Schema.optional(jsonValueSchema),
        high: Schema.optional(jsonValueSchema),
        control_low: Schema.optional(Schema.Finite),
        control_high: Schema.optional(Schema.Finite),
      }),
    }),
    Schema.Struct({ kind: Schema.Literal("remove_binding"), binding: Schema.String }),
    Schema.Struct({ kind: Schema.Literal("set_osc_listening"), listening: Schema.Boolean, port: Schema.Int, from_other_machines: Schema.Boolean }),
  ]),
);
