// What an Instances node, which adds many copies of one shape to a scene, reports of them: a row among its contents
// holding how many it draws now. Studio reads the count from it and lists no row for it, since the copies are one node.

import type { CompGraph, CompGraphNode } from "@tatolab/tato-app-view-sdk/studio_readings";
import { linkedEndsOfThePort } from "../properties/properties_graph_edits";

export const INSTANCES_ROW_KIND = "Instances";
/** The inputs of an Instances node that say how many copies it draws. */
export const INSTANCES_INPUTS = { positions: "positions", count: "count", spawn: "spawn", lifetime: "lifetime" } as const;

/** The inputs of an Instances node a wire carries something of every copy into, in the order they are listed side by side. */
export const INSTANCES_PER_COPY_INPUTS = ["labels", INSTANCES_INPUTS.positions, "sizes", "colors"] as const;

/** What an Instances node reports of its copies. */
export interface InstancesReported {
  /** How many copies it draws now. */
  readonly count: number;
  /** The project time, in seconds, its Spawn last fired at; `null` until it has. */
  readonly last_spawned_at_seconds: number | null;
}

const COUNT_FORMAT = new Intl.NumberFormat("en-US");

/** `count` as a person reads it, its thousands apart. */
export function countWords(count: number): string {
  return COUNT_FORMAT.format(count);
}

/** What `node` reports of its copies; `null` for a node that is no Instances node, or one that has reported none yet. */
export function instancesReportedBy(node: Pick<CompGraphNode, "components">): InstancesReported | null {
  const properties = node.components.contents?.find((row) => row.kind === INSTANCES_ROW_KIND)?.properties;
  const count = properties?.["count"];
  const lastSpawnedAt = properties?.["last_spawned_at_seconds"];
  return typeof count === "number" && Number.isFinite(count) ? { count, last_spawned_at_seconds: typeof lastSpawnedAt === "number" ? lastSpawnedAt : null } : null;
}

type GraphRead = Pick<CompGraph, "nodes" | "links">;

function isWired(graph: GraphRead, node: CompGraphNode, input: string): boolean {
  return linkedEndsOfThePort(graph, node, "input", input).length > 0;
}

/** The number `node`'s input `input` holds while no wire feeds it; `null` for none. */
function numberHeldBy(graph: GraphRead, node: CompGraphNode, input: string): number | null {
  const value = node.ports.inputs.find((port) => port.name === input)?.value;
  return typeof value === "number" && !isWired(graph, node, input) ? value : null;
}

/** Whether `node` draws only the copies its Spawn added, as it does from Spawn's first hit on, or while it has a Lifetime. */
function drawsOnlySpawnedCopies(graph: GraphRead, node: CompGraphNode, reported: InstancesReported): boolean {
  return reported.last_spawned_at_seconds !== null || isWired(graph, node, INSTANCES_INPUTS.lifetime) || numberHeldBy(graph, node, INSTANCES_INPUTS.lifetime) !== null;
}

/** How many copies the Instances node `node` of `graph` draws, in words: "478 instances", or "37 alive" while they come from its Spawn. */
export function instancesCountWords(graph: GraphRead, node: CompGraphNode, reported: InstancesReported): string {
  if (drawsOnlySpawnedCopies(graph, node, reported)) return `${countWords(reported.count)} alive`;
  return `${countWords(reported.count)} ${reported.count === 1 ? "instance" : "instances"}`;
}

/** What adds and removes the copies Spawn makes, in words: "Up by one on each hit, down as instances reach 4 s". */
function spawnedCountRuleWords(graph: GraphRead, node: CompGraphNode): string {
  const up = isWired(graph, node, INSTANCES_INPUTS.positions) ? "Up by one for each place on each hit" : "Up by one on each hit";
  const lifetime = numberHeldBy(graph, node, INSTANCES_INPUTS.lifetime);
  const down = lifetime !== null ? `, down as instances reach ${Number(lifetime.toFixed(2))} s` : isWired(graph, node, INSTANCES_INPUTS.lifetime) ? ", down as instances reach the Lifetime wired in" : "";
  const most = numberHeldBy(graph, node, INSTANCES_INPUTS.count);
  const atMost = most !== null ? `, at most ${countWords(most)} alive` : isWired(graph, node, INSTANCES_INPUTS.count) ? ", at most the number wired into Count alive" : "";
  return `${up}${down}${atMost}`;
}

/** What decides how many copies the Instances node `node` of `graph` draws, in words. */
export function instancesCountRuleWords(graph: GraphRead, node: CompGraphNode, reported: InstancesReported): string {
  if (drawsOnlySpawnedCopies(graph, node, reported)) return spawnedCountRuleWords(graph, node);
  const count = numberHeldBy(graph, node, INSTANCES_INPUTS.count);
  const rule = isWired(graph, node, INSTANCES_INPUTS.count)
    ? "Follows the number wired into Count"
    : count !== null
      ? `Set to ${countWords(count)} by Count`
      : isWired(graph, node, INSTANCES_INPUTS.positions)
        ? "Follows Positions: one instance per place"
        : "One instance, until places are wired into Positions";
  return isWired(graph, node, INSTANCES_INPUTS.spawn) ? `${rule}. From Spawn's first hit, only the instances it adds` : rule;
}
