import { expect, test } from "vitest";
import { howTheRowShowsTheWire } from "./value_the_wire_carries";

test("a wired input's row shows a Texture as a picture, a Float or an Integer as its number, and nothing else", () => {
  expect(howTheRowShowsTheWire({ type: "texture" })).toBe("picture");
  expect(howTheRowShowsTheWire({ type: "float" })).toBe("number");
  expect(howTheRowShowsTheWire({ type: "integer" })).toBe("number");
  expect(howTheRowShowsTheWire({ type: "boolean" })).toBeNull();
  expect(howTheRowShowsTheWire(null)).toBeNull();
});
