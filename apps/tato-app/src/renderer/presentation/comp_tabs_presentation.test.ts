import { expect, test } from "vitest";
import { compTabsDrawnInTheTitleRow } from "./comp_tabs_presentation";

const OPEN_TABS = {
  tabs: [
    { stream: "main", project_name: "pattern", display_name: "Main" },
    { stream: "recorder", project_name: "pattern", display_name: "Recorder" },
  ],
  active_comp: "main",
};

test("a tab shows its comp's name alone, whatever the runtime lists it doing", () => {
  expect(compTabsDrawnInTheTitleRow(OPEN_TABS)).toEqual([
    { tab_id: "main", name: "Main" },
    { tab_id: "recorder", name: "Recorder" },
  ]);
});
