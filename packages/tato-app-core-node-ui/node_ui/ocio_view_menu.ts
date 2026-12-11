// The control of a String input annotated `ocio_view`: a menu of the views of the project's
// OpenColorIO setup, as the runtime's `list_colour_spaces` lists them, under the display each is onto.

import type { ListColourSpacesToolResult } from "@tatolab/tato-app-view-sdk/studio_readings";
import { ListingMenu } from "./listing_menu.ts";
import { ocioMenuKind, viewsOffered } from "./ocio_choices.ts";

const VIEWS = ocioMenuKind(viewsOffered);

/** The menu of the project's views, for a String input naming one. */
export default class OcioViewMenu extends ListingMenu<ListColourSpacesToolResult> {
  protected readonly kind = VIEWS;
}
