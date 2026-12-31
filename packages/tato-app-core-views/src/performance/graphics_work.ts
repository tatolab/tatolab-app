// What the graphics card did in a pass, as a person reads it: each count with its heading and words.

import type { WorkOfAGraphicsPass } from "@tatolab/tato-app-view-sdk/studio_readings";
import { byteLengthInWords } from "../shared/byte_length_words";
import { countWords } from "./timeline/recorded_words";

/** One count of what the graphics card did in a pass. */
export interface CountOfGraphicsWork {
  heading: string;
  /** What the heading leaves unsaid. */
  explanation: string;
  /** The unit a spreadsheet is told the figure is in; empty for a count. */
  unit: string;
  /** Whether a recording that counts none of the graphics card's work has it too. */
  isInEveryRecording?: boolean;
  /** `null` for a pass without it. */
  figure: (work: WorkOfAGraphicsPass) => number | null;
  /** A figure, or the difference of two, in words. */
  words: (figure: number) => string;
  /** What `work` has of it in words, where that says more than its figure does. */
  statedOf?: (work: WorkOfAGraphicsPass) => string;
}

const twoDecimals = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function pixelsOfThePicture({ picture_width: width, picture_height: height }: WorkOfAGraphicsPass): number | null {
  return width === null || height === null ? null : width * height;
}

function shaderRunsForEachPixel(work: WorkOfAGraphicsPass): number | null {
  const pixels = pixelsOfThePicture(work);
  return work.pixel_shader_runs === null || pixels === null || pixels === 0 ? null : work.pixel_shader_runs / pixels;
}

/** Every count of what the graphics card did in a pass, in the order they are shown. */
export const COUNTS_OF_GRAPHICS_WORK: readonly CountOfGraphicsWork[] = [
  {
    heading: "Picture",
    explanation: "The size of the picture it drew into, in pixels",
    unit: "pixels",
    figure: pixelsOfThePicture,
    words: (pixels) => `${countWords(pixels)} px`,
    statedOf: ({ picture_width: width, picture_height: height }) => `${width ?? 0} × ${height ?? 0}`,
  },
  { heading: "Draws", explanation: "How many draws it made", unit: "", figure: (work) => work.draws, words: countWords },
  { heading: "Instances", explanation: "How many instances its draws drew in all", unit: "", figure: (work) => work.instances, words: countWords },
  { heading: "Vertices", explanation: "How many vertices its draws were made of, one drawn twice counted twice", unit: "", figure: (work) => work.vertices, words: countWords },
  { heading: "Triangles", explanation: "How many triangles, lines or points it drew", unit: "", figure: (work) => work.triangles, words: countWords },
  { heading: "After clipping", explanation: "How many triangles were left once those outside the picture were dropped and those across its edge cut, which can make several of one", unit: "", figure: (work) => work.triangles_after_clipping, words: countWords },
  { heading: "Pixel runs", explanation: "How many times the pixel shader ran", unit: "", figure: (work) => work.pixel_shader_runs, words: countWords },
  { heading: "Runs per pixel", explanation: "The runs of the pixel shader over the pixels of the picture", unit: "", figure: shaderRunsForEachPixel, words: (runs) => twoDecimals.format(runs) },
  { heading: "Dispatches", explanation: "How many dispatches it made", unit: "", figure: (work) => work.dispatches, words: countWords },
  { heading: "Workgroups", explanation: "How many workgroups its dispatches were of in all", unit: "", figure: (work) => work.workgroups, words: countWords },
  { heading: "Compute runs", explanation: "How many times the compute shader ran", unit: "", figure: (work) => work.compute_shader_runs, words: countWords },
  { heading: "Rays traced", explanation: "How many rays its compute shader traced", unit: "", figure: (work) => work.rays_traced, words: countWords },
  { heading: "Uploaded", explanation: "How much it copied from the processor's memory into the card's own", unit: "bytes", isInEveryRecording: true, figure: (work) => work.bytes_uploaded, words: byteLengthInWords },
  { heading: "Built for rays", explanation: "How many triangles it built, from nothing, the structures of that rays are traced through", unit: "", isInEveryRecording: true, figure: (work) => work.triangles_built_for_rays, words: countWords },
  { heading: "Refitted for rays", explanation: "How many triangles it moved in the structures rays are traced through, which costs less than building them", unit: "", isInEveryRecording: true, figure: (work) => work.triangles_refitted_for_rays, words: countWords },
  { heading: "Placed for rays", explanation: "How many copies of meshes it placed in the scenes rays are traced through", unit: "", isInEveryRecording: true, figure: (work) => work.instances_placed_for_rays, words: countWords },
];

/** Which of a pass's ticks a compared count is the middle one of: a tick without any is left out. */
export const MEDIAN_OF_THE_TICKS_WITH_ANY = "median of the ticks that had any";

/** The counts any of `works` has. */
export function countsAnyOfThemHas(works: readonly (WorkOfAGraphicsPass | null)[]): CountOfGraphicsWork[] {
  return COUNTS_OF_GRAPHICS_WORK.filter(({ figure }) => works.some((work) => work !== null && figure(work) !== null));
}

/** What `work` has of `count` in words; `null` for a pass without it. */
export function wordsOfTheCount({ figure, words, statedOf }: CountOfGraphicsWork, work: WorkOfAGraphicsPass | null): string | null {
  const counted = work === null ? null : figure(work);
  if (work === null || counted === null) return null;
  return statedOf === undefined ? words(counted) : statedOf(work);
}
