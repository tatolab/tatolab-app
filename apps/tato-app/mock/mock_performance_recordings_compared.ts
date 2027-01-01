// Two of the mock's performance recordings beside each other, as the runtime's `compare_recordings` answers them.

import type { ComparedTimesOfRecordedBlocks, PerformanceRecordingsCompared, PicturesOfANodeTogether, TimesOfRecordedBlocks, TotalOfRecordedBlocks } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { MockPerformanceRecordingContents } from "./mock_performance_recording_contents";

/** One of the two compared: what it holds, how long it lasted, and the size its scene was drawn at. */
interface SideCompared {
  contents: MockPerformanceRecordingContents;
  lastedNs: number;
  drawScale: number;
}

function picturesTogether({ contents }: SideCompared): PicturesOfANodeTogether | null {
  const { finished_after_ns: finished, picture_count, row } = contents.picturesOf(null);
  const gaps = Array.from(finished.subarray(1), (at, place) => at - (finished[place] ?? 0)).sort((one, other) => one - other);
  if (gaps.length === 0 || row === null) return null;
  const within = (share: number): number => gaps[Math.ceil(gaps.length * share) - 1] ?? 0;
  const { rows } = contents.stretchOf({ from_ns: 0, to_ns: 1, pixels: 1 });
  return { node: rows[row]?.name ?? "", row, picture_count, per_second: (gaps.length * 1e9) / ((finished.at(-1) ?? 0) - (finished[0] ?? 0)), median_gap_ns: within(0.5), ninety_ninth_gap_ns: within(0.99), longest_gap_ns: gaps.at(-1) ?? 0 };
}

/** What makes the totals of two recordings the same: their node, kind and name, and those they are inside of. */
function sharedBy(totals: readonly TotalOfRecordedBlocks[], total: TotalOfRecordedBlocks): string {
  const around = total.inside_of === null ? undefined : totals[total.inside_of];
  return [total.node ?? "", total.kind, total.name, around === undefined ? "" : around.name].join("\n");
}

const timesOf = ({ block_count, lasted_ns_in_all, median_lasted_ns, longest_lasted_ns, median_graphics_work, graphics_work_in_all }: TotalOfRecordedBlocks): TimesOfRecordedBlocks => ({ block_count, lasted_ns_in_all, median_lasted_ns, ninety_ninth_lasted_ns: longest_lasted_ns, longest_lasted_ns, median_graphics_work, graphics_work_in_all });

/** `a` and `b` beside each other. */
export function mockRecordingsCompared(a: SideCompared, b: SideCompared): Omit<PerformanceRecordingsCompared, "packages_that_differ"> {
  const [ofA, ofB] = [a, b].map(({ contents, lastedNs }) => contents.totalsOf({ from_ns: 0, to_ns: lastedNs }).totals);
  const times: ComparedTimesOfRecordedBlocks[] = [];
  const placeOfEach = new Map<string, number>();
  for (const [side, totals] of [["a", ofA ?? []], ["b", ofB ?? []]] as const) {
    // Those inside of no other first, so each comes after the one it is inside of.
    for (const total of [...totals].sort((one, other) => Number(one.inside_of !== null) - Number(other.inside_of !== null))) {
      const shared = sharedBy(totals, total);
      const place = placeOfEach.get(shared);
      const already = place === undefined ? undefined : times[place];
      if (already !== undefined) already[side] = timesOf(total);
      else {
        const around = total.inside_of === null ? undefined : totals[total.inside_of];
        placeOfEach.set(shared, times.length);
        times.push({ name: total.name, kind: total.kind, node: total.node, inside_of: around === undefined ? null : (placeOfEach.get(sharedBy(totals, around)) ?? null), a: null, b: null, [side]: timesOf(total) });
      }
    }
  }
  const drawScales = { node: "Scene Render", input: "draw_scale", a: String(a.drawScale), b: String(b.drawScale) };
  return { pictures: { a: picturesTogether(a), b: picturesTogether(b) }, times, more_times: false, input_values: { that_differ: a.drawScale === b.drawScale ? [] : [drawScales], nodes_only_in_a: [], nodes_only_in_b: [], more: false } };
}
