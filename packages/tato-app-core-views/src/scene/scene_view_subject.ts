// What a Scene view shows of a stream's graph: a node that draws an editor view, as Scene Render does, known by the
// ports it declares for it, and the chain of scene nodes whose scene runs into it: a Scene node, or a Model starting a
// scene, at its start, whose prims a pick selects and a gizmo edits, then each Model passing the scene on, whose object,
// added or driven, a pick selects the Model of.

import type { StreamGraph, StreamGraphNode, StudioSelection } from "@tatolab/tato-app-view-sdk/studio_readings";
import { linkedEndsOfThePort } from "../properties/properties_graph_edits";

/** The inputs a node that draws an editor view takes, and the output it draws it on. */
export const EDITOR_VIEW_INPUTS = { camera: "view_camera", width: "view_width", height: "view_height", pick: "pick_at", prim: "view_prim" } as const;
export const EDITOR_VIEW_OUTPUT = "editor_view";
/** The input a scene runs in by, on a node drawing an editor view and on each Model along the chain. */
const SCENE_INPUT = "scene";
/** The inputs of a Model: the shape it adds, and the part of the scene it drives in its place. */
export const MODEL_INPUTS = { shape: "shape", part: "part" } as const;
/** The prim the objects that Models add are placed under, each named for its Model. */
export const ADDED_PRIM = "/Added";

/** An object of the scene a Model along the chain owns: the prim of the shape it adds, or of the part it drives. */
export interface ObjectOfAModel {
  readonly path: string;
  readonly model: StreamGraphNode;
  readonly how: "added" | "driven";
}

export type SceneViewSubject =
  | { readonly kind: "no_editor_view" }
  | { readonly kind: "no_stage_linked"; readonly renderer: StreamGraphNode; readonly renderers: readonly StreamGraphNode[] }
  | {
      readonly kind: "scene";
      readonly renderer: StreamGraphNode;
      /** Every node of the graph drawing an editor view, in the graph's order, `renderer` among them. */
      readonly renderers: readonly StreamGraphNode[];
      /** The node at the start of the chain: the Scene node opening the scene file, or a Model starting the scene. */
      readonly scene: StreamGraphNode;
      /** The objects the chain's Models add or drive, in the chain's order. */
      readonly objects: readonly ObjectOfAModel[];
    };

/** The type of the node that adds a shape to the scene, or drives a part of it. */
export const MODEL_NODE_TYPE = "tatolab.scene.model:Model";

/** Whether `node` draws an editor view: it takes a view camera and a pick and has an editor view output. */
function drawsAnEditorView(node: StreamGraphNode): boolean {
  const inputs = new Set(node.ports.inputs.map((port) => port.name));
  return inputs.has(EDITOR_VIEW_INPUTS.camera) && inputs.has(EDITOR_VIEW_INPUTS.pick) && node.ports.outputs.some((port) => port.name === EDITOR_VIEW_OUTPUT);
}

/** The nodes whose scene runs into `renderer`, from the start of the chain to the node linked into it; none when nothing is linked. */
export function sceneChainInto(graph: Pick<StreamGraph, "nodes" | "links">, renderer: StreamGraphNode): StreamGraphNode[] {
  const chain: StreamGraphNode[] = [];
  let next = linkedEndsOfThePort(graph, renderer, "input", SCENE_INPUT)[0]?.node;
  // A chain that loops back on itself ends where it would come round again.
  while (next !== undefined && next !== renderer && !chain.includes(next)) {
    chain.unshift(next);
    next = linkedEndsOfThePort(graph, next, "input", SCENE_INPUT)[0]?.node;
  }
  return chain;
}

/** What `node`'s input `input` reads while unlinked. */
function valueOfTheInput(node: StreamGraphNode, input: string): unknown {
  return node.ports.inputs.find((port) => port.name === input)?.value ?? null;
}

/** Whether `node` is a Model, known by the inputs it takes, that is not reporting it passes the scene on unchanged, as one whose shape or part is missing does. */
function isAModelAtWork(node: StreamGraphNode): boolean {
  const inputs = new Set(node.ports.inputs.map((port) => port.name));
  return inputs.has(SCENE_INPUT) && inputs.has(MODEL_INPUTS.shape) && inputs.has(MODEL_INPUTS.part) && (node.components.not_ready_because ?? null) === null;
}

/** The part of the scene `node` drives, as a prim path from the root; `null` for a node driving none. */
export function partTheModelDrives(node: StreamGraphNode): string | null {
  const part = valueOfTheInput(node, MODEL_INPUTS.part);
  if (typeof part !== "string" || part.trim() === "") return null;
  return `/${part.trim().replace(/^\/+|\/+$/g, "")}`;
}

/** Whether `node` is a Model at work adding its shape: it picks a shape and drives no part of the scene in its place. */
function addsAShape(node: StreamGraphNode): boolean {
  return isAModelAtWork(node) && valueOfTheInput(node, MODEL_INPUTS.shape) !== null && partTheModelDrives(node) === null;
}

/** Whether `node` is a Model at work driving a part of the scene. */
function drivesAPart(node: StreamGraphNode): boolean {
  return isAModelAtWork(node) && partTheModelDrives(node) !== null;
}

/**
 * The name of the prim the object named `name` is added as, the `index`th added, as the scene names it: each character
 * but an ASCII letter or digit as `_`, `Object_<index>` for a name of none, `_` before a leading digit, and a number after
 * a name `taken` already holds.
 */
function addedPrimName(name: string, index: number, taken: Set<string>): string {
  let base = [...name].map((character) => (/^[A-Za-z0-9]$/.test(character) ? character : "_")).join("");
  if (/^_*$/.test(base)) base = `Object_${index}`;
  if (/^[0-9]/.test(base)) base = `_${base}`;
  let candidate = base;
  for (let suffix = 1; taken.has(candidate); suffix += 1) candidate = `${base}_${suffix}`;
  taken.add(candidate);
  return candidate;
}

/** The objects the Models of `chain` add, each at the prim the scene places it at, and the parts they drive, in the chain's order. */
function objectsOfTheChain(chain: readonly StreamGraphNode[]): ObjectOfAModel[] {
  const taken = new Set<string>();
  let addedSoFar = 0;
  return chain.flatMap((node): ObjectOfAModel[] => {
    if (addsAShape(node)) return [{ path: `${ADDED_PRIM}/${addedPrimName(node.name, addedSoFar++, taken)}`, model: node, how: "added" }];
    const part = drivesAPart(node) ? partTheModelDrives(node) : null;
    return part === null ? [] : [{ path: part, model: node, how: "driven" }];
  });
}

/** The Model whose object holds the prim at `path`, the one nearest it where one object holds another; `undefined` for a prim no Model owns. */
export function modelOfThePrim(objects: readonly ObjectOfAModel[], path: string): StreamGraphNode | undefined {
  const holding = objects.filter((object) => path === object.path || path.startsWith(`${object.path}/`));
  return holding.reduce<ObjectOfAModel | undefined>((nearest, object) => (nearest === undefined || object.path.length >= nearest.path.length ? object : nearest), undefined)?.model;
}

/** The Model driving the row at `path` of `node`, which holds the scene a chain of Models runs from; `undefined` for a row no Model drives. */
export function modelDrivingTheRow(graph: Pick<StreamGraph, "nodes" | "links">, node: StreamGraphNode, path: string): StreamGraphNode | undefined {
  return graph.nodes.filter(drivesAPart).find((model) => partTheModelDrives(model) === path && sceneChainInto(graph, model)[0] === node);
}

/**
 * The prim of `subject` that `selection` selects in the stream `stream`: a row of the node at the chain's start, or the
 * object a Model selected adds or drives; `null` for a selection of anything else.
 */
export function selectedPathOf(subject: Extract<SceneViewSubject, { kind: "scene" }>, selection: StudioSelection | null, stream: string): string | null {
  if (selection?.kind === "node_contents_row") return selection.stream === stream && selection.node === subject.scene.name ? selection.path : null;
  if (selection?.kind === "node") return selection.stream === stream && (selection.level ?? []).length === 0 ? (subject.objects.find((object) => object.model.name === selection.node)?.path ?? null) : null;
  return null;
}

/**
 * What the Scene view shows of `graph`: the node drawing an editor view whose id is `chosenRenderer`, or the first while
 * none is, with the chain of scene nodes whose scene runs into it.
 */
export function sceneViewSubjectOf(graph: Pick<StreamGraph, "nodes" | "links">, chosenRenderer: string | null = null): SceneViewSubject {
  const renderers = graph.nodes.filter(drawsAnEditorView);
  const renderer = renderers.find((each) => each.id === chosenRenderer) ?? renderers[0];
  if (renderer === undefined) return { kind: "no_editor_view" };
  const chain = sceneChainInto(graph, renderer);
  const scene = chain[0];
  return scene === undefined ? { kind: "no_stage_linked", renderer, renderers } : { kind: "scene", renderer, renderers, scene, objects: objectsOfTheChain(chain) };
}
