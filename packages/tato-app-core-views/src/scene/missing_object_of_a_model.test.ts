import { aGraphLink, aGraphNode, aGraphPort, aStreamGraph } from "@tatolab/tato-app-view-sdk/stream_graph_builders";
import type { ProjectAsset, StreamGraphNode } from "@tatolab/tato-app-view-sdk/studio_readings";
import { expect, test } from "vitest";
import { holdsAModelWhosePartMayBeMissing, missingObjectOfTheModel, missingObjectWords } from "./missing_object_of_a_model";

const GLASSES_ASSET = "7d1f6a3e-0c55-4c1b-9b8e-2f4a1d0e9c11";
const ASSETS: ProjectAsset[] = [
  { asset: GLASSES_ASSET, kind: "scene", path: "assets/glasses.usdz", content_sha256: "", content_byte_len: 1, import_settings: {}, preview: null, media_its_bytes_hold: null },
];
const NOT_IN_THE_FILE = "Model passes the scene on unchanged: /World/Face/Lens is not in glasses.usdz. Under /World/Face there is now: Lens_L, Lens_R, Frames.";

function theGlasses(contents = [
  { path: "/World", kind: "Xform", properties: {} },
  { path: "/World/Face", kind: "Xform", properties: {} },
  { path: "/World/Face/Lens_L", kind: "Mesh", properties: {} },
  { path: "/World/Face/Lens_R", kind: "Mesh", properties: {} },
  { path: "/World/Face/Frames", kind: "Mesh", properties: {} },
  { path: "/World/Face/Frames/Hinge", kind: "Mesh", properties: {} },
]): StreamGraphNode {
  const glasses = aGraphNode("glasses", { inputs: [aGraphPort("scene", { value: { asset: GLASSES_ASSET } })], outputs: [aGraphPort("stage")] });
  return { ...glasses, components: { ...glasses.components, contents } };
}

function aModel(name: string, part: string, notReady: string | null = NOT_IN_THE_FILE): StreamGraphNode {
  const model = aGraphNode(name, { inputs: [aGraphPort("scene"), aGraphPort("shape"), aGraphPort("part", { value: part })], outputs: [aGraphPort("stage")] });
  return { ...model, components: { ...model.components, not_ready_because: notReady } };
}

test("a Model driving a part its scene no longer holds names it, the file, and the objects now under its nearest parent", () => {
  const lens = aModel("lens", "/World/Face/Lens");
  const graph = aStreamGraph([theGlasses(), lens], [aGraphLink("1", ["glasses", "stage"], ["lens", "scene"])]);
  const missing = missingObjectOfTheModel(graph, lens, ASSETS);
  expect(missing).toMatchObject({
    part: "/World/Face/Lens",
    name: "Lens",
    file: "glasses.usdz",
    parent: "/World/Face",
    objectsThere: [
      { name: "Lens_L", path: "/World/Face/Lens_L" },
      { name: "Lens_R", path: "/World/Face/Lens_R" },
      { name: "Frames", path: "/World/Face/Frames" },
    ],
  });
  expect(missing?.holder.name).toBe("glasses");
  expect(missing === null ? null : missingObjectWords(missing)).toBe("Lens not found in glasses.usdz");
  expect(holdsAModelWhosePartMayBeMissing(graph)).toBe(true);
});

test("it looks past a Model earlier in the chain, climbs to the nearest parent held, and names the holder where the file is not listed", () => {
  const frames = aModel("frames", "/World/Face/Frames", null);
  const lens = aModel("lens", "/World/Gone/Deeper/Lens");
  const graph = aStreamGraph([theGlasses(), frames, lens], [aGraphLink("1", ["glasses", "stage"], ["frames", "scene"]), aGraphLink("2", ["frames", "stage"], ["lens", "scene"])]);
  expect(missingObjectOfTheModel(graph, lens, [])).toMatchObject({ file: "glasses", parent: "/World", objectsThere: [{ name: "Face", path: "/World/Face" }] });
});

test("nothing is missing for a Model at work, one driving no part, a part the scene holds, a scene not read yet, or an object a Model adds", () => {
  const link = aGraphLink("1", ["glasses", "stage"], ["lens", "scene"]);
  const atWork = aModel("lens", "/World/Face/Lens", null);
  expect(missingObjectOfTheModel(aStreamGraph([theGlasses(), atWork], [link]), atWork, ASSETS)).toBeNull();
  const addsAShape = aModel("lens", "");
  expect(missingObjectOfTheModel(aStreamGraph([theGlasses(), addsAShape], [link]), addsAShape, ASSETS)).toBeNull();
  const held = aModel("lens", "/World/Face/Lens_L", "waiting for its first scene");
  expect(missingObjectOfTheModel(aStreamGraph([theGlasses(), held], [link]), held, ASSETS)).toBeNull();
  const lens = aModel("lens", "/World/Face/Lens");
  expect(missingObjectOfTheModel(aStreamGraph([theGlasses([]), lens], [link]), lens, ASSETS)).toBeNull();
  expect(missingObjectOfTheModel(aStreamGraph([lens], []), lens, ASSETS)).toBeNull();
  const drivesAnAddedObject = aModel("lens", "/Added/frames");
  expect(missingObjectOfTheModel(aStreamGraph([theGlasses(), drivesAnAddedObject], [link]), drivesAnAddedObject, ASSETS)).toBeNull();
  expect(holdsAModelWhosePartMayBeMissing(aStreamGraph([theGlasses(), atWork], [link]))).toBe(false);
});
