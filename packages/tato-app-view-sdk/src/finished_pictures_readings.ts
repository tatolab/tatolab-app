// When a node of an open project finished each picture, as the runtime's `pictures_finished` sends it, and
// what every node did in one tick, as its `read_project_tick` answers: the control contract's own under plain names.

import type { PicturesFinishedOnTheWire, ReadProjectTickToolResult } from "@tatolab/runtime-client/contract";

export type { NodeOfOneTickOnTheWire as NodeOfOneTick, PicturesFinishedOnTheWire as PicturesFinished, ReadProjectTickToolResult as ProjectTick } from "@tatolab/runtime-client/contract";

/** The pictures a node finished that were not given before, as the runtime's `pictures_finished` sends them: those of the last minute first, then as they come; or why they are not told, in Studio's or the runtime's words. */
export type FinishedPicturesReading = { kind: "finished"; finished: PicturesFinishedOnTheWire } | { kind: "not_told"; because: string };

/** One tick of a project's clock, as `pictures_finished` gives it of a picture. */
export type ProjectTickAsked = { tick: number; beat_epoch: number };

/** What every node of a project did in one tick, or why it was not read, in Studio's or the runtime's words. */
export type ProjectTickReading = { kind: "read"; read: ReadProjectTickToolResult } | { kind: "not_read"; because: string };
