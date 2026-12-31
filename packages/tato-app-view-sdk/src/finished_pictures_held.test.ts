import { expect, test } from "vitest";
import { allPicturesHeldOf, finishedPicturesHeldWith, NO_PICTURES_HELD, untimedPicturesOf } from "./finished_pictures_held.js";
import type { PicturesFinished } from "./studio_readings.js";

const sent = (atMs: readonly number[], startsOver = false, untimed = 0): PicturesFinished => ({
  project_id: "p",
  node: "n",
  starts_over: startsOver,
  tick_ms: 20,
  pictures: { finished_at_us: atMs.map((at) => at * 1000), tick: atMs.map((at) => at / 20), beat_epoch: atMs.map(() => 1), while_held: atMs.map(() => false) },
  untimed,
});

test("pictures are added in the order they were finished, those over a minute older than the newest are let go of, and starting over lets go of all", () => {
  const held = finishedPicturesHeldWith(finishedPicturesHeldWith(NO_PICTURES_HELD, sent([20, 60], true, 2), 0), sent([40, 60_040], false, 1), 60_000);
  expect([held.pictures.map(({ finishedAtMs }) => finishedAtMs), untimedPicturesOf(held)]).toEqual([[40, 60, 60_040], 3]);
  expect(untimedPicturesOf(finishedPicturesHeldWith(held, sent([]), 60_001))).toBe(1);
  const startedOver = finishedPicturesHeldWith(held, sent([80], true), 60_001);
  expect([startedOver.pictures.map(({ tick }) => tick), untimedPicturesOf(startedOver)]).toEqual([[4], 0]);
});

test("all that is held is sent on as it was given, one of no tick and a clock of none among it", () => {
  const { tick_ms: _tick, ...onNoTick } = sent([20, 40], true, 4);
  const given: PicturesFinished = { ...onNoTick, pictures: { ...onNoTick.pictures, tick: [null, 2], beat_epoch: [null, 1], while_held: [true, false] } };
  expect(allPicturesHeldOf({ project_id: "p", node: "n" }, finishedPicturesHeldWith(NO_PICTURES_HELD, given, 0))).toEqual(given);
});
