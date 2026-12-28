import { expect, test } from "vitest";
import { aCompDrawingTheDots, theDots } from "../scene/instances_of_a_node_test_support";
import { instancesCountRuleWords, instancesCountWords, instancesReportedBy } from "./instances_node";

/** The count and its rule, in words, of an Instances node with `wired` inputs, the others holding `values`, that reports `reported`. */
function wordsWith(wired: readonly string[], values: Record<string, number> = {}, reported: { count: number; last_spawned_at_seconds?: number } = { count: 37 }) {
  const dots = theDots({ values, reported });
  const graph = aCompDrawingTheDots(dots, { wired });
  const read = instancesReportedBy(dots);
  if (read === null) throw new Error("the node reports no copies");
  return { count: instancesCountWords(graph, dots, read), rule: instancesCountRuleWords(graph, dots, read) };
}

test("counts an Instances node's copies as it reports them, and no node's that reports none", () => {
  expect([1, 478, 12500].map((count) => wordsWith([], {}, { count }).count)).toEqual(["1 instance", "478 instances", "12,500 instances"]);
  expect(instancesReportedBy(theDots({ reported: null }))).toBeNull();
  expect(instancesReportedBy(theDots({ reported: { count: "many" } }))).toBeNull();
});

test("says what decides the count: a count set or wired, then the places wired in, until Spawn's first hit", () => {
  expect(wordsWith(["positions"]).rule).toBe("Follows Positions: one instance per place");
  expect(wordsWith([]).rule).toBe("One instance, until places are wired into Positions");
  expect(wordsWith(["positions"], { count: 1200 }).rule).toBe("Set to 1,200 by Count");
  expect(wordsWith(["positions", "count"]).rule).toBe("Follows the number wired into Count");
  expect(wordsWith(["positions", "spawn"])).toEqual({ count: "37 instances", rule: "Follows Positions: one instance per place. From Spawn's first hit, only the instances it adds" });
});

test("counts the copies Spawn added as alive, and says what adds and removes them", () => {
  const fired = { count: 37, last_spawned_at_seconds: 12.5 };
  expect(wordsWith(["spawn"], { lifetime: 4 }, fired)).toEqual({ count: "37 alive", rule: "Up by one on each hit, down as instances reach 4 s" });
  expect(wordsWith(["spawn"], { lifetime: 4 }, { count: 0 }), "a Lifetime alone draws only what Spawn adds").toEqual({ count: "0 alive", rule: "Up by one on each hit, down as instances reach 4 s" });
  expect(wordsWith(["spawn", "positions"], { count: 1200 }, fired).rule).toBe("Up by one for each place on each hit, at most 1,200 alive");
  expect(wordsWith(["spawn", "lifetime", "count"], {}, fired).rule).toBe("Up by one on each hit, down as instances reach the Lifetime wired in, at most the number wired into Count alive");
});
