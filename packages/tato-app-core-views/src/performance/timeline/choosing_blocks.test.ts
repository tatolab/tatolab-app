import type { PerformanceRecordingStretch, PerformanceRecordingStretchAsked } from "@tatolab/tato-app-view-sdk/studio_readings";
import { expect, test } from "vitest";
import { blockTheKeyChooses, chosenAs, type BlocksToChooseFrom, type KeyThatChooses } from "./choosing_blocks";
import { laneOfTheNewestPicture, stretchByLane } from "./recorded_lanes";
import { LASTED_NS, picturesMadeUp, recordingMadeUp } from "./recording_made_up_test_support";
import { wholeRecordingInView, type StretchInView } from "./stretch_in_view";
import { PIXELS_OF_THE_WHOLE_RECORDING } from "./stretch_reading";
import type { ChosenBlock } from "./timeline_painting";
import { lanesOf, placedOneBelowAnother, timelineRowsOf } from "./timeline_rows";

const RUNS = 5_000;
const RUN_EVERY_NS = LASTED_NS / RUNS;
const RUN_LASTS_NS = RUN_EVERY_NS / 4;

/** `RUNS` runs of one node, those that begin in one pixel drawn as one, as the runtime answers them. */
function denseStretch({ from_ns, to_ns, pixels }: PerformanceRecordingStretchAsked): PerformanceRecordingStretch {
  const to = to_ns ?? LASTED_NS;
  const pixelNs = Math.ceil((to - from_ns) / pixels);
  const drawn: { began: number; lasted: number; standsFor: number; pixel: number }[] = [];
  for (let run = 0; run < RUNS; run += 1) {
    const began = run * RUN_EVERY_NS;
    if (began + RUN_LASTS_NS < from_ns || began > to) continue;
    const pixel = Math.floor(began / pixelNs);
    const last = drawn.at(-1);
    if (last?.pixel === pixel && RUN_LASTS_NS < pixelNs) Object.assign(last, { lasted: began + RUN_LASTS_NS - last.began, standsFor: last.standsFor + 1 });
    else drawn.push({ began, lasted: RUN_LASTS_NS, standsFor: 1, pixel });
  }
  const zeros = drawn.map(() => 0);
  const answer = recordingMadeUp(from_ns, to);
  return {
    ...answer,
    blocks: {
      count: drawn.length,
      began_after_ns: Float64Array.from(drawn, ({ began }) => began),
      lasted_ns: Float64Array.from(drawn, ({ lasted }) => lasted),
      tick: Float64Array.from(zeros),
      row: Uint32Array.from(drawn, () => 1),
      name: Uint32Array.from(zeros),
      stands_for: Uint32Array.from(drawn, ({ standsFor }) => standsFor),
      messages: Uint32Array.from(zeros),
      beat_epoch: Uint32Array.from(zeros),
      depth: Uint16Array.from(zeros),
      tick_counts: Uint8Array.from(zeros),
      marks: Uint8Array.from(zeros),
    },
  };
}

/** Presses `key` with the run that began at run `from` chosen, `inView` read and shown 100 points wide, and answers the run chosen. */
async function runChosenBy(key: KeyThatChooses, from: number | null, inView: StretchInView): Promise<number | null> {
  const whole = stretchByLane(denseStretch({ from_ns: 0, to_ns: null, pixels: PIXELS_OF_THE_WHOLE_RECORDING }));
  const pictures = { ...picturesMadeUp(), row: null, picture_count: 0 };
  const { placed } = placedOneBelowAnother(timelineRowsOf(whole, null, new Set()));
  const drawn = { held: stretchByLane(denseStretch({ ...inView, pixels: 100 })), pictures, newestPicture: laneOfTheNewestPicture(pictures, LASTED_NS) };
  const choices: BlocksToChooseFrom = { drawn, isFineEnough: true, nsOfAPixel: (inView.to_ns - inView.from_ns) / 100, whole, lanes: lanesOf(placed), inView, read: async (stretch) => denseStretch(stretch) };
  const lane = choices.lanes[0];
  if (lane === undefined) throw new Error("the runs have no lane");
  const chosen: ChosenBlock | null = from === null ? null : { rowKey: lane.row.key, depth: 0, began_after_ns: from * RUN_EVERY_NS, ended_after_ns: from * RUN_EVERY_NS, words: { name: "", facts: [] }, asked: null, is_known_by_itself: false };
  const next = await blockTheKeyChooses(key, choices, chosen);
  return next === null ? null : chosenAs(next, null).began_after_ns / RUN_EVERY_NS;
}

/** The stretch from the middle of run `from` to a quarter of the way to the next one, zoomed in on it. */
const zoomedInOn = (run: number): StretchInView => ({ from_ns: run * RUN_EVERY_NS + RUN_LASTS_NS / 4, to_ns: run * RUN_EVERY_NS + RUN_LASTS_NS / 2 });

test("Left and Right pass no run over, wherever the whole recording draws several as one", async () => {
  for (const run of [1_000, 1_001, 1_002, 1_003, 1_004, 1_005]) {
    expect(await runChosenBy("ArrowRight", run, zoomedInOn(run))).toBe(run + 1);
    expect(await runChosenBy("ArrowLeft", run, zoomedInOn(run))).toBe(run - 1);
  }
});

test("Home and End choose the first and last run themselves, and nothing is past them", async () => {
  expect(await runChosenBy("Home", 1_000, zoomedInOn(1_000))).toBe(0);
  expect(await runChosenBy("End", 1_000, zoomedInOn(1_000))).toBe(RUNS - 1);
  expect(await runChosenBy("ArrowRight", RUNS - 1, zoomedInOn(RUNS - 1))).toBeNull();
  expect(await runChosenBy("ArrowLeft", 0, zoomedInOn(0))).toBeNull();
});

test("with none chosen, a run that began before what is shown is chosen when it fills it", async () => {
  expect(await runChosenBy("ArrowRight", null, zoomedInOn(1_000))).toBe(1_000);
  expect(await runChosenBy("ArrowRight", null, wholeRecordingInView(LASTED_NS))).toBe(0);
});
