// What the mock's recording that counted each mesh, and the numbers its shaders tell, counted over ten seconds.

import type { PerformanceRecordingMeshes, PerformanceRecordingShaderNumbers } from "@tatolab/tato-app-view-sdk/studio_readings";

const PASSES = 600;
const NODE = "Scene Render";

/** Each mesh: its name, pass, the instances and triangles drawn of it once, its part in the picture and the runs of the pixel shader for it. */
const MESHES: readonly (readonly [mesh: string | null, pass: string, instances: number, triangles: number, inThePicture: number, runs: number])[] = [
  ["/Street/Signs/Neon_Ramen/Tubes", "Opaque", 1, 86_400, 0, 0],
  ["/Street/Props/Bicycle", "Opaque", 4, 212_000, 0.52, 9_120],
  ["/Street/Cables", "Opaque", 1, 48_600, 0.71, 11_840],
  ["/Street/Props/Vending_Machine", "Opaque", 2, 31_200, 1, 148_300],
  ["/Street/Glass/Shopfront", "Transparents", 6, 9_984, 0.66, 402_700],
  ["/Street/Buildings/Facade_Left", "Opaque", 1, 18_240, 0.48, 611_900],
  ["/Street/Road", "Opaque", 1, 128, 0.9, 933_400],
  [null, "Transparents", 1, 11_520, 0.8, 1_204_000],
];

export const MOCK_MESHES_COUNTED: PerformanceRecordingMeshes = {
  meshes: MESHES.map(([mesh, pass, instances, triangles, inThePicture, runs]) => ({
    mesh,
    pass,
    node: NODE,
    counted_in_passes: PASSES,
    instances,
    triangles: triangles * PASSES,
    triangles_after_clipping: Math.round(triangles * inThePicture) * PASSES,
    pixel_shader_runs: runs * PASSES,
  })),
  more: false,
};

/** Each number: its name, its pass, and the average and the most told of it. */
const NUMBERS: readonly (readonly [number: string, pass: string, average: number, most: number])[] = [
  ["rect and disk lights to choose from", "Opaque", 57, 57],
  ["rect and disk lights, mirrored", "Opaque", 38.214, 114],
  ["rect and disk lights, scattered", "Opaque", 19.107, 41],
  ["rect and disk lights to choose from", "Transparents", 57, 57],
  ["rect and disk lights, mirrored", "Transparents", 21.6, 52],
  ["rect and disk lights, scattered", "Transparents", 0, 0],
];

export const MOCK_SHADER_NUMBERS_TOLD: PerformanceRecordingShaderNumbers = {
  numbers: NUMBERS.map(([number, pass, average, most]) => ({ number, pass, node: NODE, counted_in_passes: PASSES, told: 2_446_848 * PASSES, average, most })),
  more: false,
};
