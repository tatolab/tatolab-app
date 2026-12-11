import { expect, test } from "vitest";
import { pictureDescriptionWords, pictureShownThroughWords } from "./studio_readings.js";

test("a_picture_is_described_by_the_colour_space_it_names_then_8_bit_or_float", () => {
  expect(pictureDescriptionWords({ colour_space: { names: "a_colour_space", name: "ACEScg", encoding: "scene-linear" }, holds_8_bit_channels: false })).toBe("ACEScg · float");
  expect(pictureDescriptionWords({ colour_space: { names: "a_colour_space", name: "sRGB - Display", encoding: "sdr-video" }, holds_8_bit_channels: true })).toBe("sRGB - Display · 8-bit");
  expect(pictureDescriptionWords({ colour_space: { names: "no_colour_space" }, holds_8_bit_channels: true })).toBe("no colour space named · 8-bit");
  expect(pictureDescriptionWords({ colour_space: { names: "an_unknown_colour_space", id: 900 }, holds_8_bit_channels: null })).toBe("colour space 900, unknown to this Studio");
});

test("only_a_picture_shown_through_the_srgb_display_encoding_says_how_it_is_shown", () => {
  expect(pictureShownThroughWords("stored_values")).toBeNull();
  expect(pictureShownThroughWords("srgb_display_encoding")?.words).toBe("Shown through the sRGB display encoding");
});
