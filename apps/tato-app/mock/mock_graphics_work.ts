// What the mock's graphics card did in each pass of a recording that counts it: a street of 1.2 million
// triangles drawn at 1920 by 1080, or smaller by its draw scale, then worked on by passes that compute.

import type { WorkOfAGraphicsPass } from "@tatolab/tato-app-view-sdk/studio_readings";

export const COUNTED_NOTHING: WorkOfAGraphicsPass = {
  draws: null,
  instances: null,
  picture_width: null,
  picture_height: null,
  vertices: null,
  vertex_shader_runs: null,
  triangles: null,
  triangles_after_clipping: null,
  pixel_shader_runs: null,
  pixel_shader_runs_for_each_pixel: null,
  dispatches: null,
  workgroups: null,
  compute_shader_runs: null,
  rays_traced: null,
  bytes_uploaded: null,
  triangles_built_for_rays: null,
  triangles_refitted_for_rays: null,
  instances_placed_for_rays: null,
  structure_triangles: null,
  structure_placings: null,
  structure_bytes: null,
  structure_boxes_around_a_point: null,
  structure_boxes_met_by_a_ray: null,
};

interface PassThatDraws {
  draws: number;
  triangles: number;
  /** How much of the triangles is in the picture. */
  shareInThePicture: number;
  /** How many times the pixel shader runs for each pixel. */
  runsForEachPixel: number;
  /** The width and height of the picture where the draw scale does not change it. */
  ofItsOwnSize?: number;
  bytesUploaded?: number;
}

const PASSES_THAT_DRAW: Record<string, PassThatDraws> = {
  "Shadow maps": { draws: 1_248, triangles: 3_612_480, shareInThePicture: 0.61, runsForEachPixel: 0, ofItsOwnSize: 2_048 },
  "Depth prepass": { draws: 412, triangles: 1_204_160, shareInThePicture: 0.44, runsForEachPixel: 0 },
  Opaque: { draws: 412, triangles: 1_204_160, shareInThePicture: 0.44, runsForEachPixel: 1.18, bytesUploaded: 3_145_728 },
  Transparents: { draws: 38, triangles: 21_504, shareInThePicture: 0.72, runsForEachPixel: 2.41 },
  "Tone map": { draws: 1, triangles: 1, shareInThePicture: 1, runsForEachPixel: 1 },
  Join: { draws: 2, triangles: 4, shareInThePicture: 1, runsForEachPixel: 1.35 },
};

/** How what the reflections trace rays through is made up. */
const STRUCTURE_OF_THE_STREET = { structure_triangles: 1_860_000, structure_placings: 412, structure_bytes: 118_400_000, structure_boxes_around_a_point: 2.84, structure_boxes_met_by_a_ray: 31.6 };

/** How many times each pass that computes goes over the picture. */
const PASSES_THAT_COMPUTE: Record<string, number> = { Reflections: 0.25, "Ambient occlusion": 0.5, Lighting: 1, Bloom: 1.33 };

/** What the card did in the pass `name` with the scene drawn at `drawScale`; `null` for one that is no pass. */
export function mockGraphicsWorkOf(name: string, drawScale: number): WorkOfAGraphicsPass | null {
  const [width, height] = [Math.round(1920 * drawScale), Math.round(1080 * drawScale)];
  const drawing = PASSES_THAT_DRAW[name];
  if (drawing !== undefined) {
    const { draws, triangles, shareInThePicture, runsForEachPixel, ofItsOwnSize, bytesUploaded } = drawing;
    const [itsWidth, itsHeight] = [ofItsOwnSize ?? width, ofItsOwnSize ?? height];
    return {
      ...COUNTED_NOTHING,
      draws,
      instances: draws,
      picture_width: itsWidth,
      picture_height: itsHeight,
      vertices: triangles * 3,
      vertex_shader_runs: Math.max(3, Math.round(triangles * 1.4)),
      triangles,
      triangles_after_clipping: Math.round(triangles * shareInThePicture),
      pixel_shader_runs: Math.round(itsWidth * itsHeight * runsForEachPixel),
      pixel_shader_runs_for_each_pixel: runsForEachPixel,
      bytes_uploaded: bytesUploaded ?? null,
    };
  }
  const timesOverThePicture = PASSES_THAT_COMPUTE[name];
  if (timesOverThePicture === undefined) return null;
  const workgroups = Math.ceil((width * height * timesOverThePicture) / 64);
  return { ...COUNTED_NOTHING, dispatches: name === "Bloom" ? 6 : 1, workgroups, compute_shader_runs: workgroups * 64, ...(name === "Reflections" ? { rays_traced: workgroups * 48, ...STRUCTURE_OF_THE_STREET } : {}) };
}

/** What `times` passes that each did `work` uploaded in all, which is all the mock's passes do now and then. */
export function mockGraphicsWorkInAll({ bytes_uploaded: bytes }: WorkOfAGraphicsPass, times: number): WorkOfAGraphicsPass {
  return { ...COUNTED_NOTHING, bytes_uploaded: bytes === null ? null : bytes * times };
}
