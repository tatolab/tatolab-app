// The control of a String input annotated `ocio_colour_space`: a menu of the colour spaces of the
// project's OpenColorIO setup, as the runtime's `list_colour_spaces` lists them, grouped by family.

import type { ListColourSpacesToolResult } from "@tatolab/tato-app-view-sdk/studio_readings";
import { ListingMenu } from "./listing_menu.ts";
import { colourSpacesOffered, ocioMenuKind } from "./ocio_choices.ts";

const COLOUR_SPACES = ocioMenuKind(colourSpacesOffered);

/** The menu of the project's colour spaces, for a String input naming one. */
export default class OcioColourSpaceMenu extends ListingMenu<ListColourSpacesToolResult> {
  protected readonly kind = COLOUR_SPACES;
}
