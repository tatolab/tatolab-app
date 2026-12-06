// What a Scene view shows of a stream's graph: the node that draws an editor view, as Scene Render does,
// known by the ports it declares for it, and the Scene node whose stage is linked into it, whose prims a pick
// selects and a gizmo edits.

import type { StreamGraph, StreamGraphNode } from "@tatolab/tato-app-view-sdk/studio_readings";

/** The inputs a node that draws an editor view takes, and the output it draws it on. */
export const EDITOR_VIEW_INPUTS = { camera: "view_camera", width: "view_width", height: "view_height", pick: "pick_at", prim: "view_prim" } as const;
export const EDITOR_VIEW_OUTPUT = "editor_view";
/** The input of a node drawing an editor view that a Scene node's stage is linked into. */
const STAGE_INPUT = "scene";

export type SceneViewSubject =
  | { readonly kind: "no_editor_view" }
  | { readonly kind: "no_stage_linked"; readonly renderer: StreamGraphNode }
  | { readonly kind: "scene"; readonly renderer: StreamGraphNode; readonly scene: StreamGraphNode };

/** Whether `node` draws an editor view: it takes a view camera and a pick and has an editor view output. */
function drawsAnEditorView(node: StreamGraphNode): boolean {
  const inputs = new Set(node.ports.inputs.map((port) => port.name));
  return inputs.has(EDITOR_VIEW_INPUTS.camera) && inputs.has(EDITOR_VIEW_INPUTS.pick) && node.ports.outputs.some((port) => port.name === EDITOR_VIEW_OUTPUT);
}

/** What the Scene view shows of `graph`: the first node drawing an editor view, with the node whose stage is linked into it. */
export function sceneViewSubjectOf(graph: Pick<StreamGraph, "nodes" | "links">): SceneViewSubject {
  const renderer = graph.nodes.find(drawsAnEditorView);
  if (renderer === undefined) return { kind: "no_editor_view" };
  const stageLink = graph.links.find((link) => link.target.node === renderer.id && link.target.port === STAGE_INPUT);
  const scene = stageLink === undefined ? undefined : graph.nodes.find((node) => node.id === stageLink.source.node);
  return scene === undefined ? { kind: "no_stage_linked", renderer } : { kind: "scene", renderer, scene };
}
