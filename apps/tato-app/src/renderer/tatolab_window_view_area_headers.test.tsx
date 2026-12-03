import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanUpTheWindowsOfEarlierTests, mountedWindowOverTheMock, pressAsAPointerDoes } from "./tatolab_window_view_test_support";

afterEach(cleanUpTheWindowsOfEarlierTests);

/** The area `areaId` of the layout shown. */
function areaOf(areaId: string): HTMLElement {
  return document.querySelector<HTMLElement>(`[data-studio-area="${areaId}"]`) ?? expect.unreachable(`no ${areaId} area`);
}

/** What `area`'s header holds: the data attributes naming each of its children, which a name tab alone passes as `["data-studio-area-name-tab"]`. */
function whatTheHeaderHolds(area: HTMLElement): string[][] {
  const header = area.querySelector<HTMLElement>("[data-studio-area-header]") ?? expect.unreachable("the area has no header");
  return [...header.children].map((child) => child.getAttributeNames().filter((name) => name === "data-studio-area-name-tab"));
}

describe("an area's header", () => {
  it("holds only its name tab, whatever view the area shows", async () => {
    await mountedWindowOverTheMock("state=running&studio_views=fixture", {}, undefined, true);
    const area = await waitFor(() => areaOf("preview"));
    pressAsAPointerDoes(area.querySelector<HTMLElement>("[data-area-view-type-menu]") ?? expect.unreachable("no name tab"));
    const viewTypeTitles = (await screen.findAllByRole("menuitemradio")).map((choice) => choice.getAttribute("data-view-type-choice") ?? "");
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    expect(viewTypeTitles.length).toBeGreaterThan(4);

    for (const viewTypeId of viewTypeTitles) {
      pressAsAPointerDoes(areaOf("preview").querySelector<HTMLElement>("[data-area-view-type-menu]") ?? expect.unreachable("no name tab"));
      fireEvent.click(await waitFor(() => document.querySelector<HTMLElement>(`[data-view-type-choice="${viewTypeId}"]`) ?? expect.unreachable(`no ${viewTypeId} choice`)));
      await waitFor(() => expect(document.querySelector(`[data-view-type-choice]`)).toBeNull());
      expect({ viewTypeId, holds: whatTheHeaderHolds(areaOf("preview")) }).toEqual({ viewTypeId, holds: [["data-studio-area-name-tab"]] });
    }
  });

  it("marks the area the person last worked in, and moves the mark to the next area they go into", async () => {
    await mountedWindowOverTheMock("state=running", {}, undefined, true);
    const outliner = await waitFor(() => areaOf("outliner"));
    const properties = areaOf("properties");
    expect(document.querySelector("[data-studio-area-focused]")).toBeNull();

    fireEvent.pointerDown(outliner.querySelector("[data-studio-area-header]") ?? outliner);
    expect(outliner.hasAttribute("data-studio-area-focused")).toBe(true);
    expect(properties.hasAttribute("data-studio-area-focused")).toBe(false);

    fireEvent.focus(properties.querySelector<HTMLElement>("[data-area-view-type-menu]") ?? expect.unreachable("no name tab"));
    await waitFor(() => expect(properties.hasAttribute("data-studio-area-focused")).toBe(true));
    expect(outliner.hasAttribute("data-studio-area-focused")).toBe(false);
    expect(document.querySelectorAll("[data-studio-area-focused]")).toHaveLength(1);
  });

  it("moves the mark to an area whose view's frame the person presses or tabs into, and on from one frame to the next", async () => {
    await mountedWindowOverTheMock("state=running", {}, undefined, true);
    const streamGraph = await waitFor(() => areaOf("stream-graph"));
    const outliner = areaOf("outliner");
    const frameIn = (area: HTMLElement) => waitFor(() => area.querySelector<HTMLIFrameElement>("iframe[data-tatolab-view]")?.contentDocument?.body ?? expect.unreachable("no view frame drawn"));

    fireEvent.pointerDown(await frameIn(streamGraph));
    expect(streamGraph.hasAttribute("data-studio-area-focused")).toBe(true);
    fireEvent.focusIn(await frameIn(outliner));
    expect(outliner.hasAttribute("data-studio-area-focused")).toBe(true);
    expect(streamGraph.hasAttribute("data-studio-area-focused")).toBe(false);
  });
});
