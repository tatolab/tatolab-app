import { describe, expect, it } from "vitest";
import { NO_STREAM_LOADED_TO_HOLD_THE_TIME_OF_REASON, presentProjectTimeHold, projectTimeHoldOf } from "./project_time_hold_presentation";

describe("the open project's time as the window says it", () => {
  it("offers to hold time while it carries on and says it is held while it is, naming what pressing does and its shortcut on each platform", () => {
    expect(presentProjectTimeHold(false, "linux")).toEqual({ control: "Hold time", command: "Hold time", shortcut_hint: "Ctrl Shift H", tooltip: "Hold time · Ctrl Shift H" });
    expect(presentProjectTimeHold(true, "macos")).toEqual({ control: "Time held", command: "Release time", shortcut_hint: "⇧⌘H", tooltip: "Release time · ⇧⌘H" });
  });

  it("can hold the time once a stream of the project is loaded, and says why not before", () => {
    expect(projectTimeHoldOf(true)).toEqual({ kind: "can_hold", held: true });
    expect(projectTimeHoldOf(false)).toEqual({ kind: "can_hold", held: false });
    expect(projectTimeHoldOf(null)).toEqual({ kind: "cannot_hold", because: NO_STREAM_LOADED_TO_HOLD_THE_TIME_OF_REASON });
  });

  it("never words held time as playback", () => {
    for (const held of [false, true]) expect(Object.values(presentProjectTimeHold(held, "macos")).join(" ")).not.toMatch(/Play|Pause|Stop|Resume/);
  });
});
