import { expect, test } from "vitest";
import { arrowsOfTheMessagesOf } from "./message_arrows";
import { stretchByLane } from "./recorded_lanes";
import { blockMadeUp, MS, recordingMadeUp } from "./recording_made_up_test_support";
import { lanesOf, placedOneBelowAnother, timelineRowsOf } from "./timeline_rows";

const whole = stretchByLane(recordingMadeUp());
const block = blockMadeUp({ row: 3, depth: 0, from_ns: 31 * MS, to_ns: 31 * MS });

function arrowsWith(foldedGroups: ReadonlySet<string>) {
  const { placed: rows } = placedOneBelowAnother(timelineRowsOf(whole, null, foldedGroups));
  return arrowsOfTheMessagesOf(block, { row: 3, depth: 0 }, whole, rows, lanesOf(rows));
}

test("an arrow leads from the end of what sent a message to the beginning of what read it, on their lanes", () => {
  const [read, sent] = arrowsWith(new Set());
  expect([read?.from.at_ns, read?.to.at_ns]).toEqual([24 * MS, 31 * MS]);
  // Read while its sender still ran.
  expect([sent?.from.at_ns, sent?.to.at_ns]).toEqual([31.5 * MS, 31.5 * MS]);
  expect(read?.to.down).toBe(sent?.from.down);
  expect(read?.from.down).toBeLessThan(read?.to.down ?? 0);
  expect(sent?.to.down).toBeGreaterThan(sent?.from.down ?? 0);
});

test("an arrow to a folded group ends on its heading", () => {
  const { placed: rows } = placedOneBelowAnother(timelineRowsOf(whole, null, new Set(["group 1"])));
  expect(new Set(arrowsWith(new Set(["group 1"])).flatMap(({ from, to }) => [from.down, to.down]))).toEqual(new Set([(rows[0]?.row.height ?? 0) / 2]));
});
