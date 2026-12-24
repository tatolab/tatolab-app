import type { TatoAppViewConnection, ViewSettings } from "@tatolab/tato-app-view-sdk";
import { useCallback, useEffect, useRef, useState } from "react";
import { rowExpansionChoicesOf, type RowExpansionChoices } from "./row_expansion_settings";

/**
 * A tree view's opened and closed rows, kept in its area's `row_expansion` setting: a toggle draws at once and is sent
 * on top of every toggle before it, so two toggles before Studio answers both stay. Each settings reading replaces them,
 * except one that only tells back a toggle the person has toggled past since.
 * Opening several rows at once, as to show a row under them, is one toggle of them all.
 */
export function useRowExpansionKeptInSettings(
  rememberSettings: TatoAppViewConnection["rememberSettings"],
  settings: ViewSettings | null,
): [RowExpansionChoices, (rowId: string, expand: boolean) => void, (rowIds: readonly string[]) => void] {
  const [expansionChoices, setExpansionChoices] = useState(() => rowExpansionChoicesOf(settings));
  const latestExpansionChoices = useRef(expansionChoices);
  const choicesSentAndNotReadBack = useRef<string[]>([]);
  useEffect(() => {
    const choicesInTheSettings = rowExpansionChoicesOf(settings);
    const choicesSent = choicesSentAndNotReadBack.current;
    const placeAmongTheChoicesSent = choicesSent.indexOf(JSON.stringify(choicesInTheSettings));
    choicesSentAndNotReadBack.current = placeAmongTheChoicesSent === -1 ? [] : choicesSent.slice(placeAmongTheChoicesSent + 1);
    if (choicesSentAndNotReadBack.current.length > 0) return;
    latestExpansionChoices.current = choicesInTheSettings;
    setExpansionChoices(choicesInTheSettings);
  }, [settings]);
  const setTheRows = useCallback(
    (choices: RowExpansionChoices) => {
      const toggledChoices = { ...latestExpansionChoices.current, ...choices };
      latestExpansionChoices.current = toggledChoices;
      setExpansionChoices(toggledChoices);
      choicesSentAndNotReadBack.current.push(JSON.stringify(toggledChoices));
      void rememberSettings({ row_expansion: toggledChoices });
    },
    [rememberSettings],
  );
  const toggleTheRow = useCallback((rowId: string, expand: boolean) => setTheRows({ [rowId]: expand }), [setTheRows]);
  const openTheRows = useCallback((rowIds: readonly string[]) => setTheRows(Object.fromEntries(rowIds.map((rowId) => [rowId, true]))), [setTheRows]);
  return [expansionChoices, toggleTheRow, openTheRows];
}
