import type { ShownValue } from "@tatolab/tato-app-view-sdk/pin_services/input_values";
import type { JsonValue } from "@tatolab/tato-app-view-sdk/studio_readings";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HELD_AFTER_THE_COMMIT_MS, PrimPropertyValueSource } from "./prim_property_value_source";

/** A source whose commits, and the values it applies live, wait until answered, with every value it showed. */
function aSource(reported: JsonValue | null) {
  const commits: { value: JsonValue; answer: (applied: boolean) => void }[] = [];
  const appliedLive: { value: JsonValue; answer: (applied: boolean) => void }[] = [];
  const waitingIn = (sent: typeof commits) => (value: JsonValue) => new Promise<boolean>((resolve) => sent.push({ value, answer: resolve }));
  const source = new PrimPropertyValueSource(reported, { commit: waitingIn(commits), applyLive: waitingIn(appliedLive) });
  const shown: (JsonValue | null)[] = [];
  source.watchValue((each: ShownValue) => shown.push(each.value));
  return { source, commits, appliedLive, shown };
}

const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("the value source of a prim's property", () => {
  it("applies a pull live as it moves, the newest value in place of one still waiting, and commits once on release", async () => {
    const { source, commits, appliedLive, shown } = aSource(1);
    const gesture = source.beginGesture();
    gesture.move(2);
    gesture.move(3);
    gesture.move(4);
    appliedLive[0]?.answer(true);
    await settled();
    gesture.move(5);
    gesture.release(6);
    expect(commits).toEqual([]);
    appliedLive[1]?.answer(true);
    await settled();
    expect(appliedLive.map(({ value }) => value)).toEqual([2, 4]);
    expect(commits.map(({ value }) => value)).toEqual([6]);
    expect(shown).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("holds the released value over a late report of one its pull went through", async () => {
    const { source, commits, appliedLive } = aSource(1);
    const gesture = source.beginGesture();
    gesture.move(2);
    gesture.release(5);
    appliedLive[0]?.answer(true);
    await settled();
    commits[0]?.answer(true);
    await settled();
    source.takeTheReportedValue(2);
    expect(source.shownValue().value).toBe(5);
    source.takeTheReportedValue(5);
    expect(source.shownValue().value).toBe(5);
  });

  it("applies the value it began at again once a pull is canceled, and records nothing", async () => {
    const { source, commits, appliedLive } = aSource(1);
    const gesture = source.beginGesture();
    gesture.move(7);
    gesture.cancel();
    appliedLive[0]?.answer(true);
    await settled();
    expect(appliedLive.map(({ value }) => value)).toEqual([7, 1]);
    expect(commits).toEqual([]);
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

  it("shows the reported value again once its commit is refused, and the value it began at once canceled", async () => {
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

  describe("once its commit is applied and the node reports nothing new", () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it("shows the reported value again a moment later, as where an undo lands before the node reports the edit", async () => {
      vi.useFakeTimers();
      const { source, commits } = aSource(1);
      source.beginGesture().release(5);
      commits[0]?.answer(true);
      await vi.advanceTimersByTimeAsync(0);
      source.takeTheReportedValue(1);
      expect(source.shownValue().value).toBe(5);
      await vi.advanceTimersByTimeAsync(HELD_AFTER_THE_COMMIT_MS);
      expect(source.shownValue().value).toBe(1);
    });

    it("keeps a later release held past the moment the earlier one's ends", async () => {
      vi.useFakeTimers();
      const { source, commits } = aSource(1);
      source.beginGesture().release(5);
      commits[0]?.answer(true);
      await vi.advanceTimersByTimeAsync(HELD_AFTER_THE_COMMIT_MS - 1);
      source.beginGesture().release(8);
      await vi.advanceTimersByTimeAsync(1);
      expect(source.shownValue().value).toBe(8);
    });
  });
});
