import { expect, test } from "vitest";
import { pictureDescriptionWords, pictureShownThroughWords } from "./studio_readings.js";

test("a_picture_is_described_by_the_colour_space_it_names_then_8_bit_or_float", () => {
  expect(pictureDescriptionWords({ colour_space: { names: "a_colour_space", name: "ACEScg", encoding: "scene-linear" }, holds_8_bit_channels: false })).toBe("ACEScg · float");
  expect(pictureDescriptionWords({ colour_space: { names: "a_colour_space", name: "sRGB - Display", encoding: "sdr-video" }, holds_8_bit_channels: true })).toBe("sRGB - Display · 8-bit");
  expect(pictureDescriptionWords({ colour_space: { names: "no_colour_space" }, holds_8_bit_channels: true })).toBe("no colour space named · 8-bit");
  expect(pictureDescriptionWords({ colour_space: { names: "an_unknown_colour_space", id: 900 }, holds_8_bit_channels: null })).toBe("colour space 900, unknown to this Studio");
});

test("a_picture_says_it_is_shown_through_the_srgb_display_encoding_or_shown_as_stored_where_it_is_not_display_colour", () => {
  const linearRec709 = { names: "a_colour_space", name: "Linear Rec.709 (sRGB)", encoding: "scene-linear" } as const;
  expect(pictureShownThroughWords({ colour_space: linearRec709, shown_through: "srgb_display_encoding" })?.words).toBe("Shown through the sRGB display encoding");
  for (const [name, encoding] of [["ACEScg", "scene-linear"], ["ACEScct", "log"], ["Rec.2100-PQ - Display", "hdr-video"]] as const) {
    const shown = pictureShownThroughWords({ colour_space: { names: "a_colour_space", name, encoding }, shown_through: "stored_values" });
    expect(shown?.words).toBe("Shown as stored, not as display colour");
    expect(shown?.meaning).toContain(`${encoding} values`);
  }
  expect(pictureShownThroughWords({ colour_space: { names: "a_colour_space", name: "sRGB - Display", encoding: "sdr-video" }, shown_through: "stored_values" })).toBeNull();
  expect(pictureShownThroughWords({ colour_space: { names: "no_colour_space" }, shown_through: "stored_values" })).toBeNull();
});
