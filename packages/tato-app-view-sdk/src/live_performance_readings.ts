// What an open project does in each second as it plays, as the runtime's `live_performance_measured`
// sends it: the types a view reads it by, the control contract's own under plain names.

import type { LivePerformanceMeasuredOnTheWire } from "@tatolab/runtime-client/contract";

export type {
  EndOfAMeasuredWireOnTheWire as EndOfAMeasuredWire,
  HowAMeasuredNodeRunsOnTheWire as HowAMeasuredNodeRuns,
  LivePerformanceMeasuredOnTheWire as LivePerformanceMeasured,
  LivePerformanceOfOneSecondOnTheWire as LivePerformanceOfOneSecond,
  MeasuredNodeOnTheWire as MeasuredNode,
  MeasuredNodesOnTheWire as MeasuredNodes,
  MeasuredStepsAndValuesOnTheWire as MeasuredStepsAndValues,
  MeasuredWireOnTheWire as MeasuredWire,
  MeasuredWiresOnTheWire as MeasuredWires,
  NameANodeGaveOnTheWire as NameANodeGave,
} from "@tatolab/runtime-client/contract";

/** What an open project did in the seconds not given before, as the runtime's `live_performance_measured` sends them: the last minute first, then each second as it ends; or why it is not measured, in Studio's or the runtime's words. */
export type LivePerformanceReading = { kind: "measured"; measured: LivePerformanceMeasuredOnTheWire } | { kind: "not_measured"; because: string };
