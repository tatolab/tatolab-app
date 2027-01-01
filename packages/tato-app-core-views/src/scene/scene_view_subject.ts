// What a Scene view shows of a comp's graph: a node that draws an editor view, as Scene Render does, known by the
// ports it declares for it, and the chain of scene nodes whose scene runs into it: a Scene node, or a Model starting a
// scene, at its start, whose prims a pick selects and a gizmo edits, then each node passing the scene on, whose object,
// added or driven, a pick selects the node of. Which prim is which node's is the drawing node's to say, in its report.

import type { CompGraph, CompGraphNode, StudioSelection } from "@tatolab/tato-app-view-sdk/studio_readings";
import { linkedEndsOfThePort } from "../properties/properties_graph_edits";
import { editorViewReportedBy, type PrimIsItsNodes } from "./editor_view_report";

/** The inputs a node that draws an editor view takes, and the output it draws it on. */
export const EDITOR_VIEW_INPUTS = { camera: "view_camera", field_of_view: "view_field_of_view", width: "view_width", height: "view_height", pick: "pick_at", prim: "view_prim", copy: "view_copy" } as const;
/** The inputs choosing what a node draws into the scene of its editor view; a scene package from before it could draw them takes none. */
export const DRAWN_IN_THE_SCENE_INPUTS = { ground_grid: "view_ground_grid", outlines: "view_outlines", through_camera: "view_through_camera", pixels_per_point: "view_pixels_per_point" } as const;
/** The input naming, by its path, the scene's camera a Scene Render's own picture is seen through. */
export const LOOKED_THROUGH_INPUT = "camera";
export const EDITOR_VIEW_OUTPUT = "editor_view";
/** The output a Scene Render draws what its own camera sees on. */
export const RENDERED_OUTPUT = "render";
/** The input a scene runs in by, on a node drawing an editor view and on each node along the chain. */
const SCENE_INPUT = "scene";
/** The inputs of a Model: the shape it adds, and the part of the scene it drives in its place. */
export const MODEL_INPUTS = { shape: "shape", part: "part", place_at: "place_at" } as const;
/** The prim the objects that Models add are placed under, each named for its Model. */
export const ADDED_PRIM = "/Added";

/** An object of the scene a node along the chain owns, such as the shape a Model adds or the part of the scene it drives. */
export interface ObjectOfANode {
  readonly path: string;
  readonly node: CompGraphNode;
  readonly is_its: PrimIsItsNodes;
}

export type SceneViewSubject =
  | { readonly kind: "no_editor_view" }
  | { readonly kind: "no_stage_linked"; readonly renderer: CompGraphNode; readonly renderers: readonly CompGraphNode[] }
  | {
      readonly kind: "scene";
      readonly renderer: CompGraphNode;
      /** Every node of the graph drawing an editor view, in the graph's order, `renderer` among them. */
      readonly renderers: readonly CompGraphNode[];
      /** The node at the start of the chain: the Scene node opening the scene file, or a Model starting the scene. */
      readonly scene: CompGraphNode;
      /** The objects the chain's nodes add or drive, as `renderer` reports them; none until it has drawn an editor view. */
      readonly objects: readonly ObjectOfANode[];
    };

/** The type of the node that adds a shape to the scene, or drives a part of it. */
export const MODEL_NODE_TYPE = "tatolab.scene.model:Model";

/** Whether `node` draws an editor view: it takes a view camera and a pick and has an editor view output. */
function drawsAnEditorView(node: CompGraphNode): boolean {
  const inputs = new Set(node.ports.inputs.map((port) => port.name));
  return inputs.has(EDITOR_VIEW_INPUTS.camera) && inputs.has(EDITOR_VIEW_INPUTS.pick) && node.ports.outputs.some((port) => port.name === EDITOR_VIEW_OUTPUT);
}

/** Whether `renderer` draws the ground grid and the outlines of lights and cameras into the scene itself. */
export function drawsTheGridAndOutlines(renderer: CompGraphNode): boolean {
  const inputs = new Set(renderer.ports.inputs.map((port) => port.name));
  return Object.values(DRAWN_IN_THE_SCENE_INPUTS).every((input) => inputs.has(input));
}

/** Whether `renderer` has an output of what its own camera sees. */
export function hasARenderedPicture(renderer: CompGraphNode): boolean {
  return renderer.ports.outputs.some((port) => port.name === RENDERED_OUTPUT);
}

/** The nodes whose scene runs into `renderer`, from the start of the chain to the node linked into it; none when nothing is linked. */
export function sceneChainInto(graph: Pick<CompGraph, "nodes" | "links">, renderer: CompGraphNode): CompGraphNode[] {
  const chain: CompGraphNode[] = [];
  let next = linkedEndsOfThePort(graph, renderer, "input", SCENE_INPUT)[0]?.node;
  // A chain that loops back on itself ends where it would come round again.
  while (next !== undefined && next !== renderer && !chain.includes(next)) {
    chain.unshift(next);
    next = linkedEndsOfThePort(graph, next, "input", SCENE_INPUT)[0]?.node;
  }
  return chain;
}

/** What `node`'s input `input` reads while unlinked. */
function valueOfTheInput(node: CompGraphNode, input: string): unknown {
  return node.ports.inputs.find((port) => port.name === input)?.value ?? null;
}

/** Whether `node` is a Model, known by the inputs it takes, that is not reporting it passes the scene on unchanged, as one whose shape or part is missing does. */
function isAModelAtWork(node: CompGraphNode): boolean {
  const inputs = new Set(node.ports.inputs.map((port) => port.name));
  return inputs.has(SCENE_INPUT) && inputs.has(MODEL_INPUTS.shape) && inputs.has(MODEL_INPUTS.part) && (node.components.not_ready_because ?? null) === null;
}

/** The part of the scene `node` drives, as a prim path from the root; `null` for a node driving none. */
export function partTheModelDrives(node: CompGraphNode): string | null {
  const part = valueOfTheInput(node, MODEL_INPUTS.part);
  if (typeof part !== "string" || part.trim() === "") return null;
  return `/${part.trim().replace(/^\/+|\/+$/g, "")}`;
}

/** Whether `node` is a Model at work driving a part of the scene. */
function drivesAPart(node: CompGraphNode): boolean {
  return isAModelAtWork(node) && partTheModelDrives(node) !== null;
}

/** The objects the nodes of `chain` add or drive, as `renderer` reports each beside its node's id. */
function objectsOfTheChain(chain: readonly CompGraphNode[], renderer: CompGraphNode): ObjectOfANode[] {
  return (editorViewReportedBy(renderer)?.nodes ?? []).flatMap((prim): ObjectOfANode[] => {
    const node = chain.find((each) => each.id === prim.node_id);
    return node === undefined ? [] : [{ path: prim.path, node, is_its: prim.is_its }];
  });
}

/** The node whose object holds the prim at `path`, the one nearest it where one object holds another; `undefined` for a prim no node owns. */
export function nodeOfThePrim(objects: readonly ObjectOfANode[], path: string): CompGraphNode | undefined {
  const holding = objects.filter((object) => path === object.path || path.startsWith(`${object.path}/`));
  return holding.reduce<ObjectOfANode | undefined>((nearest, object) => (nearest === undefined || object.path.length >= nearest.path.length ? object : nearest), undefined)?.node;
}

/** The Model driving the row at `path` of `node`, which holds the scene a chain of Models runs from; `undefined` for a row no Model drives. */
export function modelDrivingTheRow(graph: Pick<CompGraph, "nodes" | "links">, node: CompGraphNode, path: string): CompGraphNode | undefined {
  return graph.nodes.filter(drivesAPart).find((model) => partTheModelDrives(model) === path && sceneChainInto(graph, model)[0] === node);
}

/**
 * The prim of `subject` that `selection` selects in the project `project`: a row of the node at the chain's start, or the
 * object a node selected adds or drives; `null` for a selection of anything else.
 */
export function selectedPathOf(subject: Extract<SceneViewSubject, { kind: "scene" }>, selection: StudioSelection | null, compId: string): string | null {
  if (selection?.kind === "node_contents_row") return selection.comp === compId && selection.node === subject.scene.name ? selection.path : null;
  if (selection?.kind === "node") return selection.comp === compId && (selection.level ?? []).length === 0 ? (subject.objects.find((object) => object.node.name === selection.node)?.path ?? null) : null;
  return null;
}

/**
 * What the Scene view shows of `graph`: the node drawing an editor view whose id is `chosenRenderer`, or the first while
 * none is, with the chain of scene nodes whose scene runs into it.
 */
export function sceneViewSubjectOf(graph: Pick<CompGraph, "nodes" | "links">, chosenRenderer: string | null = null): SceneViewSubject {
  const renderers = graph.nodes.filter(drawsAnEditorView);
  const renderer = renderers.find((each) => each.id === chosenRenderer) ?? renderers[0];
  if (renderer === undefined) return { kind: "no_editor_view" };
  const chain = sceneChainInto(graph, renderer);
  const scene = chain[0];
  return scene === undefined ? { kind: "no_stage_linked", renderer, renderers } : { kind: "scene", renderer, renderers, scene, objects: objectsOfTheChain(chain, renderer) };
}
