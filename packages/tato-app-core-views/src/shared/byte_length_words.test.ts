import { expect, test } from "vitest";
import { byteLengthInWords } from "./byte_length_words";

test("a size reads in the unit that suits it, a megabyte being 1,000,000 bytes", () => {
  expect([1, 75, 11_194, 39_845_888, 2_621_440_000].map(byteLengthInWords)).toEqual(["1 byte", "75 bytes", "11 KB", "40 MB", "2.6 GB"]);
});
