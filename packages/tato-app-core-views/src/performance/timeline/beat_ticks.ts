// The ticks of a recording's beat along a timeline: how far apart they are, which of them get their
// number written, and which pictures came late.

import type { PerformanceRecordingPictures } from "@tatolab/tato-app-view-sdk/studio_readings";
import { firstPlaceWhere } from "./recorded_lanes";

/** How many ticks apart two pictures are before the later one is late: the rule the runtime's own pacing check uses. */
const LATE_FROM_TICKS = 1.5;

/** How far apart the ticks mostly are; `null` for a recording with fewer than two. */
export function timeBetweenTicks(pictures: PerformanceRecordingPictures): number | null {
  const gaps: number[] = [];
  for (let place = 1; place < pictures.tick_count; place += 1) {
    if (pictures.tick[place] === (pictures.tick[place - 1] ?? 0) + 1) gaps.push((pictures.tick_began_after_ns[place] ?? 0) - (pictures.tick_began_after_ns[place - 1] ?? 0));
  }
  return gaps.length === 0 ? null : (gaps.sort((one, other) => one - other)[gaps.length >> 1] ?? null);
}

/** Whether a picture finished `gap` after the one before it is late, on ticks `tick` apart, both in one unit. */
export function isLate(gap: number, tick: number | null): boolean {
  return tick !== null && gap > LATE_FROM_TICKS * tick;
}

/** The ticks a ruler writes the numbers of are this many apart: 1, 2, 5, 10, 20 and so on. */
function roundStepOfAtLeast(ticks: number): number {
  const power = 10 ** Math.floor(Math.log10(Math.max(ticks, 1)));
  const step = [1, 2, 5, 10].find((times) => times * power >= ticks) ?? 10;
  return step * power;
}

export interface TickOnTheRuler {
  began_after_ns: number;
  tick: number;
}

/** The ticks between `fromNs` and `toNs` whose number is a multiple of a round step, at least `apartNs` apart. */
export function ticksToWrite(pictures: PerformanceRecordingPictures, tickNs: number, fromNs: number, toNs: number, apartNs: number): TickOnTheRuler[] {
  const step = roundStepOfAtLeast(apartNs / tickNs);
  const first = firstPlaceWhere({ first: 0, end: pictures.tick_count }, (place) => (pictures.tick_began_after_ns[place] ?? 0) >= fromNs);
  const written: TickOnTheRuler[] = [];
  for (let place = first; place < pictures.tick_count; place += 1) {
    const began = pictures.tick_began_after_ns[place] ?? 0;
    if (began > toNs) break;
    const tick = pictures.tick[place] ?? 0;
    if (tick % step === 0) written.push({ began_after_ns: began, tick });
  }
  return written;
}

/** The tick under way at `atNs`; `null` before the first. */
export function tickUnderWayAt(pictures: PerformanceRecordingPictures, atNs: number): number | null {
  const next = firstPlaceWhere({ first: 0, end: pictures.tick_count }, (place) => (pictures.tick_began_after_ns[place] ?? 0) > atNs);
  return next === 0 ? null : (pictures.tick[next - 1] ?? null);
}

/** The moments a ruler writes for a recording on no beat: round ones between `fromNs` and `toNs`, at least `apartNs` apart. */
export function momentsToWrite(fromNs: number, toNs: number, apartNs: number): number[] {
  const step = roundStepOfAtLeast(apartNs);
  const moments: number[] = [];
  for (let moment = Math.ceil(fromNs / step) * step; moment <= toNs; moment += step) moments.push(moment);
  return moments;
}
