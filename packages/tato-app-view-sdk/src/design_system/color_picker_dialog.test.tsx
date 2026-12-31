// @vitest-environment happy-dom
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ColorPickerDialog, isAHexColor, isAHexColorWithAlpha } from "./color_picker_dialog";

afterEach(cleanup);

function pickerOpenedOn(startingColor: string) {
  const onColorPicked = vi.fn();
  const onOpenChange = vi.fn();
  render(
    <ColorPickerDialog isOpen onOpenChange={onOpenChange} title="Color of The look" startingColor={startingColor} recentColors={["#123456", "#abcdef"]} onColorPicked={onColorPicked} />,
  );
  return { onColorPicked, onOpenChange };
}

describe("the color picker dialog", () => {
  it("reads only a six-digit hex color", () => {
    expect(isAHexColor("#4AA8a8")).toBe(true);
    expect(isAHexColor("#4aa8a")).toBe(false);
    expect(isAHexColor("teal")).toBe(false);
  });

  it("uses a typed hex color, in lower case, and closes", async () => {
    const { onColorPicked, onOpenChange } = pickerOpenedOn("#c46a6a");
    const hexField = await waitFor(() => document.querySelector<HTMLInputElement>("[data-color-picker-hex]") ?? expect.unreachable("no hex field"));
    expect(hexField.value).toBe("#c46a6a");
    fireEvent.change(hexField, { target: { value: "#4AA8A8" } });
    fireEvent.click(document.querySelector('[data-color-picker-action="use"]') ?? expect.unreachable("no Use color"));
    expect(onColorPicked).toHaveBeenCalledWith("#4aa8a8");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("keeps the last color it read while the typed one is not a color, and a recent swatch picks its color", async () => {
    const { onColorPicked } = pickerOpenedOn("#c46a6a");
    const hexField = await waitFor(() => document.querySelector<HTMLInputElement>("[data-color-picker-hex]") ?? expect.unreachable("no hex field"));
    fireEvent.change(hexField, { target: { value: "#12" } });
    fireEvent.click(document.querySelector('[data-color-picker-action="use"]') ?? expect.unreachable("no Use color"));
    expect(onColorPicked).toHaveBeenLastCalledWith("#c46a6a");
    fireEvent.click(document.querySelector('[data-color-picker-recent="#abcdef"]') ?? expect.unreachable("no recent swatch"));
    expect(hexField.value).toBe("#abcdef");
    fireEvent.click(document.querySelector('[data-color-picker-action="use"]') ?? expect.unreachable("no Use color"));
    expect(onColorPicked).toHaveBeenLastCalledWith("#abcdef");
  });

  it("keeps the last of two colors typed before the picker drew the first", async () => {
    const onColorMoved = vi.fn();
    render(
      <ColorPickerDialog isOpen onOpenChange={() => undefined} title="tint" startingColor="#ff9933" recentColors={[]} onColorPicked={() => undefined} onColorMoved={onColorMoved} />,
    );
    const hexField = await waitFor(() => document.querySelector<HTMLInputElement>("[data-color-picker-hex]") ?? expect.unreachable("no hex field"));
    const typed = (color: string) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(hexField, color);
      hexField.dispatchEvent(new Event("input", { bubbles: true }));
    };
    typed("#000000");
    typed("#ffffff");
    await new Promise((drawn) => setTimeout(drawn, 50));
    expect(onColorMoved.mock.calls).toEqual([["#000000"], ["#ffffff"]]);
    expect(hexField.value).toBe("#ffffff");
  });

  it("reads a hex color with its alpha only when it sets alpha", () => {
    expect(isAHexColorWithAlpha("#4aa8a8")).toBe(true);
    expect(isAHexColorWithAlpha("#4aa8a880")).toBe(true);
    expect(isAHexColorWithAlpha("#4aa8a88")).toBe(false);
    expect(isAHexColor("#4aa8a880")).toBe(false);
  });

  it("tells each color picked as it moves, and with alpha takes a typed #rrggbbaa", async () => {
    const onColorMoved = vi.fn();
    const onColorPicked = vi.fn();
    render(
      <ColorPickerDialog isOpen onOpenChange={() => undefined} title="tint" startingColor="#ff9933" recentColors={["#abcdef"]} onColorPicked={onColorPicked} onColorMoved={onColorMoved} withAlpha />,
    );
    const hexField = await waitFor(() => document.querySelector<HTMLInputElement>("[data-color-picker-hex]") ?? expect.unreachable("no hex field"));
    fireEvent.change(hexField, { target: { value: "#12" } });
    expect(onColorMoved).not.toHaveBeenCalled();
    fireEvent.change(hexField, { target: { value: "#FF993380" } });
    fireEvent.click(document.querySelector('[data-color-picker-recent="#abcdef"]') ?? expect.unreachable("no recent swatch"));
    expect(onColorMoved.mock.calls).toEqual([["#ff993380"], ["#abcdef"]]);
    fireEvent.click(document.querySelector('[data-color-picker-action="use"]') ?? expect.unreachable("no Use color"));
    expect(onColorPicked).toHaveBeenCalledWith("#abcdef");
  });
});
