// Each wire of a project and what became of its messages in each second of the last minute, worked
// out of the running totals the runtime sends: a rate is the difference of two totals over the time
// between them, and there is none across a wire made again or a total that started over.

import type { LivePerformanceHeld } from "@tatolab/tato-app-view-sdk/live_performance_held";
import { shortPinTypeWords } from "@tatolab/tato-app-view-sdk/pin_model/pin_type_words";
import type { EndOfAMeasuredWire, MeasuredWire } from "@tatolab/tato-app-view-sdk/studio_readings";
import { secondOfTheMinute, secondsBetween, SECONDS_OF_THE_MINUTE } from "./seconds_of_the_minute";

const COUNTS = ["sent", "read", "passed_over", "dropped"] as const;

type CountOfAWire = (typeof COUNTS)[number];

/** What became of a wire's messages in each second of the last minute, the oldest first, as a rate a second; `NaN` in a second with no rate. */
export type MinuteOfAWire = Readonly<Record<CountOfAWire, Float64Array>>;

/** A wire's figures: its minute, its messages lost in it, and its totals and the age of what was read as last measured. */
export interface FiguresOfAWire {
  readonly minute: MinuteOfAWire;
  readonly droppedInTheMinute: number;
  readonly totals: Readonly<Record<CountOfAWire, number>>;
  /** How old what was read last was as it was read, and the oldest read in the last second; `null` where nothing was, or project time doesn't run in real time. */
  readonly ageOfTheLastReadMs: number | null;
  readonly ageOfTheOldestReadMs: number | null;
}

/** One wire as the list shows it; `figures` is `null` for one worked out again at each read, on which no message is sent. */
export interface WireOfTheMinute {
  readonly id: string;
  readonly wire: MeasuredWire;
  readonly from: string;
  readonly to: string;
  readonly carries: string;
  readonly figures: FiguresOfAWire | null;
}

/** The words for a wire whose output's type is not settled. */
const TYPE_NOT_SETTLED = "Not settled";

/** An end of a wire in words, as "Camera 3, picture". */
export function endWords({ node, port }: EndOfAMeasuredWire): string {
  return `${node}, ${port}`;
}

/** What tells a wire from every other: one link into a comp can carry to several nodes in it, a wire each. */
function idOfAWire({ link, source, target }: MeasuredWire): string {
  return JSON.stringify([link, source.node_id, source.port, target.node_id, target.port]);
}

/** Every wire the project has now, by its id in the list. */
export function wiresInTheList(held: LivePerformanceHeld): readonly Pick<WireOfTheMinute, "id" | "wire">[] {
  const listed = held.wireLists.get(Number(held.seconds.at(-1)?.wires.wire_list));
  return [...(listed?.counted ?? []), ...(listed?.worked_out_at_each_read ?? [])].map((wire) => ({ id: idOfAWire(wire), wire }));
}

/** What `wire` carries in a word or two, which the filters go by. */
function carriesWords({ carries }: MeasuredWire): string {
  return carries === undefined || carries === null ? TYPE_NOT_SETTLED : shortPinTypeWords(carries);
}

/** Where each of `wires` is in the columns of each list held, -1 where it is in none. */
function placesInEachList(held: LivePerformanceHeld, wires: readonly MeasuredWire[]): ReadonlyMap<number, { places: Int32Array; counted: readonly MeasuredWire[] }> {
  const ids = wires.map(idOfAWire);
  return new Map(
    [...held.wireLists].map(([list, { counted }]) => {
      const placeOf = new Map(counted.map((wire, place) => [idOfAWire(wire), place]));
      return [list, { places: Int32Array.from(ids, (id) => placeOf.get(id) ?? -1), counted }];
    }),
  );
}

/** Whether every wire's count of messages dropped stood still over the seconds held, so that none dropped any. */
export function hasNoWireDropped({ seconds }: LivePerformanceHeld): boolean {
  return seconds.every(({ wires }, at) => {
    const before = seconds[at - 1]?.wires;
    return before === undefined || (before.wire_list === wires.wire_list && wires.dropped.every((count, wire) => count === before.dropped[wire]));
  });
}

/** Every wire the project has now, in the order the runtime lists them, those worked out at each read last, with its last minute. */
export function wiresOfTheMinute(held: LivePerformanceHeld): readonly WireOfTheMinute[] {
  const newest = held.seconds.at(-1);
  const wiresNow = newest === undefined ? undefined : held.wireLists.get(Number(newest.wires.wire_list));
  if (newest === undefined || wiresNow === undefined) return [];
  const { counted } = wiresNow;
  const minuteOf = (count: CountOfAWire) => ({ count, rates: new Float64Array(counted.length * SECONDS_OF_THE_MINUTE).fill(Number.NaN) });
  const [sent, read, passedOver, dropped] = [minuteOf("sent"), minuteOf("read"), minuteOf("passed_over"), minuteOf("dropped")];
  const droppedInTheMinute = new Float64Array(counted.length);
  const listsHeld = placesInEachList(held, counted);

  for (let at = 1; at < held.seconds.length; at += 1) {
    const [earlier, later] = [held.seconds[at - 1], held.seconds[at]];
    if (earlier === undefined || later === undefined) continue;
    const [before, after] = [listsHeld.get(Number(earlier.wires.wire_list)), listsHeld.get(Number(later.wires.wire_list))];
    const tookSeconds = secondsBetween(earlier, later);
    if (before === undefined || after === undefined || tookSeconds <= 0) continue;
    // A second never sent leaves two further apart, whose rate is that of each second between them.
    const firstSecond = Math.max(0, secondOfTheMinute(earlier, newest) + 1);
    const lastSecond = secondOfTheMinute(later, newest);
    for (let wire = 0; wire < counted.length; wire += 1) {
      const [was, is] = [before.places[wire] ?? -1, after.places[wire] ?? -1];
      if (was === -1 || is === -1 || before.counted[was]?.made !== after.counted[is]?.made) continue;
      const cameTo = (count: CountOfAWire) => Number(later.wires[count][is]) - Number(earlier.wires[count][was]);
      if (COUNTS.some((count) => cameTo(count) < 0)) continue;
      if (lastSecond >= 0) droppedInTheMinute[wire] = (droppedInTheMinute[wire] ?? 0) + cameTo("dropped");
      for (const { count, rates } of [sent, read, passedOver, dropped]) rates.fill(cameTo(count) / tookSeconds, wire * SECONDS_OF_THE_MINUTE + firstSecond, wire * SECONDS_OF_THE_MINUTE + lastSecond + 1);
    }
  }

  const described = (wire: MeasuredWire, figures: FiguresOfAWire | null): WireOfTheMinute => ({ id: idOfAWire(wire), wire, from: endWords(wire.source), to: endWords(wire.target), carries: carriesWords(wire), figures });
  return [
    ...counted.map((wire, place) => {
      const ofTheWire = ({ rates }: { rates: Float64Array }) => rates.subarray(place * SECONDS_OF_THE_MINUTE, (place + 1) * SECONDS_OF_THE_MINUTE);
      const { wires } = newest;
      return described(wire, {
        minute: { sent: ofTheWire(sent), read: ofTheWire(read), passed_over: ofTheWire(passedOver), dropped: ofTheWire(dropped) },
        droppedInTheMinute: droppedInTheMinute[place] ?? 0,
        totals: { sent: Number(wires.sent[place]), read: Number(wires.read[place]), passed_over: Number(wires.passed_over[place]), dropped: Number(wires.dropped[place]) },
        ageOfTheLastReadMs: wires.age_of_the_last_read_ms?.[place] ?? null,
        ageOfTheOldestReadMs: wires.age_of_the_oldest_read_ms?.[place] ?? null,
      });
    }),
    ...wiresNow.worked_out_at_each_read.map((wire) => described(wire, null)),
  ];
}

/** `figures`' rate of `count` in the second `second` of its minute, the last by default; `null` where it has none. */
export function rateOf(figures: FiguresOfAWire | null, count: CountOfAWire, second = SECONDS_OF_THE_MINUTE - 1): number | null {
  const rate = figures?.minute[count][second];
  return rate === undefined || Number.isNaN(rate) ? null : rate;
}

/** The columns the list of wires can be put in the order of. */
export type WireColumnId = "from" | "to" | "carries" | "sent" | "read" | "passed_over" | "dropped" | "dropped_in_the_minute" | "minute";

const inWordsOrder = new Intl.Collator("en-US", { numeric: true });

/** What `wire` is put in order by in the column `column`: words, a figure, or `null` for none. */
function sortedOn(wire: WireOfTheMinute, column: WireColumnId): string | number | null {
  switch (column) {
    case "from":
      return wire.from;
    case "to":
      return wire.to;
    case "carries":
      return wire.carries;
    case "sent":
    case "read":
    case "passed_over":
    case "dropped":
      return rateOf(wire.figures, column);
    case "dropped_in_the_minute":
    case "minute":
      return wire.figures?.droppedInTheMinute ?? null;
  }
}

/** `wires` in the order of `column`, those alike in it as the runtime lists them and those with nothing in it last whichever way it goes. */
export function wiresInOrder(wires: readonly WireOfTheMinute[], column: WireColumnId, isDescending: boolean): readonly WireOfTheMinute[] {
  const direction = isDescending ? -1 : 1;
  return wires
    .map((wire) => ({ wire, on: sortedOn(wire, column) }))
    .sort((one, other) => {
      if (one.on === null || other.on === null) return Number(one.on === null) - Number(other.on === null);
      if (typeof one.on === "string" || typeof other.on === "string") return direction * inWordsOrder.compare(String(one.on), String(other.on));
      // A rate in whole messages, as it is shown: a hundredth of one more would put alike rows in another order each second.
      return direction * (Math.round(one.on) - Math.round(other.on));
    })
    .map(({ wire }) => wire);
}

/** Which wires are shown: all, those that dropped in the last minute, or those that carry one kind of thing. */
export type WiresFilter = { kind: "all" } | { kind: "dropping" } | { kind: "carries"; carries: string };

/** `wires` that `filter` picks, with every word of `search` in the name of a node, a comp or a port they run between. */
export function wiresPicked(wires: readonly WireOfTheMinute[], filter: WiresFilter, search: string): readonly WireOfTheMinute[] {
  const words = search.toLowerCase().split(/\s+/).filter((word) => word !== "");
  return wires.filter((wire) => {
    if (filter.kind === "dropping" && (wire.figures?.droppedInTheMinute ?? 0) === 0) return false;
    if (filter.kind === "carries" && wire.carries !== filter.carries) return false;
    if (words.length === 0) return true;
    const names = `${wire.from} ${wire.wire.source.comp ?? ""} ${wire.to} ${wire.wire.target.comp ?? ""}`.toLowerCase();
    return words.every((word) => names.includes(word));
  });
}

/** Each kind of thing `wires` carry and how many carry it, the most first. */
export function kindsCarried(wires: readonly WireOfTheMinute[]): readonly { carries: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const { carries } of wires) counts.set(carries, (counts.get(carries) ?? 0) + 1);
  return [...counts].map(([carries, count]) => ({ carries, count })).sort((one, other) => other.count - one.count || inWordsOrder.compare(one.carries, other.carries));
}
