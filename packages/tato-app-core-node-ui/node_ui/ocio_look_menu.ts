// The control of a String input annotated `ocio_look`: a menu of the looks of the project's
// OpenColorIO setup, as the runtime's `list_color_spaces` lists them.

import type { ListColorSpacesToolResult } from "@tatolab/tato-app-view-sdk/studio_readings";
import { ListingMenu } from "./listing_menu.ts";
import { looksOffered, ocioMenuKind } from "./ocio_choices.ts";

const LOOKS = ocioMenuKind(looksOffered);

/** The menu of the project's looks, for a String input naming one. */
export default class OcioLookMenu extends ListingMenu<ListColorSpacesToolResult> {
  protected readonly kind = LOOKS;
}
