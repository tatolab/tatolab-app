// What a person picked of the past hour, which outlives a look at another tab and a project that reloads.

/** A node or a wire whose hour can be drawn. */
export interface SubjectOfTheHour {
  /** A node's graph id, or a wire's two ends, which stay as the project reloads. */
  readonly id: string;
  /** What the runtime is asked for it by: a node's graph id, or the id a wire's link has now. */
  readonly askedAs: string;
  readonly name: string;
  /** The comp it is in, `""` for none. */
  readonly comp: string;
}

export interface HourPicks {
  /** The nodes or wires drawn, in the order they were added. */
  readonly drawn: readonly SubjectOfTheHour[];
  readonly trackId: string | null;
  readonly chosenEdits: readonly string[];
}

export const HOUR_PICKS_AT_FIRST: HourPicks = { drawn: [], trackId: null, chosenEdits: [] };

/** How many nodes or wires an hour begins with where none is chosen. */
export const DRAWN_AT_FIRST = 3;
