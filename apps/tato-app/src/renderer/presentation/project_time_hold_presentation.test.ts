import { describe, expect, it } from "vitest";
import { NO_STREAM_LOADED_TO_HOLD_THE_TIME_OF_REASON, presentProjectTimeHold, pressingTheControlHoldsTheTime, projectTimeHoldOf } from "./project_time_hold_presentation";

describe("the open project's time as the window says it", () => {
  it("offers to hold time while it carries on, says it is held while it is, and names what pressing does and its shortcut on each platform", () => {
    expect(presentProjectTimeHold("not_held", "linux")).toEqual({ control: "Hold time", is_pressed: false, command: "Hold time", shortcut_hint: "Ctrl Shift H", tooltip: "Hold time · Ctrl Shift H" });
    expect(presentProjectTimeHold("held", "macos")).toEqual({ control: "Time held", is_pressed: true, command: "Release time", shortcut_hint: "⇧⌘H", tooltip: "Release time · ⇧⌘H" });
  });

  it("says when only some streams' time is held, and offers to hold it on every one", () => {
    expect(presentProjectTimeHold("partly_held", "macos")).toEqual({ control: "Time held on some streams", is_pressed: false, command: "Hold time", shortcut_hint: "⇧⌘H", tooltip: "Hold time · ⇧⌘H" });
    expect([pressingTheControlHoldsTheTime("not_held"), pressingTheControlHoldsTheTime("partly_held"), pressingTheControlHoldsTheTime("held")]).toEqual([true, true, false]);
  });

  it("can hold the time once a stream of the project is loaded, and says why not before", () => {
    expect(projectTimeHoldOf("held")).toEqual({ kind: "can_hold", held: "held" });
    expect(projectTimeHoldOf(null)).toEqual({ kind: "cannot_hold", because: NO_STREAM_LOADED_TO_HOLD_THE_TIME_OF_REASON });
  });

  it("never words held time as playback", () => {
    for (const held of ["not_held", "partly_held", "held"] as const) expect(Object.values(presentProjectTimeHold(held, "macos")).join(" ")).not.toMatch(/Play|Pause|Stop|Resume/);
  });
});
