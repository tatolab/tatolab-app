import type { ShownValue } from "@tatolab/tato-app-view-sdk/pin_services/input_values";
import type { JsonValue } from "@tatolab/tato-app-view-sdk/studio_readings";
import { describe, expect, it } from "vitest";
import { PrimPropertyValueSource } from "./prim_property_value_source";

/** A source whose commits wait until answered, with every value it showed. */
function aSource(reported: JsonValue | null) {
  const commits: { value: JsonValue; answer: (applied: boolean) => void }[] = [];
  const source = new PrimPropertyValueSource(reported, (value) => new Promise((resolve) => commits.push({ value, answer: resolve })));
  const shown: (JsonValue | null)[] = [];
  source.watchValue((each: ShownValue) => shown.push(each.value));
  return { source, commits, shown };
}

const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("the value source of a prim's property", () => {
  it("shows a pull as it moves and commits once on release", () => {
    const { source, commits, shown } = aSource(1);
    const gesture = source.beginGesture();
    gesture.move(2);
    gesture.move(3);
    gesture.release(3);
    expect(commits.map(({ value }) => value)).toEqual([3]);
    expect(shown).toEqual([1, 2, 3, 3]);
  });

  it("holds the released value over a report from before the edit, until the node reports it", async () => {
    const { source, commits, shown } = aSource(1);
    source.beginGesture().release(5);
    source.takeTheReportedValue(1);
    expect(source.shownValue().value).toBe(5);
    commits[0]?.answer(true);
    await settled();
    source.takeTheReportedValue(1);
    expect(source.shownValue().value).toBe(5);
    source.takeTheReportedValue(4.9999);
    expect(source.shownValue().value).toBe(4.9999);
    expect(shown.at(-1)).toBe(4.9999);
  });

  it("shows the reported value again once its commit is refused, and the value it began at once cancelled", async () => {
    const { source, commits } = aSource(1);
    source.beginGesture().release(5);
    commits[0]?.answer(false);
    await settled();
    expect(source.shownValue().value).toBe(1);
    const gesture = source.beginGesture();
    gesture.move(7);
    gesture.cancel();
    expect(source.shownValue().value).toBe(1);
    expect(commits).toHaveLength(1);
  });
});
