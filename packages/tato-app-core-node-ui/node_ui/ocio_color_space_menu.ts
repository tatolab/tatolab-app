// The control of a String input annotated `ocio_colour_space`: a menu of the color spaces of the
// project's OpenColorIO setup, as the runtime's `list_colour_spaces` lists them, grouped by family.

import type { ListColourSpacesToolResult } from "@tatolab/tato-app-view-sdk/studio_readings";
import { ListingMenu } from "./listing_menu.ts";
import { colorSpacesOffered, ocioMenuKind } from "./ocio_choices.ts";

const COLOR_SPACES = ocioMenuKind(colorSpacesOffered);

/** The menu of the project's color spaces, for a String input naming one. */
export default class OcioColorSpaceMenu extends ListingMenu<ListColourSpacesToolResult> {
  protected readonly kind = COLOR_SPACES;
}
