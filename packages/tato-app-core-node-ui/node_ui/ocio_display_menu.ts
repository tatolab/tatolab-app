// The control of a String input annotated `ocio_display`: a menu of the displays of the project's
// OpenColorIO setup, as the runtime's `list_colour_spaces` lists them.

import type { ListColourSpacesToolResult } from "@tatolab/tato-app-view-sdk/studio_readings";
import { ListingMenu } from "./listing_menu.ts";
import { displaysOffered, ocioMenuKind } from "./ocio_choices.ts";

const DISPLAYS = ocioMenuKind(displaysOffered);

/** The menu of the project's displays, for a String input naming one. */
export default class OcioDisplayMenu extends ListingMenu<ListColourSpacesToolResult> {
  protected readonly kind = DISPLAYS;
}
