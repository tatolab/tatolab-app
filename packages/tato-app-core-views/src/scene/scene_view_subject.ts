// What a Scene view shows of a stream's graph: a node that draws an editor view, as Scene Render does, known by the
// ports it declares for it, and the chain of scene nodes whose scene runs into it: a Scene node, or a Model starting a
// scene, at its start, whose prims a pick selects and a gizmo edits, then each Model passing the scene on, whose added
// object a pick selects the Model of.

import type { StreamGraph, StreamGraphNode, StudioSelection } from "@tatolab/tato-app-view-sdk/studio_readings";
import { linkedEndsOfThePort } from "../properties/properties_graph_edits";

/** The inputs a node that draws an editor view takes, and the output it draws it on. */
export const EDITOR_VIEW_INPUTS = { camera: "view_camera", width: "view_width", height: "view_height", pick: "pick_at", prim: "view_prim" } as const;
export const EDITOR_VIEW_OUTPUT = "editor_view";
/** The input a scene runs in by, on a node drawing an editor view and on each Model along the chain. */
const SCENE_INPUT = "scene";
/** The inputs of a Model: the shape it adds, and the part of the scene it drives in its place. */
const MODEL_INPUTS = { shape: "shape", part: "part" } as const;
/** The prim the objects that Models add are placed under, each named for its Model. */
const ADDED_PRIM = "/Added";

/** An object a Model along the chain adds to the scene: the prim it is drawn as, and the Model. */
export interface AddedObjectOfTheChain {
  readonly path: string;
  readonly model: StreamGraphNode;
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
      /** The objects the chain's Models add, in the order they are added. */
      readonly added: readonly AddedObjectOfTheChain[];
    };

/** Whether `node` draws an editor view: it takes a view camera and a pick and has an editor view output. */
function drawsAnEditorView(node: StreamGraphNode): boolean {
  const inputs = new Set(node.ports.inputs.map((port) => port.name));
  return inputs.has(EDITOR_VIEW_INPUTS.camera) && inputs.has(EDITOR_VIEW_INPUTS.pick) && node.ports.outputs.some((port) => port.name === EDITOR_VIEW_OUTPUT);
}

/** The nodes whose scene runs into `renderer`, from the start of the chain to the node linked into it; none when nothing is linked. */
function sceneChainInto(graph: Pick<StreamGraph, "nodes" | "links">, renderer: StreamGraphNode): StreamGraphNode[] {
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

/**
 * Whether `node` is a Model adding its shape: it picks a shape, drives no part of the scene in its place, and is not
 * reporting that it passes the scene on unchanged, as one whose shape is missing does.
 */
function addsAShape(node: StreamGraphNode): boolean {
  const inputs = new Set(node.ports.inputs.map((port) => port.name));
  if (!inputs.has(SCENE_INPUT) || !inputs.has(MODEL_INPUTS.shape)) return false;
  if ((node.components.not_ready_because ?? null) !== null) return false;
  const part = valueOfTheInput(node, MODEL_INPUTS.part);
  return valueOfTheInput(node, MODEL_INPUTS.shape) !== null && (typeof part !== "string" || part.trim() === "");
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

/** The objects the Models of `chain` add, each at the prim the scene places it at. */
function addedObjectsOfTheChain(chain: readonly StreamGraphNode[]): AddedObjectOfTheChain[] {
  const taken = new Set<string>();
  return chain.filter(addsAShape).map((model, index) => ({ path: `${ADDED_PRIM}/${addedPrimName(model.name, index, taken)}`, model }));
}

/** The Model whose added object holds the prim at `path`, `undefined` for a prim of the scene's own. */
export function modelAddingThePrim(added: readonly AddedObjectOfTheChain[], path: string): StreamGraphNode | undefined {
  return added.find((object) => path === object.path || path.startsWith(`${object.path}/`))?.model;
}

/**
 * The prim of `subject` that `selection` selects in the stream `stream`: a row of the node at the chain's start, or the
 * object a Model selected adds; `null` for a selection of anything else.
 */
export function selectedPathOf(subject: Extract<SceneViewSubject, { kind: "scene" }>, selection: StudioSelection | null, stream: string): string | null {
  if (selection?.kind === "node_contents_row") return selection.stream === stream && selection.node === subject.scene.name ? selection.path : null;
  if (selection?.kind === "node") return selection.stream === stream && (selection.level ?? []).length === 0 ? (subject.added.find((object) => object.model.name === selection.node)?.path ?? null) : null;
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
  return scene === undefined ? { kind: "no_stage_linked", renderer, renderers } : { kind: "scene", renderer, renderers, scene, added: addedObjectsOfTheChain(chain) };
}
