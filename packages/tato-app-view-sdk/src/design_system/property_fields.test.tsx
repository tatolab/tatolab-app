// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PropertyArray, PropertyArrayElement, PropertyChoiceField, PropertyPortRow, PropertyTextField } from "./property_fields";

afterEach(cleanup);

function aTextFieldCommittingInto(committedWords: string[]) {
  render(<PropertyTextField fieldId="width-field" label="Width" words="1280" onCommitted={(words) => committedWords.push(words)} />);
  const textField = screen.getByRole("textbox", { name: "Width" });
  act(() => textField.focus());
  return textField;
}

describe("a property field edited in place", () => {
  it("commits the words typed on Enter", () => {
    const committedWords: string[] = [];
    const textField = aTextFieldCommittingInto(committedWords);
    fireEvent.change(textField, { target: { value: "640" } });
    fireEvent.keyDown(textField, { key: "Enter" });
    expect(committedWords).toEqual(["640"]);
  });

  it("commits the words typed on leaving the field", () => {
    const committedWords: string[] = [];
    const textField = aTextFieldCommittingInto(committedWords);
    fireEvent.change(textField, { target: { value: "640" } });
    act(() => textField.blur());
    expect(committedWords).toEqual(["640"]);
  });

  it("puts the words back on Escape and commits nothing", () => {
    const committedWords: string[] = [];
    const textField = aTextFieldCommittingInto(committedWords);
    fireEvent.change(textField, { target: { value: "640" } });
    fireEvent.keyDown(textField, { key: "Escape" });
    expect(committedWords).toEqual([]);
    expect(textField).toHaveProperty("value", "1280");
  });

  it("commits nothing when the words did not change", () => {
    const committedWords: string[] = [];
    const textField = aTextFieldCommittingInto(committedWords);
    fireEvent.keyDown(textField, { key: "Enter" });
    expect(committedWords).toEqual([]);
  });
});

describe("a property port row", () => {
  it("names the other end of each link an output has on its link mark, and offers no way to change a link", () => {
    render(
      <PropertyPortRow
        direction="output"
        portName="video"
        typeWords="Image"
        linkedEnds={[
          { nodeTitle: "Mixer", port: "frames", linkKey: "id-mixer:frames" },
          { nodeTitle: "Meter", port: "frames", linkKey: "id-meter:frames" },
        ]}
      />,
    );
    expect([...document.querySelectorAll("[data-property-port-linked-end]")].map((line) => line.getAttribute("data-property-port-linked-end"))).toEqual(["Mixer › frames", "Meter › frames"]);
    expect(screen.getAllByRole("button").map((button) => button.getAttribute("aria-label"))).toEqual(["video is linked to Mixer › frames, Meter › frames"]);
    fireEvent.contextMenu(screen.getByRole("button"));
    expect(screen.queryAllByRole("menuitem")).toEqual([]);
  });

  it("shows an unjoined input's value in its pill where it has no link, its description for a screen reader, and where its value comes from", () => {
    render(<PropertyPortRow direction="input" portName="tint" typeWords="Array" linkedEnds={[]} description="The colour laid over each frame" valueComesFrom="saved" unlinkedValue={<span>0.5, 0.7</span>} />);
    expect(document.querySelector("[data-property-pill-value]")?.textContent).toBe("0.5, 0.7");
    expect(document.querySelector("[data-properties-input-description]")?.textContent).toBe("The colour laid over each frame");
    expect(document.querySelector("[data-property-pill]")?.getAttribute("data-property-value-comes-from")).toBe("saved");
    expect(screen.queryAllByRole("button")).toEqual([]);
  });

  it("labels a row with its pin's label, and opens the pin's card under its name while the pointer rests on it", async () => {
    render(<PropertyPortRow direction="input" portName="dot_boost" shownName="Ink lift" typeWords="Float" linkedEnds={[]} description="How far a dot's ink is lifted" pinCard={<span data-test-pin-card>dot_boost</span>} />);
    const name = document.querySelector<HTMLElement>("[data-properties-port-name]") ?? expect.unreachable("no name");
    expect(name.textContent).toBe("Ink lift");
    const column = name.closest<HTMLElement>("[data-property-port-name-column]") ?? expect.unreachable("no name column");
    fireEvent.pointerEnter(column, { pointerType: "mouse" });
    fireEvent.mouseEnter(column);
    fireEvent.mouseMove(column);
    fireEvent.pointerMove(column, { pointerType: "mouse" });
    const card = await waitFor(() => document.querySelector("[data-card-tooltip]") ?? expect.unreachable("no pin card"), { timeout: 2_000 });
    expect(card.querySelector("[data-test-pin-card]")?.textContent).toBe("dot_boost");
    expect(card.closest("[data-side]")?.getAttribute("data-side") ?? card.getAttribute("data-side")).toBe("bottom");
  });

  it("says nothing beside an input whose value is live, which its moving value already shows", () => {
    render(<PropertyPortRow direction="input" portName="bloom" typeWords="Float" linkedEnds={[]} valueComesFrom="live" unlinkedValue={<span>0.62</span>} />);
    expect(document.querySelector("[data-property-pill]")?.getAttribute("data-property-value-comes-from")).toBe("live");
    expect(document.querySelector("[data-property-link-column]")?.textContent).toBe("");
  });

  it("offers to reset an input where it is given a reset", () => {
    const pressed: string[] = [];
    render(
      <PropertyPortRow
        direction="input"
        portName="amount"
        typeWords="Float"
        linkedEnds={[]}
        reset={{ label: "Reset amount to default", onReset: () => pressed.push("reset") }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Reset amount to default" }));
    expect(pressed).toEqual(["reset"]);
  });

  it("jumps from each link that drives an input on a click, and disconnects it only from the menu a right-click on it opens", async () => {
    const pressed: string[] = [];
    render(
      <PropertyPortRow
        direction="input"
        portName="video"
        typeWords="Image"
        linkedEnds={[
          {
            nodeTitle: "Camera",
            port: "frames",
            linkKey: "id-camera:frames",
            jump: { label: "Go to Camera", onJumped: () => pressed.push("jumped") },
            disconnection: { label: "Disconnect Camera › frames", onDisconnected: () => pressed.push("disconnected") },
          },
        ]}
      />,
    );
    expect(screen.queryByRole("button", { name: "Disconnect Camera › frames" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Go to Camera" }));
    fireEvent.contextMenu(screen.getByRole("button", { name: "Go to Camera" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Disconnect Camera › frames" }));
    expect(pressed).toEqual(["jumped", "disconnected"]);
  });

  it("keeps a wired input's pill, striped and read-only, with what its wire carries in its value's place, and names where it comes from only on its link mark", () => {
    render(
      <PropertyPortRow
        direction="input"
        portName="count"
        typeWords="Integer"
        linkedEnds={[{ nodeTitle: "Beat", port: "count", linkKey: "id-beat:count", jump: { label: "Go to Beat", onJumped: () => {} } }]}
        wireCarries={<span data-wire-carries="">8</span>}
      />,
    );
    const pill = document.querySelector("[data-property-pill]") ?? expect.unreachable("no pill");
    expect(pill.hasAttribute("data-property-pill-wired")).toBe(true);
    expect(pill.querySelector("[data-property-pill-value]")?.textContent).toBe("8");
    expect(pill.textContent).not.toContain("Beat");
    expect(document.querySelector("[data-property-port-linked-mark]")?.getAttribute("aria-label")).toBe("Go to Beat");
    expect([...document.querySelectorAll("[data-property-port-linked-end]")].map((end) => end.textContent)).toEqual(["Beat › count"]);
    expect(pill.querySelector("input")).toBeNull();
  });

  it("draws a linked output as a wired input is drawn: on the stripe, with each input it feeds named on its link mark", () => {
    render(
      <PropertyPortRow
        direction="output"
        portName="result"
        typeWords="Float"
        linkedEnds={[
          { nodeTitle: "Glow", port: "warmth", linkKey: "id-glow:warmth" },
          { nodeTitle: "Mix", port: "amount", linkKey: "id-mix:amount" },
        ]}
        wireCarries={<span>0.5</span>}
      />,
    );
    const pill = document.querySelector("[data-property-pill]") ?? expect.unreachable("no pill");
    expect(pill.hasAttribute("data-property-pill-wired")).toBe(true);
    expect(pill.querySelector("[data-property-pill-value]")?.textContent).toBe("0.5");
    expect([...document.querySelectorAll("[data-property-port-linked-end]")].map((end) => end.textContent)).toEqual(["Glow › warmth", "Mix › amount"]);
  });

  it("says Not connected for an output with no link", () => {
    render(<PropertyPortRow direction="output" portName="level" typeWords="Channels" linkedEnds={[]} />);
    expect(screen.getByText("Not connected")).toBeDefined();
  });
});

describe("a property choice field", () => {
  /** Two choices drawn with the same words, each with its own tooltip, recording which was chosen in `chosen`. */
  const twoChoicesOfTheSameWords = (chosen: string[]) => [
    { words: "Reading", tooltip: "level: Float", onChosen: () => chosen.push("first") },
    { words: "Reading", tooltip: "level: String", onChosen: () => chosen.push("second") },
  ];

  /** Waits for a tooltip of `words` to show. */
  const tooltipShows = (words: string) =>
    waitFor(() => expect([...document.querySelectorAll<HTMLElement>("[data-slot=tooltip-content]")].map((tooltip) => tooltip.textContent)).toContain(words), { timeout: 2_000 });

  /** The words `entry` is described by. */
  const descriptionOf = (entry: Element) => document.getElementById(entry.getAttribute("aria-describedby") ?? "")?.textContent;

  it("names each choice's tooltip as its description, and shows the tooltip while the pointer rests on it", async () => {
    const chosen: string[] = [];
    render(<PropertyChoiceField fieldId="bundle-type-field" label="bundle_type" words="" choices={twoChoicesOfTheSameWords(chosen)} />);
    fireEvent.click(screen.getByRole("button", { name: "bundle_type" }));
    const second = await screen.findByRole("menuitem", { description: "level: String" });
    expect(screen.getByRole("menuitem", { description: "level: Float" }).textContent).toBe("Reading");
    expect(second.textContent).toBe("Reading");
    fireEvent.pointerEnter(second, { pointerType: "mouse" });
    fireEvent.mouseEnter(second);
    fireEvent.mouseMove(second);
    fireEvent.pointerMove(second, { pointerType: "mouse" });
    await tooltipShows("level: String");
    fireEvent.click(second);
    expect(chosen).toEqual(["second"]);
  });

  it("shows a choice's tooltip when the keyboard moves onto it", async () => {
    render(<PropertyChoiceField fieldId="bundle-type-field" label="bundle_type" words="" choices={twoChoicesOfTheSameWords([])} />);
    const field = screen.getByRole("button", { name: "bundle_type" });
    act(() => field.focus());
    fireEvent.keyDown(field, { key: "ArrowDown" });
    const menu = await screen.findByRole("menu");
    fireEvent.keyDown(menu, { key: "ArrowDown" });
    const focused = await waitFor(() => (document.activeElement?.getAttribute("role") === "menuitem" ? document.activeElement : expect.unreachable("no entry holds the focus")));
    await tooltipShows(descriptionOf(focused) ?? expect.unreachable("the focused entry is described by nothing"));
  });

  it("keeps two choices of the same words apart, each with its own tooltip, as they are reordered", async () => {
    const reactWarnings = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const chosen: string[] = [];
    const choices = twoChoicesOfTheSameWords(chosen);
    const { rerender } = render(<PropertyChoiceField fieldId="bundle-type-field" label="bundle_type" words="" choices={choices} />);
    rerender(<PropertyChoiceField fieldId="bundle-type-field" label="bundle_type" words="" choices={[...choices].reverse()} />);
    fireEvent.click(screen.getByRole("button", { name: "bundle_type" }));
    const entries = await screen.findAllByRole("menuitem");
    expect(entries.map(descriptionOf)).toEqual(["level: String", "level: Float"]);
    fireEvent.click(entries[0] ?? expect.unreachable("no first entry"));
    expect(chosen).toEqual(["second"]);
    expect(reactWarnings.mock.calls.filter((call) => String(call[0]).includes("same key"))).toEqual([]);
    reactWarnings.mockRestore();
  });

  it("lists each group's choices together under its label, in the order each group first comes", async () => {
    const chosen: string[] = [];
    const choice = (words: string, group?: string) => ({ words, ...(group === undefined ? {} : { group }), onChosen: () => chosen.push(words) });
    render(<PropertyChoiceField fieldId="colour-space-field" label="source" words="" choices={[choice("The picture's own"), choice("ACEScg", "ACES"), choice("Raw", "Utility"), choice("ACES2065-1", "ACES")]} />);
    fireEvent.click(screen.getByRole("button", { name: "source" }));
    const groups = await screen.findAllByRole("group");
    expect(groups.map((group) => [...group.querySelectorAll("[role=menuitem]")].map((entry) => entry.textContent))).toEqual([
      ["ACEScg", "ACES2065-1"],
      ["Raw"],
    ]);
    expect(groups.map((group) => group.firstElementChild?.textContent)).toEqual(["ACES", "Utility"]);
    expect(screen.getAllByRole("menuitem").map((entry) => entry.textContent)).toEqual(["The picture's own", "ACEScg", "ACES2065-1", "Raw"]);
    expect(screen.getAllByRole("separator")).toHaveLength(2);
    fireEvent.click(screen.getByRole("menuitem", { name: "Raw" }));
    expect(chosen).toEqual(["Raw"]);
  });

  it("says why its menu offers nothing when it has no choice", async () => {
    render(<PropertyChoiceField fieldId="bundle-type-field" label="bundle_type" words="" choices={[]} whyItOffersNoChoice="No node type in this stream declares a bundle." />);
    fireEvent.click(screen.getByRole("button", { name: "bundle_type" }));
    await waitFor(() => expect(screen.getByText("No node type in this stream declares a bundle.")).not.toBeNull());
    expect(screen.queryAllByRole("menuitem")).toEqual([]);
  });
});

describe("PropertyArray", () => {
  it("names its count and always shows its add button, and an element's menu holds what can be done to it", () => {
    const pressed: string[] = [];
    render(
      <PropertyArray name="layers" countWords="1 item" holdsElements addition={{ label: "Add a layer", onAdded: () => pressed.push("added") }}>
        <PropertyArrayElement title="Layer 1" menuLabel="More for Layer 1" menuItems={<span>Remove</span>}>
          <PropertyPortRow direction="input" portName="layers 1 › x" shownName="x" typeWords="Integer" linkedEnds={[]} />
        </PropertyArrayElement>
      </PropertyArray>,
    );
    expect(document.querySelector("[data-property-array-count]")?.textContent).toBe("1 item");
    fireEvent.click(screen.getByRole("button", { name: "Add a layer" }));
    expect(pressed).toEqual(["added"]);
    expect(screen.getByRole("button", { name: "More for Layer 1" })).toBeTruthy();
    expect(document.querySelector('[data-properties-port="layers 1 › x"] [data-properties-port-name]')?.textContent).toBe("x");
  });

  it("reads its title as the words it is given, keeping the group's name to find it by", () => {
    render(<PropertyArray name="video_in" words="Video in" countWords="No items" holdsElements={false}>{null}</PropertyArray>);
    const array = document.querySelector('[data-property-array="video_in"]') ?? expect.unreachable("no video_in array");
    expect(array.textContent).toContain("Video in");
    expect(array.textContent).not.toContain("video_in");
  });
});
