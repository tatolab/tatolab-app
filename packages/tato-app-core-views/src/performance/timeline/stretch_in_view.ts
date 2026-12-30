// The stretch of a recording its timeline shows, and how zooming and moving change it. Times are
// nanoseconds after the recording began.

/** The stretch shown: from one moment to a later one, within the recording. */
export interface StretchInView {
  from_ns: number;
  to_ns: number;
}

/** The shortest stretch a timeline zooms in to. */
export const SHORTEST_STRETCH_NS = 10_000;

/** The whole of a recording `lastedNs` long. */
export function wholeRecordingInView(lastedNs: number): StretchInView {
  return { from_ns: 0, to_ns: Math.max(lastedNs, SHORTEST_STRETCH_NS) };
}

export function lengthOfTheStretch(inView: StretchInView): number {
  return inView.to_ns - inView.from_ns;
}

/** `length` of the recording from `fromNs`, moved to lie within it. */
function withinTheRecording(fromNs: number, length: number, lastedNs: number): StretchInView {
  const whole = wholeRecordingInView(lastedNs);
  const heldLength = Math.min(Math.max(length, SHORTEST_STRETCH_NS), whole.to_ns);
  const from = Math.min(Math.max(fromNs, 0), whole.to_ns - heldLength);
  return { from_ns: from, to_ns: from + heldLength };
}

/** `inView` made `factor` times as long, the moment `aroundNs` staying where it is drawn. */
export function zoomedAround(inView: StretchInView, aroundNs: number, factor: number, lastedNs: number): StretchInView {
  const length = lengthOfTheStretch(inView);
  const nextLength = Math.min(Math.max(length * factor, SHORTEST_STRETCH_NS), wholeRecordingInView(lastedNs).to_ns);
  const shareBefore = (aroundNs - inView.from_ns) / length;
  return withinTheRecording(aroundNs - shareBefore * nextLength, nextLength, lastedNs);
}

/** `inView` moved `byNs` later, or earlier for a negative one. */
export function movedBy(inView: StretchInView, byNs: number, lastedNs: number): StretchInView {
  return withinTheRecording(inView.from_ns + byNs, lengthOfTheStretch(inView), lastedNs);
}

/** `inView` moved so `atNs` is in its middle. */
export function centeredOn(inView: StretchInView, atNs: number, lastedNs: number): StretchInView {
  const length = lengthOfTheStretch(inView);
  return withinTheRecording(atNs - length / 2, length, lastedNs);
}

/** The stretch between two moments, whichever is first, in whole nanoseconds within a recording `lastedNs` long. */
export function stretchBetween(oneNs: number, otherNs: number, lastedNs: number): StretchInView {
  const within = (ns: number): number => Math.min(Math.max(Math.round(ns), 0), Math.ceil(lastedNs));
  const from = within(Math.min(oneNs, otherNs));
  return { from_ns: from, to_ns: Math.max(within(Math.max(oneNs, otherNs)), from + 1) };
}

/** The share of the stretch a block fills when it is zoomed to. */
const SHARE_A_BLOCK_FILLS = 0.6;

/** The stretch that shows `fromNs` to `toNs` with some room on both sides. */
export function zoomedTo(fromNs: number, toNs: number, lastedNs: number): StretchInView {
  const length = (toNs - fromNs) / SHARE_A_BLOCK_FILLS;
  const around = { from_ns: fromNs, to_ns: fromNs + Math.max(length, SHORTEST_STRETCH_NS) };
  return centeredOn(around, (fromNs + toNs) / 2, lastedNs);
}

/** `inView`, moved only when `fromNs` to `toNs` is not in it, so its start is. */
export function movedToShow(inView: StretchInView, fromNs: number, toNs: number, lastedNs: number): StretchInView {
  if (toNs > inView.from_ns && fromNs < inView.to_ns) return inView;
  return centeredOn(inView, fromNs, lastedNs);
}
