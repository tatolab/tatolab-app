import { aCompGraph, aGraphLink, aGraphNode, aGraphPort } from "@tatolab/tato-app-view-sdk/comp_graph_builders";
import type { CompGraph, CompGraphNode } from "@tatolab/tato-app-view-sdk/studio_readings";
import { describe, expect, it } from "vitest";
import { materialInputTakingAPicture, nodesReadingPicturesIntoItsMaterials, pictureOutputsOf, picturesDriving, picturesTakenOutEdits, pictureWiredEdits } from "./pictures_wired_into_a_material";
import { primPropertiesListed } from "./prim_properties_listed";

const SCREEN = { material: "/Set/Looks/Screen", input: "emissiveColor" };
const PARQUET_COLOR = { material: "/Set/Looks/Parquet", input: "color:file" };
const TEXTURE = { type: "texture" } as const;

const CONTENTS: NonNullable<CompGraphNode["components"]["contents"]> = [
  { path: "/Set/Screen", kind: "Mesh", properties: { translate: [0, 1, 0], emissiveColor: [0, 0, 0], roughness: 0.5, normal: { texture: "n.png" } }, also_shows: "/Set/Looks/Screen" },
  { path: "/Set/Floor", kind: "Mesh", properties: { diffuseColor: [1, 1, 1] }, also_shows: "/Set/Looks/Parquet" },
  { path: "/Set/Looks/Screen", kind: "Material", properties: {} },
  {
    path: "/Set/Looks/Parquet",
    kind: "Material",
    properties: { "color:file": { texture: "parquet.jpg" }, "surface:coat_color": [1, 1, 1] },
    described: { "color:file": { label: "File", kind: "image", default: null }, "surface:coat_color": { label: "Coat Color", kind: "color", default: [1, 1, 1] } },
  },
];

/** The inputs of the element `slot` of `material_pictures`, naming `named`. */
function pictureElement(slot: number, named: { material: string; input: string }) {
  const port = (pin: string, value?: string) => aGraphPort(`material_pictures.${slot}.${pin}`, { pin_group_slot: { group: "material_pictures", slot, pin }, ...(value === undefined ? {} : { value }) });
  return [port("picture"), port("material", named.material), port("input", named.input)];
}

/** A Scene drawn by `render`, holding `elements` in its `material_pictures`, each fed by the camera, and by `plain`, which reads no pictures. */
function theSet(elements: readonly { material: string; input: string }[]): { graph: CompGraph; scene: CompGraphNode; readers: CompGraphNode[] } {
  const set = aGraphNode("set", { outputs: [aGraphPort("stage")] });
  const scene = { ...set, components: { ...set.components, contents: CONTENTS } };
  const camera = aGraphNode("camera", { outputs: [aGraphPort("video", { pin_type: TEXTURE, flow: "stream" }), aGraphPort("frame_count", { pin_type: { type: "integer" }, flow: "stream" })] });
  const render = aGraphNode("render", {
    inputs: [aGraphPort("scene"), aGraphPort("material_pictures", { counts_the_pin_group: "material_pictures", value: elements.length }), ...elements.flatMap((named, slot) => pictureElement(slot, named))],
    outputs: [aGraphPort("picture", { pin_type: TEXTURE, flow: "stream" })],
  });
  const plain = aGraphNode("plain", { inputs: [aGraphPort("scene")] });
  const graph = aCompGraph(
    [scene, camera, render, plain],
    [
      aGraphLink("set-render", ["set", "stage"], ["render", "scene"]),
      aGraphLink("set-plain", ["set", "stage"], ["plain", "scene"]),
      ...elements.map((_, slot) => aGraphLink(`camera-${slot}`, ["camera", "video"], ["render", `material_pictures.${slot}.picture`])),
    ],
  );
  return { graph, scene, readers: nodesReadingPicturesIntoItsMaterials(graph, scene) };
}

describe("a picture wired into a material", () => {
  it("goes into a Preview Surface's colors and textures by the material the object is drawn with, and into a document's images, never a pose or a number", () => {
    const { graph, scene } = theSet([]);
    const taking = (path: string) => primPropertiesListed(graph, scene, path).flatMap((listed) => materialInputTakingAPicture(scene, listed) ?? []);
    expect(taking("/Set/Screen")).toEqual([SCREEN, { material: "/Set/Looks/Screen", input: "normal" }]);
    expect(taking("/Set/Floor")).toEqual([PARQUET_COLOR]);
  });

  it("is read by the nodes drawing the scene that take pictures, from every picture output but their own", () => {
    const { graph, scene, readers } = theSet([]);
    expect(readers.map(({ name }) => name)).toEqual(["render"]);
    expect(pictureOutputsOf(graph, readers).map(({ node, port }) => `${node.name}.${port}`)).toEqual(["camera.video"]);
    expect(nodesReadingPicturesIntoItsMaterials(graph, { ...scene })).toEqual([]);
  });

  it("is wired as an element added after the last, naming the material's input", () => {
    const { graph, readers } = theSet([PARQUET_COLOR]);
    const [camera] = pictureOutputsOf(graph, readers);
    if (camera === undefined) return expect.unreachable("no picture output");
    expect(pictureWiredEdits(graph, "comp", readers, SCREEN, camera)).toEqual([
      { operation: "edit_pin_group", comp: "comp", node: "render", group: "material_pictures", edit: { kind: "add" } },
      { operation: "set_node_input_value", comp: "comp", node: "render", input: "material_pictures.1.material", value: "/Set/Looks/Screen" },
      { operation: "set_node_input_value", comp: "comp", node: "render", input: "material_pictures.1.input", value: "emissiveColor" },
      { operation: "connect", comp: "comp", source: { node: "camera", port: "video" }, target: { node: "render", port: "material_pictures.1.picture" } },
    ]);
  });

  it("is wired into the element already naming the input, whose own wire was taken out on the canvas", () => {
    const { graph, readers } = theSet([PARQUET_COLOR, SCREEN]);
    const unwired = { ...graph, links: graph.links.filter(({ id }) => id !== "camera-1") };
    const [camera] = pictureOutputsOf(unwired, readers);
    if (camera === undefined) return expect.unreachable("no picture output");
    expect(picturesDriving(unwired, readers, SCREEN)).toEqual([]);
    expect(pictureWiredEdits(unwired, "comp", readers, SCREEN, camera)).toEqual([{ operation: "connect", comp: "comp", source: { node: "camera", port: "video" }, target: { node: "render", port: "material_pictures.1.picture" } }]);
  });

  it("names what drives the input once, and is taken out with every element naming it, the last first", () => {
    const { graph, readers } = theSet([SCREEN, PARQUET_COLOR, SCREEN]);
    expect(picturesDriving(graph, readers, SCREEN).map(({ node, port }) => `${node.name}.${port}`)).toEqual(["camera.video"]);
    expect(picturesTakenOutEdits(graph, "comp", readers, SCREEN).map((edit) => (edit.operation === "edit_pin_group" ? edit.edit : null))).toEqual([
      { kind: "remove", element: 2 },
      { kind: "remove", element: 0 },
    ]);
  });
});
