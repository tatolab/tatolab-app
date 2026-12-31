// The seconds of the last minute, as every live chart has them: one place for each, the newest last.

import type { LivePerformanceOfOneSecond } from "@tatolab/tato-app-view-sdk/studio_readings";

/** How many seconds a minute's chart has. */
export const SECONDS_OF_THE_MINUTE = 60;

/** How long after `earlier` `later` was measured, in seconds. */
export const secondsBetween = (earlier: LivePerformanceOfOneSecond, later: LivePerformanceOfOneSecond): number => (Number(later.measured_at_us) - Number(earlier.measured_at_us)) / 1e6;

/** Which second of the minute that ends with `newest` was `measured`: the last for `newest`, negative for one before the minute. */
export const secondOfTheMinute = (measured: LivePerformanceOfOneSecond, newest: LivePerformanceOfOneSecond): number => SECONDS_OF_THE_MINUTE - 1 - Math.round(secondsBetween(measured, newest));

/** Which second of the minute that ends with `newest` holds the moment `atMs` of the machine's clock; `null` for one it does not reach. */
export function secondOfTheMinuteHolding(atMs: number, newest: LivePerformanceOfOneSecond): number | null {
  const ago = Math.floor((Number(newest.measured_at_us) / 1000 - atMs) / 1000);
  return ago < 0 || ago >= SECONDS_OF_THE_MINUTE ? null : SECONDS_OF_THE_MINUTE - 1 - ago;
}
