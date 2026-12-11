// The menu a String input naming one of a listing the runtime answers is drawn as: the design
// system's menu of what the listing offers, each by its words, under its group where it has one.
// Choosing an entry other than the one held is one `change` carrying the value it sets; a menu has no
// move to show live, so it fires no `input`. A refused listing is said under the menu. Each kind of
// menu, such as the camera menu or the colour space menu, says how it watches its listing and what
// entries the listing makes for the value held.
// The menu is the design system's React part, which the Studio supplies by name. It is drawn from a
// root in the control's own children, which its shadow root shows through a slot so the design
// system's stylesheet applies; the root and the watch of the listing are made as the control is
// connected and ended as it is taken off. In Properties the menu is its input's whole pill, but for a
// refused listing, whose line under it the pill grows to hold.

import { PropertyChoiceField } from "@tatolab/tato-app-view-sdk/design_system/property_fields";
import { RefusalLine } from "@tatolab/tato-app-view-sdk/design_system/refusal_line";
import { fireInputControlEvent, type ControlledPin, type InputControlElement, type InputControlState, type NodeUiElementHost } from "@tatolab/tato-app-view-sdk/node_ui";
import controlStyles from "@tatolab/tato-app-view-sdk/node_ui/input_control.css" with { type: "css" };
import { createElement, Fragment } from "react";
import { createRoot, type Root } from "react-dom/client";

/** A listing as the menu holds it: listed, not listed yet, or refused in Studio's or the runtime's words. */
export type ListingForTheMenu<Listing> = { kind: "listed"; listing: Listing } | { kind: "not_listed_yet" } | { kind: "refused"; because: string };

/** A listing as the Studio reads it, the runtime's answer or why it was not listed, as the menu holds it. */
export function listingForTheMenuOf<Listing>(reading: { kind: "listed"; listing: Listing } | { kind: "not_listed"; because: string }): ListingForTheMenu<Listing> {
  return reading.kind === "listed" ? reading : { kind: "refused", because: reading.because };
}

/** One entry of the menu: its words, unique in its group, as the menu keys entries by them; the value it sets; and the group it is listed under, when it has one. */
export interface ListingMenuChoice {
  readonly words: string;
  readonly value: string;
  readonly group?: string;
}

/** What one kind of menu lists and how it watches it. */
export interface ListingMenuKind<Listing> {
  /** The lead of the line said under the menu when the listing was refused. */
  readonly refusalLead: string;
  /** Watches the listing through `studio`, handing each reading of it to `listener` as the menu holds it. */
  watchTheListing(studio: NodeUiElementHost, listener: (listing: ListingForTheMenu<Listing>) => void): () => void;
  /** The menu's entries for an input holding `held`, given `listing`; one of them sets `held`. */
  choicesOf(listing: ListingForTheMenu<Listing>, held: string): ListingMenuChoice[];
}

/** The menu of what a listing the runtime answers offers, for a String input naming one of it. */
export abstract class ListingMenu<Listing> extends HTMLElement implements InputControlElement<"string"> {
  readonly #partElement = document.createElement("div");
  #partRoot: Root | null = null;
  #studio: NodeUiElementHost | null = null;
  #stopWatchingTheListing: (() => void) | null = null;
  #fieldId = "";
  #label = "";
  #listing: ListingForTheMenu<Listing> = { kind: "not_listed_yet" };
  #chosen = "";
  #editable = false;

  /** What this menu lists. */
  protected abstract readonly kind: ListingMenuKind<Listing>;

  constructor() {
    super();
    const shadow = this.attachShadow({ mode: "open", delegatesFocus: true });
    shadow.adoptedStyleSheets = [controlStyles];
    const slot = document.createElement("slot");
    slot.className = "slot-of-the-part";
    shadow.append(slot);
  }

  set pin({ declaration, studio }: ControlledPin<"string">) {
    this.#studio = studio;
    this.#fieldId = `listing-menu-${declaration.input_name}-${crypto.randomUUID()}`;
    this.#label = declaration.label;
    this.#drawThePart();
  }

  /** An input that holds no value reads as the empty value, which each kind's first entry sets. */
  set value(value: string | null) {
    this.#chosen = value ?? "";
    this.#drawThePart();
  }

  set state(state: InputControlState) {
    this.#editable = state === "editable";
    this.#drawThePart();
  }

  connectedCallback(): void {
    if (this.#partElement.parentNode !== this) this.append(this.#partElement);
    this.#partRoot ??= createRoot(this.#partElement);
    const studio = this.#studio;
    if (studio !== null) this.#stopWatchingTheListing ??= this.kind.watchTheListing(studio, (listing) => this.#listingRead(listing));
    this.#drawThePart();
  }

  disconnectedCallback(): void {
    this.#stopWatchingTheListing?.();
    this.#stopWatchingTheListing = null;
    const partRoot = this.#partRoot;
    this.#partRoot = null;
    partRoot?.unmount();
  }

  #listingRead(listing: ListingForTheMenu<Listing>): void {
    this.#listing = listing;
    this.#drawThePart();
  }

  #valueChosen(value: string): void {
    if (!this.#editable || value === this.#chosen) return;
    this.#chosen = value;
    this.#drawThePart();
    fireInputControlEvent(this, "change", value);
  }

  #drawThePart(): void {
    const listing = this.#listing;
    const choices = this.kind.choicesOf(listing, this.#chosen);
    this.toggleAttribute("data-fills-the-pill", listing.kind !== "refused");
    this.#partRoot?.render(
      createElement(
        Fragment,
        null,
        createElement(PropertyChoiceField, {
          fieldId: this.#fieldId,
          words: choices.find((choice) => choice.value === this.#chosen)?.words ?? this.#chosen,
          label: this.#label,
          fillsThePill: listing.kind !== "refused",
          choices: this.#editable ? choices.map((choice) => ({ words: choice.words, ...(choice.group === undefined ? {} : { group: choice.group }), onChosen: () => this.#valueChosen(choice.value) })) : undefined,
        }),
        listing.kind === "refused" ? createElement(RefusalLine, { lead: this.kind.refusalLead, words: listing.because, layout: "under_field" }) : null,
      ),
    );
  }
}
