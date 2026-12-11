// What a String input naming one of the names of a project's OpenColorIO setup offers in its menu,
// from the setup as the runtime's `list_colour_spaces` lists it: each name of the kind the input takes,
// and a held name the setup does not list, kept and marked as not in it, an alias among them, since a
// node takes a setup's names, not its aliases. No entry sets the empty name: only some inputs take it,
// such as Colour transform's `source`, which then reads the colour space the picture names, so an
// input holding it shows None and goes back to it through its row's reset. Colour spaces are grouped
// by the category OCIO sorts them under, its family, and views by the display they are onto.

import type { ListColourSpacesToolResult } from "@tatolab/tato-app-view-sdk/studio_readings";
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

/** The menu's entries for an input holding `held`, from the names `offered` of a listed setup. */
function ocioChoicesOf(listing: ListingForTheMenu<ListColourSpacesToolResult>, held: string, offered: (listing: ListColourSpacesToolResult) => OcioNameOffered[]): ListingMenuChoice[] {
  const names = listing.kind === "listed" ? offered(listing.listing) : [];
  const choices: ListingMenuChoice[] = names.map(({ name, group }) => ({ words: name, value: name, ...(group === undefined ? {} : { group }) }));
  if (held === "") return [{ words: NO_OCIO_NAME_WORDS, value: "" }, ...choices];
  if (!names.some(({ name }) => name === held)) choices.push({ words: listing.kind === "listed" ? `${held} (not in the config)` : held, value: held });
  return choices;
}

/** The colour spaces of `listing`, each under its category, those of none ungrouped. */
export function colourSpacesOffered(listing: ListColourSpacesToolResult): OcioNameOffered[] {
  return listing.colour_spaces.map(({ name, category }) => ({ name, ...(category === "" ? {} : { group: category }) }));
}

/** The displays of `listing`. */
export function displaysOffered(listing: ListColourSpacesToolResult): OcioNameOffered[] {
  return listing.displays.map(({ name }) => ({ name }));
}

/** The views of `listing`, each under the display it is onto, so a view onto several displays is offered under each. */
export function viewsOffered(listing: ListColourSpacesToolResult): OcioNameOffered[] {
  return listing.displays.flatMap(({ name: display, views }) => views.map((view) => ({ name: view, group: display })));
}

/** The looks of `listing`. */
export function looksOffered(listing: ListColourSpacesToolResult): OcioNameOffered[] {
  return listing.looks.map(({ name }) => ({ name }));
}

/** The menu kind offering the names `offered` picks from the project's OCIO setup. */
export function ocioMenuKind(offered: (listing: ListColourSpacesToolResult) => OcioNameOffered[]): ListingMenuKind<ListColourSpacesToolResult> {
  return {
    refusalLead: OCIO_REFUSAL_LEAD,
    watchTheListing: (studio, listener) => studio.watchColourSpaces((reading) => listener(listingForTheMenuOf(reading))),
    choicesOf: (listing, held) => ocioChoicesOf(listing, held, offered),
  };
}
