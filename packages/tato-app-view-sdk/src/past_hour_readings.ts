// What some nodes and wires of a project did over the past hour, a point every ten seconds, as the runtime's
// `read_past_hour` answers: the control contract's own under plain names, beside the edits made in it.

import type { ReadPastHourToolResult } from "@tatolab/runtime-client/contract";
import type { ProjectTransaction } from "./studio_readings.js";

export type { NodeOverThePastHourOnTheWire as NodeOverThePastHour, ReadPastHourToolResult as PastHourMeasured, WireOverThePastHourOnTheWire as WireOverThePastHour } from "@tatolab/runtime-client/contract";

/** The nodes, by their graph ids, and the wires, by their links' ids, whose past hour is asked for. */
export type PastHourAsked = { nodes: readonly string[]; wires: readonly string[] };

/** The past hour of a project: what was asked for of it, and every edit made in it, the newest first. */
export type ProjectPastHour = { measured: ReadPastHourToolResult; edits: ProjectTransaction[] };

/** The past hour of a project, or why it was not read, in Studio's or the runtime's words. */
export type ProjectPastHourReading = { kind: "read"; read: ProjectPastHour } | { kind: "not_read"; because: string };
