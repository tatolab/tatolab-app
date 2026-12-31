// The mock runtime's past hour: a virtual set opened 57 minutes ago and stopped for two of them, whose Scene Render
// takes the graphics card longer after each edit, one minute of which holds a dozen.

import type { MeasuredNode, MeasuredWire, ProjectPastHour, ProjectTransaction } from "@tatolab/tato-app-view-sdk/studio_readings";
import { mockTransaction } from "./mock_project_transactions";

const POINT_MS = 10_000;
const MINUTE_MS = 60_000;
const OPENED_MINUTES_AGO = 57;
const STOPPED_MINUTES_AGO = { from: 33, to: 31 } as const;
/** How many minutes ago each edit was, and how many times longer the graphics card takes after it. */
const EDITS = [
  { minutesAgo: 51, node: "Instances", input: "rate", from: 5, to: 10, author: { kind: "person", name: "Sam" }, takesTimes: 1.05 },
  { minutesAgo: 40, node: "Scene Render", input: "reflections", from: false, to: true, author: { kind: "person", name: "Sam" }, takesTimes: 1.4 },
  ...Array.from({ length: 12 }, (_, at) => ({ minutesAgo: 19 - at / 15, node: "Compositor", input: "contrast", from: 1 + at / 100, to: 1 + (at + 1) / 100, author: { kind: "agent", name: "claude-code" }, takesTimes: 1.02 })),
] as const;

/** A number from -1 to 1 that is always the same for `at` and `of`. */
const wobble = (at: number, of: number): number => ((Math.sin(at * 12.9898 + of * 78.233) * 43758.5453) % 1);

/** A node with the milliseconds a run of it takes an hour ago, and what it reports. */
interface NodeOfTheMockHour {
  node: MeasuredNode;
  msARun: number;
  graphicsMsARun: number | null;
  values: readonly { name: string; value: number }[];
}

type WireOfTheMockHour = MeasuredWire & { sentASecond: number; passedOver: number; dropped: number };

/** The past hour of `nodes` and `wires`, and its edits, each of the node `nodeIdOf` gives the id of. */
export function mockPastHourOf(nodes: readonly NodeOfTheMockHour[], wires: readonly WireOfTheMockHour[], nodeIdOf: (node: string) => string): ProjectPastHour {
  const nowMs = Date.now();
  const lastEndMs = Math.floor(nowMs / POINT_MS) * POINT_MS;
  const points = Array.from({ length: (OPENED_MINUTES_AGO * MINUTE_MS) / POINT_MS }, (_, at) => lastEndMs - at * POINT_MS)
    .reverse()
    .map((endedAtMs) => ({ endedAtMs, number: Math.round(endedAtMs / POINT_MS), minutesAgo: (nowMs - endedAtMs) / MINUTE_MS }))
    .filter(({ minutesAgo }) => minutesAgo > STOPPED_MINUTES_AGO.from || minutesAgo < STOPPED_MINUTES_AGO.to);
  /** How much longer than an hour ago something takes at each point, `growth` of it by the end beside what each edit made of it. */
  const slowedAt = points.map(({ minutesAgo }) => EDITS.reduce((times, edit) => (edit.minutesAgo > minutesAgo ? times * edit.takesTimes : times), 1 + (OPENED_MINUTES_AGO - minutesAgo) / 220));
  const ofEachPoint = (figure: (number: number, slowed: number) => number | null) => points.map(({ number }, at) => figure(number, slowedAt[at] ?? 1));
  const applied = (edit: (typeof EDITS)[number], at: number): ProjectTransaction => {
    const setting = (to: number | boolean) => ({ operation: "set_node_input_value", comp: "main", node: nodeIdOf(edit.node), input: edit.input, from: edit.from, to });
    return { ...mockTransaction(1_000 + at, edit.author, [setting(edit.to)], []), applied_at: new Date(nowMs - edit.minutesAgo * MINUTE_MS).toISOString().replace(/\.\d{3}Z$/, "Z") };
  };
  return {
    measured: {
      tick_ms: 1000 / 60,
      points: {
        ended_at_us: points.map(({ endedAtMs }) => endedAtMs * 1000),
        ended_at_unix_ms: points.map(({ endedAtMs }) => endedAtMs),
        seconds_measured: points.map(() => 10),
        ticks_skipped_for_the_graphics_card: points.map(() => 0),
      },
      nodes: nodes.map(({ node, msARun, graphicsMsARun, values }, of) => {
        const isRun = node.runs === "on_each_tick_or_message";
        const time = (times: number) => ofEachPoint((number) => (isRun ? msARun * times * (1 + wobble(number, of) * 0.08) : null));
        const gap = (longer: number) => ofEachPoint((number, slowed) => (isRun ? 1000 / 60 + longer * slowed * (0.6 + Math.abs(wobble(number, of + 9))) : null));
        return {
          node_id: node.node_id,
          node: node.node,
          ...(node.comp === undefined || node.comp === null ? {} : { comp: node.comp }),
          runs: ofEachPoint(() => (isRun ? 600 : 0)),
          median_ms: time(1),
          ninety_ninth_percentile_ms: time(1.4),
          longest_ms: time(1.9),
          processor_ms_a_second: time(24),
          graphics_ms_a_second: ofEachPoint((number, slowed) => (graphicsMsARun === null ? null : graphicsMsARun * 60 * (node.node === "Scene Render" ? slowed : 1) * (1 + wobble(number, of) * 0.02))),
          ticks_skipped: ofEachPoint(() => 0),
          pictures: ofEachPoint((_, slowed) => (isRun ? Math.round(600 - (slowed - 1) * 26) : 0)),
          median_gap_ms: gap(0.05),
          ninety_ninth_percentile_gap_ms: gap(1.5),
          longest_gap_ms: gap(9),
          values: values.map(({ name, value }) => ({ name, last_value: ofEachPoint((_, slowed) => (name === "triangles" ? Math.round(value * slowed) : value)) })),
        };
      }),
      wires: wires.map(({ link, source, target, sentASecond, passedOver, dropped }, of) => ({
        link,
        source,
        target,
        sent: ofEachPoint(() => sentASecond * 10),
        read: ofEachPoint((number) => (sentASecond - passedOver) * 10 - (wobble(number, of) > 0.9 ? dropped : 0)),
        passed_over: ofEachPoint(() => passedOver * 10),
        dropped: ofEachPoint((number) => (wobble(number, of) > 0.9 ? dropped : 0)),
        median_age_ms: ofEachPoint((number, slowed) => 12 * slowed * (1 + wobble(number, of) * 0.05)),
        longest_age_ms: ofEachPoint((number, slowed) => 21 * slowed * (1 + wobble(number, of) * 0.2)),
      })),
    },
    edits: EDITS.map(applied).reverse(),
  };
}
