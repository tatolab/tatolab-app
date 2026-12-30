const DAY_MS = 24 * 60 * 60_000;

function startOfTheDayMs(timeMs: number): number {
  const day = new Date(timeMs);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
}

/** How many calendar days before `nowMs`'s day the day of `timeMs` was, both on this computer's clock: 0 for today, 1 for yesterday. */
export function calendarDaysBefore(timeMs: number, nowMs: number): number {
  return Math.round((startOfTheDayMs(nowMs) - startOfTheDayMs(timeMs)) / DAY_MS);
}
