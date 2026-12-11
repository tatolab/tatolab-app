import { expect, test } from "vitest";
import { displayViewRefusedWords, pictureDescriptionWords, pictureShownThroughWords } from "./studio_readings.js";

test("a_picture_is_described_by_the_color_space_it_names_then_8_bit_or_float", () => {
  expect(pictureDescriptionWords({ color_space: { names: "a_color_space", name: "ACEScg", encoding: "scene-linear" }, holds_8_bit_channels: false })).toBe("ACEScg · float");
  expect(pictureDescriptionWords({ color_space: { names: "a_color_space", name: "sRGB - Display", encoding: "sdr-video" }, holds_8_bit_channels: true })).toBe("sRGB - Display · 8-bit");
  expect(pictureDescriptionWords({ color_space: { names: "no_color_space" }, holds_8_bit_channels: true })).toBe("no color space named · 8-bit");
  expect(pictureDescriptionWords({ color_space: { names: "an_unknown_color_space", id: 900 }, holds_8_bit_channels: null })).toBe("color space 900, unknown to this Studio");
});

test("a_picture_says_it_is_shown_through_the_srgb_display_encoding_or_shown_as_stored_where_it_is_not_display_color", () => {
  const linearRec709 = { names: "a_color_space", name: "Linear Rec.709 (sRGB)", encoding: "scene-linear" } as const;
  expect(pictureShownThroughWords({ color_space: linearRec709, shown_through: "srgb_display_encoding" })?.words).toBe("Shown through the sRGB display encoding");
  for (const [name, encoding] of [["ACEScg", "scene-linear"], ["ACEScct", "log"], ["Rec.2100-PQ - Display", "hdr-video"]] as const) {
    const shown = pictureShownThroughWords({ color_space: { names: "a_color_space", name, encoding }, shown_through: "stored_values" });
    expect(shown?.words).toBe("Shown as stored, not as display color");
    expect(shown?.meaning).toContain(`${encoding} values`);
  }
  expect(pictureShownThroughWords({ color_space: { names: "a_color_space", name: "sRGB - Display", encoding: "sdr-video" }, shown_through: "stored_values" })).toBeNull();
  expect(pictureShownThroughWords({ color_space: { names: "no_color_space" }, shown_through: "stored_values" })).toBeNull();
});

test("a_picture_drawn_through_the_display_view_says_the_view_and_display_it_is_shown_through", () => {
  const drawn = { color_space: { names: "a_color_space", name: "sRGB - Display", encoding: "sdr-video" }, shown_through: "display_view" } as const;
  const shown = pictureShownThroughWords(drawn, { display: "sRGB - Display", view: "ACES 2.0 - SDR 100 nits (Rec.709)" });
  expect(shown?.words).toBe("Shown through ACES 2.0 - SDR 100 nits (Rec.709) · sRGB - Display");
  expect(shown?.meaning).toContain("as an Output transform on this port would show it");
  expect(pictureShownThroughWords(drawn)?.words).toBe("Shown through the display's view");
});

test("a_picture_whose_display_view_the_runtime_refused_says_it_is_not_shown_through_it_in_the_runtimes_words", () => {
  const refused = displayViewRefusedWords({ display: "sRGB - Display", view: "Filmic" }, "open_viewer failed: the setup has no view `Filmic`", "stored_values");
  expect(refused.words).toBe("Not shown through Filmic · sRGB - Display");
  expect(refused.meaning).toBe("Studio shows this picture as stored since the runtime did not show it through the project's display and view: open_viewer failed: the setup has no view `Filmic`");
  expect(displayViewRefusedWords({ display: "sRGB - Display", view: "Filmic" }, "no view", "srgb_display_encoding").meaning).toContain("through the sRGB display encoding, not tone mapped, since");
});
