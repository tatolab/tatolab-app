import type { ListColourSpacesToolResult } from "../../shared/tatolab_backend_contract";

/** The scheme OpenColorIO names its built-in configs by, as `ocio://studio-config-v5.0.0_aces-v2.1_ocio-v2.6`. */
const BUILT_IN_OCIO_SCHEME = "ocio://";

/** The open project's OCIO config as Settings reads it: being read, what the runtime lists of it, or why it was not listed. */
export type ProjectOcioReading = { kind: "reading" } | { kind: "listed"; listing: ListColourSpacesToolResult } | { kind: "not_listed"; because: string };

/** A change of the project's OCIO config Settings asks for: a config file chosen and named, or OCIO's ACES studio config again. */
export type ProjectOcioChange = "choosing_a_file" | "going_back_to_the_studio_config";

/** How Settings shows the OCIO config a project takes its colour from. */
export interface ProjectOcioPresentation {
  /** The config by the name the runtime gives it, an `ocio://` name or a file's path inside the project; `null` while it is not listed. */
  ocioName: string | null;
  /** What is said under the name: where the config comes from and what it offers, or that it is being read; `null` for a config not listed, whose refusal says why. */
  description: string | null;
  /** Whether Settings offers going back to OCIO's ACES studio config: for a config file of the project, and for a config that does not list, which a built-in one never fails to. */
  offersTheStudioConfig: boolean;
}

/** `count` of `noun`, its plural made by adding an s. */
function countOf(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

/** The project's OCIO config as Settings shows it, read as `reading`. */
export function presentProjectOcio(reading: ProjectOcioReading): ProjectOcioPresentation {
  switch (reading.kind) {
    case "reading":
      return { ocioName: null, description: "Reading the project's config…", offersTheStudioConfig: false };
    case "not_listed":
      return { ocioName: null, description: null, offersTheStudioConfig: true };
    case "listed": {
      const { ocio, colour_spaces, displays, looks } = reading.listing;
      const isBuiltIn = ocio.startsWith(BUILT_IN_OCIO_SCHEME);
      const offers = `${countOf(colour_spaces.length, "colour space")}, ${countOf(displays.length, "display")} and ${countOf(looks.length, "look")}`;
      return { ocioName: ocio, description: `${isBuiltIn ? "Built into OpenColorIO" : "A config file in the project"}, with ${offers}.`, offersTheStudioConfig: !isBuiltIn };
    }
  }
}

/** The lead of the line saying why `change` was refused. */
export function projectOcioChangeRefusalLead(change: ProjectOcioChange): string {
  return change === "choosing_a_file" ? "The OCIO config wasn't changed:" : "The project didn't go back to OCIO's ACES studio config:";
}
