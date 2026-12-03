import { describe, expect, it } from "vitest";
import { propertiesListedWords, propertiesMatchingTheSearch, type PropertyNamed } from "./properties_matching_the_search";

/** Properties named `names`, none labelled. */
function named(...names: string[]): PropertyNamed[] {
  return names.map((name) => ({ name, label: null }));
}

describe("searching a node's properties", () => {
  it("keeps the inputs, config inputs among them, and outputs whose name matches, ignoring case, and counts them", () => {
    const matching = propertiesMatchingTheSearch(named("saturation", "hue_shift", "edge_softness", "video_from_upstream", "amount"), named("video_to_downstream"), "SAT");
    expect([...matching.inputs_listed]).toEqual(["saturation"]);
    expect(matching.outputs_listed.size).toBe(0);
    expect(propertiesListedWords(matching)).toBe("1 of 6 properties");
  });

  it("matches an input by its name in words as well as its name", () => {
    expect([...propertiesMatchingTheSearch(named("hue_shift"), named(), "hue shift").inputs_listed]).toEqual(["hue_shift"]);
  });

  it("matches inputs and outputs by name", () => {
    const matching = propertiesMatchingTheSearch(named("saturation", "video_from_upstream"), named("video_to_downstream"), "video");
    expect([matching.inputs_listed.has("video_from_upstream"), matching.outputs_listed.has("video_to_downstream"), matching.listed_count]).toEqual([true, true, 2]);
  });

  it("matches a property by the label its author gives it", () => {
    const matching = propertiesMatchingTheSearch([{ name: "output_pool_rotation_depth", label: "Frame pool size" }, ...named("amount")], named(), "pool size");
    expect([...matching.inputs_listed]).toEqual(["output_pool_rotation_depth"]);
  });

  it("keeps every property for a blank search", () => {
    const matching = propertiesMatchingTheSearch(named("saturation", "amount"), named(), " ");
    expect([matching.is_searching, matching.listed_count]).toEqual([false, 2]);
  });
});
