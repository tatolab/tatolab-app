// What a String input naming one of the names of a project's OpenColorIO setup offers in its menu,
// from the setup as the runtime's `list_color_spaces` lists it: each name of the kind the input takes,
// and a held name the setup does not list, kept and marked as not in it, an alias among them, since a
// node takes a setup's names, not its aliases. Most menus have no entry that sets the empty name: only
// some inputs take it, such as Color transform's `source`, which then reads the color space the
// picture names, so an input holding it shows None and goes back to it through its row's reset. A
// camera's or decoder's input color space is empty unless footage is log or another named space, so
// its menu offers None first, always. Color spaces are grouped by the category OCIO sorts them under,
// its family, and views by the display they are onto.

import type { ListColorSpacesToolResult } from "@tatolab/tato-app-view-sdk/studio_readings";
import { listingForTheMenuOf, type ListingForTheMenu, type ListingMenuChoice, type ListingMenuKind } from "./listing_menu.ts";

/** What an OCIO menu shows for an input holding the empty name. */
export const NO_OCIO_NAME_WORDS = "None";

/** The lead of the line said under an OCIO menu when the project's setup was not listed. */
const OCIO_REFUSAL_LEAD = "The project's OCIO config wasn't listed:";

/** One name the setup offers for an input: the name, and the group it is listed under. */
interface OcioNameOffered {
  readonly name: string;
  readonly group?: string;
}

/** When an OCIO menu offers None, the entry that sets the empty name: only while the input holds it, or always. */
export type OcioMenuOffersNone = "while_held" | "always";

/** The menu's entries for an input holding `held`, from the names `offered` of a listed setup, None among them as `offersNone` says. */
function ocioChoicesOf(listing: ListingForTheMenu<ListColorSpacesToolResult>, held: string, offered: (listing: ListColorSpacesToolResult) => OcioNameOffered[], offersNone: OcioMenuOffersNone): ListingMenuChoice[] {
  const names = listing.kind === "listed" ? offered(listing.listing) : [];
  const named: ListingMenuChoice[] = names.map(({ name, group }) => ({ words: name, value: name, ...(group === undefined ? {} : { group }) }));
  const choices = held === "" || offersNone === "always" ? [{ words: NO_OCIO_NAME_WORDS, value: "" }, ...named] : named;
  if (held !== "" && !names.some(({ name }) => name === held)) choices.push({ words: listing.kind === "listed" ? `${held} (not in the config)` : held, value: held });
  return choices;
}

/** The color spaces of `listing`, each under its category, those of none ungrouped. */
export function colorSpacesOffered(listing: ListColorSpacesToolResult): OcioNameOffered[] {
  return listing.color_spaces.map(({ name, category }) => ({ name, ...(category === "" ? {} : { group: category }) }));
}

/** The displays of `listing`. */
export function displaysOffered(listing: ListColorSpacesToolResult): OcioNameOffered[] {
  return listing.displays.map(({ name }) => ({ name }));
}

/** The views of `listing`, each under the display it is onto, so a view onto several displays is offered under each. */
export function viewsOffered(listing: ListColorSpacesToolResult): OcioNameOffered[] {
  return listing.displays.flatMap(({ name: display, views }) => views.map((view) => ({ name: view, group: display })));
}

/** The looks of `listing`. */
export function looksOffered(listing: ListColorSpacesToolResult): OcioNameOffered[] {
  return listing.looks.map(({ name }) => ({ name }));
}

/** The menu kind offering the names `offered` picks from the project's OCIO setup, and None as `offersNone` says. */
export function ocioMenuKind(offered: (listing: ListColorSpacesToolResult) => OcioNameOffered[], offersNone: OcioMenuOffersNone = "while_held"): ListingMenuKind<ListColorSpacesToolResult> {
  return {
    refusalLead: OCIO_REFUSAL_LEAD,
    watchTheListing: (studio, listener) => studio.watchColorSpaces((reading) => listener(listingForTheMenuOf(reading))),
    choicesOf: (listing, held) => ocioChoicesOf(listing, held, offered, offersNone),
  };
}
