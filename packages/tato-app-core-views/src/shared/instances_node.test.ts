import { expect, test } from "vitest";
import { aCompDrawingTheDots, theDots } from "../scene/instances_of_a_node_test_support";
import { instancesCountRuleWords, instancesCountWords, instancesReportedBy } from "./instances_node";

test("counts an Instances node's copies as it reports them, and no node's that reports none", () => {
  const countOf = (count: number) => instancesReportedBy(theDots({ reported: { count } }));
  expect([1, 478, 12500].map((count) => instancesCountWords(countOf(count) ?? { count: -1 }))).toEqual(["1 instance", "478 instances", "12,500 instances"]);
  expect(instancesReportedBy(theDots({ reported: null }))).toBeNull();
  expect(instancesReportedBy(theDots({ reported: { count: "many" } }))).toBeNull();
});

test("says what decides the count: Spawn first, then a count set or wired, then the places wired in", () => {
  const ruleWith = (wired: readonly string[], values: Record<string, number> = {}) => {
    const dots = theDots({ values });
    return instancesCountRuleWords(aCompDrawingTheDots(dots, { wired }), dots);
  };
  expect(ruleWith(["positions"])).toBe("Follows Positions: one instance per place");
  expect(ruleWith([])).toBe("One instance, until places are wired into Positions");
  expect(ruleWith(["positions"], { count: 1200 })).toBe("Set to 1,200 by Count");
  expect(ruleWith(["positions", "count"])).toBe("Follows the number wired into Count");
  const spawning = "Follows Spawn: each hit adds instances, which stay until their Lifetime ends";
  expect(ruleWith(["positions", "spawn"], { count: 40 })).toBe(spawning);
  expect(ruleWith(["positions"], { lifetime: 4 })).toBe(spawning);
});
