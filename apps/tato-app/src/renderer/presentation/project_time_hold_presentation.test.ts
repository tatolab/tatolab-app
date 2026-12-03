import { describe, expect, it } from "vitest";
import { globalClockRefusalTitle, NO_STREAM_LOADED_TO_HOLD_THE_TIME_OF_REASON, presentGlobalClock, pressingTheControlHoldsTheTime, projectTimeHoldOf } from "./project_time_hold_presentation";

describe("the open project's global clock as the window says it", () => {
  it("offers to pause the clock while it runs, says it is paused while it is, and offers to resume it, with the shortcut on each platform", () => {
    expect(presentGlobalClock({ kind: "can_hold", held: "not_held" }, "linux")).toEqual({ status_bar: "Global clock", state: "Running", shows_still: false, action: "Pause clock", shortcut_hint: "Ctrl Shift F" });
    expect(presentGlobalClock({ kind: "can_hold", held: "held" }, "macos")).toEqual({ status_bar: "Global clock · paused", state: "Paused", shows_still: true, action: "Resume clock", shortcut_hint: "⇧⌘F" });
  });

  it("says when the clock is paused on only some streams, and offers to pause it on every one", () => {
    expect(presentGlobalClock({ kind: "can_hold", held: "partly_held" }, "macos")).toMatchObject({ status_bar: "Global clock · paused on some streams", state: "Paused on some streams", shows_still: false, action: "Pause clock" });
    expect([pressingTheControlHoldsTheTime("not_held"), pressingTheControlHoldsTheTime("partly_held"), pressingTheControlHoldsTheTime("held")]).toEqual([true, true, false]);
  });

  it("offers nothing to press while no stream of the project is loaded, and says so", () => {
    expect(projectTimeHoldOf("held")).toEqual({ kind: "can_hold", held: "held" });
    expect(projectTimeHoldOf(null)).toEqual({ kind: "cannot_hold", because: NO_STREAM_LOADED_TO_HOLD_THE_TIME_OF_REASON });
    expect(presentGlobalClock(projectTimeHoldOf(null), "linux")).toMatchObject({ status_bar: "Global clock", state: "No stream is running yet", action: "Pause clock" });
  });

  it("says which was refused, pausing the clock or resuming it", () => {
    expect([globalClockRefusalTitle(true), globalClockRefusalTitle(false)]).toEqual(["The clock wasn't paused", "The clock wasn't resumed"]);
  });

  it("never says the clock stops anything", () => {
    for (const held of ["not_held", "partly_held", "held"] as const) expect(Object.values(presentGlobalClock({ kind: "can_hold", held }, "macos")).join(" ")).not.toMatch(/Stop|Play/);
  });
});
