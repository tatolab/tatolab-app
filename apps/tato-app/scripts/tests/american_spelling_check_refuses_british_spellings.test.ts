import { describe, expect, it } from "vitest";
// @ts-expect-error -- a plain .mjs script with no type declarations
import { allowedSpellingsOf, britishSpellingsIn, isReadByThisCheck } from "../check_american_spelling.mjs";

const found = (text: string): Array<[string, string]> =>
  (britishSpellingsIn(text) as Array<{ asWritten: string; american: string }>).map(({ asWritten, american }) => [asWritten, american]);

describe("check_american_spelling", () => {
  it("finds a British spelling in each case and inside identifiers", () => {
    expect(found("const colourSpace = ColourPicker(HDR_COLOUR); recoloured")).toEqual([
      ["colour", "color"],
      ["Colour", "Color"],
      ["COLOUR", "COLOR"],
      ["colour", "color"],
    ]);
  });

  it("reports the longest spelling at a place, and an -ise ending after any prefix", () => {
    expect(found("catalogued, centred, deserialised")).toEqual([
      ["catalogued", "cataloged"],
      ["centred", "centered"],
      ["serialised", "serialized"],
    ]);
  });

  it("finds a whole-word spelling only as a word or identifier part", () => {
    expect(found("grey solid_grey HALO_GREY oneGrey")).toEqual([
      ["grey", "gray"],
      ["grey", "gray"],
      ["GREY", "GRAY"],
      ["Grey", "Gray"],
    ]);
    expect(found("a programmer analyses the greyhound")).toEqual([]);
  });

  it("passes letters whose case changes partway, American spelling and look-alike words", () => {
    expect(found("propertyRead color gray center license normalize canceled emphasis realistic organism")).toEqual([]);
  });

  it("passes names other people own", () => {
    expect(found('<div aria-labelledby="x"> if: ${{ !cancelled() }} ctx.createAnalyser()')).toEqual([]);
    expect(found('Annotated[float, FormerlyNamed("colour")]')).toEqual([]);
  });

  it("does not read third-party text", () => {
    for (const repositoryPath of ["node_modules/x/index.js", "package-lock.json", "CHANGELOG.md", "LICENSE"]) {
      expect(isReadByThisCheck(repositoryPath)).toBe(false);
    }
    expect(isReadByThisCheck("apps/tato-app/src/main/main.ts")).toBe(true);
  });

  it("reads the allowed spellings by file, and refuses a malformed line by its number", () => {
    const allowed = allowedSpellingsOf("# a comment\n\napps/a.json Colour # kept\n") as Set<string>;
    expect(allowed.has("apps/a.json colour")).toBe(true);
    expect(() => allowedSpellingsOf("one/path\n")).toThrow(":1:");
  });
});
