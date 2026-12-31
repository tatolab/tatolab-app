// The last opening a view's area showed, kept in the area's settings, so that one is not shown again as the area is drawn again.

import type { JsonValue, ViewSettings } from "@tatolab/tato-app-view-sdk";

/** The area's setting that keeps it, by the opening's id. */
const OPENING_TAKEN = "opening_taken";

/** The id of the last opening the area showed; `null` before the first. */
export function openingTaken(settings: ViewSettings): string | null {
  const taken = settings?.[OPENING_TAKEN];
  return typeof taken === "string" ? taken : null;
}

/** `settings` with the opening `openingId` shown. */
export const settingsWithTheOpeningTaken = (settings: ViewSettings, openingId: string): { [settingName: string]: JsonValue } => ({ ...settings, [OPENING_TAKEN]: openingId });
