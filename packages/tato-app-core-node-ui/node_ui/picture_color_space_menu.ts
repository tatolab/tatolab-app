// The control of a String input annotated `picture_color_space`: the color space a camera's or a
// decoder's footage was shot in, such as `S-Log3 S-Gamut3.Cine`, which each picture it hands on names.
// A menu of the color spaces of the project's OpenColorIO setup, as the runtime's `list_color_spaces`
// lists them, grouped by family, None first, which names none. A name the node does not take is
// refused on the node in the runtime's words.

import type { ListColorSpacesToolResult } from "@tatolab/tato-app-view-sdk/studio_readings";
import { ListingMenu } from "./listing_menu.ts";
import { colorSpacesOffered, ocioMenuKind } from "./ocio_choices.ts";

const PICTURE_COLOR_SPACES = ocioMenuKind(colorSpacesOffered, "always");

/** The menu of the project's color spaces, None first, for a String input naming the color space footage was shot in. */
export default class PictureColorSpaceMenu extends ListingMenu<ListColorSpacesToolResult> {
  protected readonly kind = PICTURE_COLOR_SPACES;
}
