import type { ControlledPin, InputControlElementClass, NodeUiElementHost } from "@tatolab/tato-app-view-sdk/node_ui";
import type { ColorSpacesReading } from "@tatolab/tato-app-view-sdk/studio_readings";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import type { ListingMenu } from "../node_ui/listing_menu.ts";
import OcioColorSpaceMenu from "../node_ui/ocio_color_space_menu.ts";
import OcioDisplayMenu from "../node_ui/ocio_display_menu.ts";
import OcioLookMenu from "../node_ui/ocio_look_menu.ts";
import OcioViewMenu from "../node_ui/ocio_view_menu.ts";
import PictureColorSpaceMenu from "../node_ui/picture_color_space_menu.ts";
import { eventsFiredBy, NO_STUDIO_CALLS } from "./control_test_support.ts";

vi.mock("@tatolab/tato-app-view-sdk/node_ui/input_control.css", () => ({ default: new CSSStyleSheet() }));

customElements.define("tato-studio-ocio_color_space_menu-test", OcioColorSpaceMenu);
customElements.define("tato-studio-ocio_display_menu-test", OcioDisplayMenu);
customElements.define("tato-studio-ocio_view_menu-test", OcioViewMenu);
customElements.define("tato-studio-ocio_look_menu-test", OcioLookMenu);
customElements.define("tato-studio-picture_color_space_menu-test", PictureColorSpaceMenu);

/** A few names of OCIO's ACES studio setup, as the runtime's `list_color_spaces` answers them. */
const STUDIO_SETUP: ColorSpacesReading = {
  kind: "listed",
  listing: {
    ocio: "ocio://studio-config-v5.0.0_aces-v2.1_ocio-v2.6",
    default_display: "sRGB - Display",
    default_view: "ACES 2.0 - SDR 100 nits (Rec.709)",
    color_spaces: [
      { name: "ACES2065-1", category: "ACES", encoding: "scene-linear", aliases: ["aces2065_1"] },
      { name: "Raw", category: "Utility", encoding: "", aliases: [] },
      { name: "ACEScg", category: "ACES", encoding: "scene-linear", aliases: ["acescg"] },
      { name: "sRGB Encoded Rec.709 (sRGB)", category: "", encoding: "sdr-video", aliases: [] },
    ],
    displays: [
      { name: "sRGB - Display", views: ["ACES 2.0 - SDR 100 nits (Rec.709)", "Un-tone-mapped"] },
      { name: "Display P3 - Display", views: ["ACES 2.0 - SDR 100 nits (P3 D65)", "Un-tone-mapped"] },
    ],
    looks: [{ name: "ACES 1.3 Reference Gamut Compression", process_space: "ACES2065-1" }],
  },
};

/** A Studio that hands each watch of the project's color spaces to `tell`, and counts the watches still open. */
function studioListingTheSetup() {
  const listeners = new Set<(reading: ColorSpacesReading) => void>();
  const studio: NodeUiElementHost = {
    ...NO_STUDIO_CALLS,
    watchColorSpaces: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  const tell = (reading: ColorSpacesReading) => {
    for (const listener of listeners) listener(reading);
  };
  return { studio, tell, watchesOpen: () => listeners.size };
}

function mountedMenu<Menu extends ListingMenu<unknown>>(menu: Menu, studio: NodeUiElementHost, inputName: string, control: string, value: string): Menu {
  const pin: ControlledPin<"string"> = {
    declaration: { input_name: inputName, label: inputName, pin_type: { type: "string" }, annotations: { control }, may_be_unset: true },
    surface: "properties",
    studio,
  };
  menu.pin = pin;
  menu.state = "editable";
  menu.value = value;
  document.body.append(menu);
  return menu;
}

/** The menu's trigger, once the control draws it. */
function triggerOf(control: HTMLElement, label: string): Promise<HTMLButtonElement> {
  return vi.waitFor(() => {
    const button = control.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
    if (button === null) throw new Error("the control draws no menu yet");
    return button;
  });
}

/** Opens the menu the control draws and answers each entry's words, grouped as it lists them: the ungrouped first, under "", then each group under its label. */
async function openedGroupsOf(control: HTMLElement, label: string): Promise<[string, string[]][]> {
  (await triggerOf(control, label)).click();
  await vi.waitFor(() => {
    if (document.querySelectorAll("[role=menuitem]").length === 0) throw new Error("the menu is not open");
  });
  const groups = [...document.querySelectorAll<HTMLElement>("[role=group]")];
  const grouped = new Set(groups.flatMap((group) => [...group.querySelectorAll("[role=menuitem]")]));
  const ungrouped = [...document.querySelectorAll("[role=menuitem]")].filter((entry) => !grouped.has(entry)).map((entry) => entry.textContent ?? "");
  return [["", ungrouped], ...groups.map((group): [string, string[]] => [group.firstElementChild?.textContent ?? "", [...group.querySelectorAll("[role=menuitem]")].map((entry) => entry.textContent ?? "")])];
}

/** Chooses the entry of `words` in the open menu, under the group labeled `group` when given. */
function choose(words: string, group?: string): void {
  const within = group === undefined ? document : [...document.querySelectorAll("[role=group]")].find((candidate) => candidate.firstElementChild?.textContent === group);
  const entry = [...(within ?? document).querySelectorAll<HTMLElement>("[role=menuitem]")].find((candidate) => candidate.textContent === words);
  if (entry === undefined) throw new Error(`the menu offers no ${words}`);
  entry.click();
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("the OCIO menus", () => {
  it("are classes the Studio defines for a String input", () => {
    expectTypeOf(OcioColorSpaceMenu).toExtend<InputControlElementClass<"string">>();
    expectTypeOf(OcioDisplayMenu).toExtend<InputControlElementClass<"string">>();
    expectTypeOf(OcioViewMenu).toExtend<InputControlElementClass<"string">>();
    expectTypeOf(OcioLookMenu).toExtend<InputControlElementClass<"string">>();
    expectTypeOf(PictureColorSpaceMenu).toExtend<InputControlElementClass<"string">>();
  });

  it("offer the setup's color spaces grouped by family, none setting the empty name, and fire one change carrying the name chosen", async () => {
    const { studio, tell } = studioListingTheSetup();
    const control = mountedMenu(new OcioColorSpaceMenu(), studio, "destination", "ocio_color_space", "ACEScg");
    tell(STUDIO_SETUP);
    const fired = eventsFiredBy(control);
    expect(await openedGroupsOf(control, "destination")).toEqual([
      ["", ["sRGB Encoded Rec.709 (sRGB)"]],
      ["ACES", ["ACES2065-1", "ACEScg"]],
      ["Utility", ["Raw"]],
    ]);
    choose("Raw", "Utility");
    await vi.waitFor(async () => expect((await triggerOf(control, "destination")).textContent).toBe("Raw"));
    expect(fired).toEqual([{ name: "change", value: "Raw" }]);
  });

  it("show None for an input holding the empty name, as a Color transform's source reading the picture's own color space does", async () => {
    const { studio, tell } = studioListingTheSetup();
    const control = mountedMenu(new OcioColorSpaceMenu(), studio, "source", "ocio_color_space", "");
    tell(STUDIO_SETUP);
    await vi.waitFor(async () => expect((await triggerOf(control, "source")).textContent).toBe("None"));
    expect((await openedGroupsOf(control, "source"))[0]).toEqual(["", ["None", "sRGB Encoded Rec.709 (sRGB)"]]);
  });

  it("keep a held name the setup does not list, an alias among them, marked as not in it, since a node takes the setup's names alone", async () => {
    const { studio, tell } = studioListingTheSetup();
    const byAlias = mountedMenu(new OcioColorSpaceMenu(), studio, "source", "ocio_color_space", "acescg");
    const unknown = mountedMenu(new OcioColorSpaceMenu(), studio, "destination", "ocio_color_space", "Gone Space");
    await vi.waitFor(async () => expect((await triggerOf(unknown, "destination")).textContent).toBe("Gone Space"));
    tell(STUDIO_SETUP);
    await vi.waitFor(async () => expect((await triggerOf(byAlias, "source")).textContent).toBe("acescg (not in the config)"));
    await vi.waitFor(async () => expect((await triggerOf(unknown, "destination")).textContent).toBe("Gone Space (not in the config)"));
  });

  it("offer the setup's displays, its views under the display each is onto, and its looks", async () => {
    const { studio, tell } = studioListingTheSetup();
    const display = mountedMenu(new OcioDisplayMenu(), studio, "display", "ocio_display", "sRGB - Display");
    const view = mountedMenu(new OcioViewMenu(), studio, "view", "ocio_view", "Un-tone-mapped");
    const look = mountedMenu(new OcioLookMenu(), studio, "look", "ocio_look", "");
    tell(STUDIO_SETUP);
    expect(await openedGroupsOf(display, "display")).toEqual([["", ["sRGB - Display", "Display P3 - Display"]]]);
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    display.remove();
    await vi.waitFor(() => expect(document.querySelectorAll("[role=menuitem]")).toHaveLength(0));
    const fired = eventsFiredBy(view);
    expect(await openedGroupsOf(view, "view")).toEqual([
      ["", []],
      ["sRGB - Display", ["ACES 2.0 - SDR 100 nits (Rec.709)", "Un-tone-mapped"]],
      ["Display P3 - Display", ["ACES 2.0 - SDR 100 nits (P3 D65)", "Un-tone-mapped"]],
    ]);
    choose("ACES 2.0 - SDR 100 nits (P3 D65)", "Display P3 - Display");
    expect(fired).toEqual([{ name: "change", value: "ACES 2.0 - SDR 100 nits (P3 D65)" }]);
    view.remove();
    await vi.waitFor(() => expect(document.querySelectorAll("[role=menuitem]")).toHaveLength(0));
    expect(await openedGroupsOf(look, "look")).toEqual([["", ["None", "ACES 1.3 Reference Gamut Compression"]]]);
  });

  it("say a refused listing of the setup under the menu, and end their watch as they are taken off", async () => {
    const { studio, tell, watchesOpen } = studioListingTheSetup();
    const control = mountedMenu(new OcioLookMenu(), studio, "look", "ocio_look", "");
    expect(watchesOpen()).toBe(1);
    tell({ kind: "not_listed", because: "the setup at color/broken.ocio does not open" });
    await vi.waitFor(() => expect(control.textContent).toContain("The project's OCIO config wasn't listed:"));
    expect(control.hasAttribute("data-fills-the-pill")).toBe(false);
    expect(control.textContent).toContain("color/broken.ocio does not open");
    control.remove();
    expect(watchesOpen()).toBe(0);
  });

  it("offer a camera's or decoder's input color space None first, then the setup's color spaces by family, and go back to None from a name", async () => {
    const { studio, tell } = studioListingTheSetup();
    const control = mountedMenu(new PictureColorSpaceMenu(), studio, "input_color_space", "picture_color_space", "");
    tell(STUDIO_SETUP);
    await vi.waitFor(async () => expect((await triggerOf(control, "input_color_space")).textContent).toBe("None"));
    const fired = eventsFiredBy(control);
    expect(await openedGroupsOf(control, "input_color_space")).toEqual([
      ["", ["None", "sRGB Encoded Rec.709 (sRGB)"]],
      ["ACES", ["ACES2065-1", "ACEScg"]],
      ["Utility", ["Raw"]],
    ]);
    choose("ACEScg", "ACES");
    await vi.waitFor(async () => expect((await triggerOf(control, "input_color_space")).textContent).toBe("ACEScg"));
    expect((await openedGroupsOf(control, "input_color_space"))[0]).toEqual(["", ["None", "sRGB Encoded Rec.709 (sRGB)"]]);
    choose("None");
    await vi.waitFor(async () => expect((await triggerOf(control, "input_color_space")).textContent).toBe("None"));
    expect(fired).toEqual([
      { name: "change", value: "ACEScg" },
      { name: "change", value: "" },
    ]);
  });

  it("keep an input color space the setup does not list marked as not in it, and say a refused listing under the menu", async () => {
    const { studio, tell } = studioListingTheSetup();
    const control = mountedMenu(new PictureColorSpaceMenu(), studio, "input_color_space", "picture_color_space", "Gone Space");
    tell(STUDIO_SETUP);
    await vi.waitFor(async () => expect((await triggerOf(control, "input_color_space")).textContent).toBe("Gone Space (not in the config)"));
    expect((await openedGroupsOf(control, "input_color_space"))[0]).toEqual(["", ["None", "sRGB Encoded Rec.709 (sRGB)", "Gone Space (not in the config)"]]);
    tell({ kind: "not_listed", because: "the setup at color/broken.ocio does not open" });
    await vi.waitFor(() => expect(control.textContent).toContain("The project's OCIO config wasn't listed:"));
    expect(control.textContent).toContain("color/broken.ocio does not open");
  });
});
