import { describe, expect, it } from "vitest";
import { presentProjectOcio, projectOcioChangeRefusalLead } from "./project_ocio_presentation";

const LISTING = {
  default_display: "sRGB - Display",
  default_view: "ACES 2.0 - SDR 100 nits (Rec.709)",
  colour_spaces: [
    { name: "ACEScg", category: "ACES", encoding: "scene-linear", aliases: [] },
    { name: "Raw", category: "Utility", encoding: "", aliases: [] },
  ],
  displays: [{ name: "sRGB - Display", views: ["ACES 2.0 - SDR 100 nits (Rec.709)"] }],
  looks: [{ name: "ACES 1.3 Reference Gamut Compression", process_space: "ACES2065-1" }],
};

describe("the project's OCIO config in Settings", () => {
  it("names a built-in config by its ocio:// name, as built into OpenColorIO, counting what it offers, with nothing to go back to", () => {
    expect(presentProjectOcio({ kind: "listed", listing: { ...LISTING, ocio: "ocio://studio-config-v5.0.0_aces-v2.1_ocio-v2.6" } })).toEqual({
      ocioName: "ocio://studio-config-v5.0.0_aces-v2.1_ocio-v2.6",
      description: "Built into OpenColorIO, with 2 colour spaces, 1 display and 1 look.",
      offersTheStudioConfig: false,
    });
  });

  it("names a config file by its path in the project, which the project may go back from", () => {
    expect(presentProjectOcio({ kind: "listed", listing: { ...LISTING, ocio: "colour/studio.ocio", looks: [] } })).toEqual({
      ocioName: "colour/studio.ocio",
      description: "A config file in the project, with 2 colour spaces, 1 display and 0 looks.",
      offersTheStudioConfig: true,
    });
  });

  it("offers going back to OCIO's ACES studio config from a config that does not list, and says it reads the config while it does", () => {
    expect(presentProjectOcio({ kind: "not_listed", because: "the OCIO setup colour/broken.ocio does not open" })).toEqual({ ocioName: null, description: null, offersTheStudioConfig: true });
    expect(presentProjectOcio({ kind: "reading" })).toEqual({ ocioName: null, description: "Reading the project's config…", offersTheStudioConfig: false });
  });

  it("leads a refused change with what was not done", () => {
    expect(projectOcioChangeRefusalLead("choosing_a_file")).toBe("The OCIO config wasn't changed:");
    expect(projectOcioChangeRefusalLead("going_back_to_the_studio_config")).toBe("The project didn't go back to OCIO's ACES studio config:");
  });
});
