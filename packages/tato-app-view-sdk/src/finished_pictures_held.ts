// The pictures a node finished in the last minute, held together from what the runtime sends of them.

import type { PicturesFinished } from "./studio_readings.js";

/** How long a picture is held after it was finished, by the newest: a minute. */
const HELD_FOR_MS = 60_000;

/** One picture a node finished. */
export interface FinishedPictureHeld {
  /** On the machine's clock, in milliseconds. */
  readonly finishedAtMs: number;
  /** The tick of the project's clock it is of; `null` for a node on an interval of its own, or on none. */
  readonly tick: number | null;
  readonly beatEpoch: number | null;
  readonly isWhileHeld: boolean;
}

/** The pictures held, by when each was finished. */
export interface FinishedPicturesHeld {
  readonly pictures: readonly FinishedPictureHeld[];
  /** How long one tick of the project's clock is; `null` for a clock no picture is late for. */
  readonly tickMs: number | null;
  /** How many more were finished whose graphics the graphics card told no times of. */
  readonly untimed: number;
}

export const NO_PICTURES_HELD: FinishedPicturesHeld = { pictures: [], tickMs: null, untimed: 0 };

const numberOrNull = (told: number | bigint | null | undefined): number | null => (told === null || told === undefined ? null : Number(told));

/** `held` with what the runtime sent next: in place of it all where that starts over, else after it, letting go of the pictures finished before the last minute. */
export function finishedPicturesHeldWith(held: FinishedPicturesHeld, finished: PicturesFinished): FinishedPicturesHeld {
  const before = finished.starts_over ? NO_PICTURES_HELD : held;
  const { finished_at_us, tick, beat_epoch, while_held } = finished.pictures;
  const sent = finished_at_us.map((at, place): FinishedPictureHeld => ({ finishedAtMs: Number(at) / 1000, tick: numberOrNull(tick[place]), beatEpoch: numberOrNull(beat_epoch[place]), isWhileHeld: while_held[place] === true }));
  const pictures = [...before.pictures, ...sent].sort((one, other) => one.finishedAtMs - other.finishedAtMs);
  const oldestHeldMs = (pictures.at(-1)?.finishedAtMs ?? 0) - HELD_FOR_MS;
  return { pictures: pictures.filter(({ finishedAtMs }) => finishedAtMs >= oldestHeldMs), tickMs: finished.tick_ms ?? null, untimed: before.untimed + Number(finished.untimed) };
}

/** All that is held of the pictures `node` of the project `projectId` finished, as the runtime sends the last minute to whoever starts to follow them. */
export function allPicturesHeldOf({ project_id, node }: Pick<PicturesFinished, "project_id" | "node">, { pictures, tickMs, untimed }: FinishedPicturesHeld): PicturesFinished {
  return {
    project_id,
    node,
    starts_over: true,
    ...(tickMs === null ? {} : { tick_ms: tickMs }),
    pictures: {
      finished_at_us: pictures.map(({ finishedAtMs }) => Math.round(finishedAtMs * 1000)),
      tick: pictures.map(({ tick }) => tick),
      beat_epoch: pictures.map(({ beatEpoch }) => beatEpoch),
      while_held: pictures.map(({ isWhileHeld }) => isWhileHeld),
    },
    untimed,
  };
}
