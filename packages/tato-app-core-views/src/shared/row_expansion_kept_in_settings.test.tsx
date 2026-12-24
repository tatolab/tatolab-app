import type { JsonValue, ViewSettings } from "@tatolab/tato-app-view-sdk";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, test } from "vitest";
import type { RowExpansionChoices } from "./row_expansion_settings";
import { useRowExpansionKeptInSettings } from "./row_expansion_kept_in_settings";

Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);

function drawTheRowExpansion(settings: ViewSettings | null, settingsRemembered: JsonValue[]) {
  const drawn: { choices: RowExpansionChoices; toggleTheRow: (rowId: string, expand: boolean) => void; openTheRows: (rowIds: readonly string[]) => void } = {
    choices: {},
    toggleTheRow: () => undefined,
    openTheRows: () => undefined,
  };
  function RowExpansionReader({ settingsNow }: { settingsNow: ViewSettings | null }) {
    const [choices, toggleTheRow, openTheRows] = useRowExpansionKeptInSettings(async (rememberedSettings) => {
      settingsRemembered.push(rememberedSettings);
      return { kind: "done" };
    }, settingsNow);
    drawn.choices = choices;
    drawn.toggleTheRow = toggleTheRow;
    drawn.openTheRows = openTheRows;
    return null;
  }
  const root = createRoot(document.createElement("div"));
  act(() => root.render(<RowExpansionReader settingsNow={settings} />));
  return { drawn, settingsArrive: (settingsNow: ViewSettings | null) => act(() => root.render(<RowExpansionReader settingsNow={settingsNow} />)) };
}

test("two toggles before Studio answers both stay, drawn at once and sent one on top of the other", () => {
  const settingsRemembered: JsonValue[] = [];
  const { drawn } = drawTheRowExpansion({ row_expansion: { imports: true } }, settingsRemembered);
  act(() => drawn.toggleTheRow("node_types", true));
  act(() => drawn.toggleTheRow("imports", false));
  expect(drawn.choices).toEqual({ imports: false, node_types: true });
  expect(settingsRemembered).toEqual([{ row_expansion: { imports: true, node_types: true } }, { row_expansion: { imports: false, node_types: true } }]);
});

test("the settings Studio reads back replace the rows drawn", () => {
  const { drawn, settingsArrive } = drawTheRowExpansion(null, []);
  act(() => drawn.toggleTheRow("node_types", true));
  settingsArrive({ row_expansion: { imports: true } });
  expect(drawn.choices).toEqual({ imports: true });
});

test("a toggle read back after the person toggled again does not undo the later toggle", () => {
  const { drawn, settingsArrive } = drawTheRowExpansion({ row_expansion: { main: true } }, []);
  act(() => drawn.toggleTheRow("main", false));
  act(() => drawn.toggleTheRow("main", true));
  settingsArrive({ row_expansion: { main: false } });
  expect(drawn.choices).toEqual({ main: true });
  settingsArrive({ row_expansion: { main: true } });
  settingsArrive({ row_expansion: { main: false } });
  expect(drawn.choices).toEqual({ main: false });
});

test("opens several rows as one toggle, on top of the toggles before it", () => {
  const settingsRemembered: JsonValue[] = [];
  const { drawn } = drawTheRowExpansion({ row_expansion: { imports: false } }, settingsRemembered);
  act(() => drawn.toggleTheRow("node_types", false));
  act(() => drawn.openTheRows(["imports", "node_types/effects"]));
  expect(drawn.choices).toEqual({ imports: true, node_types: false, "node_types/effects": true });
  expect(settingsRemembered.at(-1)).toEqual({ row_expansion: { imports: true, node_types: false, "node_types/effects": true } });
  expect(settingsRemembered).toHaveLength(2);
});
