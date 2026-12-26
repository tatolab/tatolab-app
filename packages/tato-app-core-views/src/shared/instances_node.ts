// What an Instances node, which adds many copies of one shape to a scene, reports of them: a row among its contents
// holding how many it draws now. Studio reads the count from it and lists no row for it, since the copies are one node.

import type { CompGraph, CompGraphNode } from "@tatolab/tato-app-view-sdk/studio_readings";
import { linkedEndsOfThePort } from "../properties/properties_graph_edits";

export const INSTANCES_ROW_KIND = "Instances";
/** The inputs of an Instances node that say how many copies it draws. */
export const INSTANCES_INPUTS = { positions: "positions", count: "count", spawn: "spawn", lifetime: "lifetime" } as const;

/** What an Instances node reports of its copies. */
export interface InstancesReported {
  /** How many copies it draws now. */
  readonly count: number;
}

const COUNT_FORMAT = new Intl.NumberFormat("en-US");

/** `count` as a person reads it, its thousands apart. */
export function countWords(count: number): string {
  return COUNT_FORMAT.format(count);
}

/** What `node` reports of its copies; `null` for a node that is no Instances node, or one that has reported none yet. */
export function instancesReportedBy(node: Pick<CompGraphNode, "components">): InstancesReported | null {
  const count = node.components.contents?.find((row) => row.kind === INSTANCES_ROW_KIND)?.properties?.["count"];
  return typeof count === "number" && Number.isFinite(count) ? { count } : null;
}

/** How many copies an Instances node draws, in words: "478 instances". */
export function instancesCountWords({ count }: InstancesReported): string {
  return `${countWords(count)} ${count === 1 ? "instance" : "instances"}`;
}

/** What decides how many copies the Instances node `node` of `graph` draws, in words. */
export function instancesCountRuleWords(graph: Pick<CompGraph, "nodes" | "links">, node: CompGraphNode): string {
  const isWired = (input: string) => linkedEndsOfThePort(graph, node, "input", input).length > 0;
  const valueOf = (input: string) => node.ports.inputs.find((port) => port.name === input)?.value ?? null;
  const count = valueOf(INSTANCES_INPUTS.count);
  const arePlacesWired = isWired(INSTANCES_INPUTS.positions);
  if (isWired(INSTANCES_INPUTS.spawn) || isWired(INSTANCES_INPUTS.lifetime) || valueOf(INSTANCES_INPUTS.lifetime) !== null) return "Follows Spawn: each hit adds instances, which stay until their Lifetime ends";
  if (isWired(INSTANCES_INPUTS.count)) return "Follows the number wired into Count";
  if (typeof count === "number") return `Set to ${countWords(count)} by Count`;
  return arePlacesWired ? "Follows Positions: one instance per place" : "One instance, until places are wired into Positions";
}
