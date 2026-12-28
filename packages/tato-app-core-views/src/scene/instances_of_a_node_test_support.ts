// A comp drawing the copies of an Instances node, `Dots`, as that node and the Scene Render node report them.

import { aCompGraph, aGraphLink, aGraphNode, aGraphPort } from "@tatolab/tato-app-view-sdk/comp_graph_builders";
import type { CompGraph, CompGraphNode, JsonValue } from "@tatolab/tato-app-view-sdk/studio_readings";
import { anEditorViewFrom } from "./editor_view_test_support";
import { EDITOR_VIEW_ROW_KIND, EDITOR_VIEW_ROW_PATH } from "../shared/editor_view_row";

const LOOKING_DOWN_MINUS_Z = { target: [0, 0, 0], distance: 10, turn_degrees: 0, tilt_degrees: 0 } as const;

/** The Instances node, `values` what its inputs hold, and `reported` what it reports of its copies. */
export function theDots({ values = {}, reported = { count: 478 } }: { values?: Readonly<Record<string, JsonValue>>; reported?: Readonly<Record<string, JsonValue>> | null } = {}): CompGraphNode {
  return aGraphNode("Dots", {
    id: "dots-id",
    type: "tatolab.scene.instances:Instances",
    inputs: ["scene", "shape", "positions", "count", "spawn", "lifetime"].map((name) => aGraphPort(name, name in values ? { value: values[name] ?? null } : {})),
    outputs: [aGraphPort("stage")],
    components: { state: "Running", contents: reported === null ? [] : [{ path: "/ObjectCopies", kind: "Instances", properties: { ...reported } }] },
  });
}

/** A comp whose `source` drives each of `wired` of the node `dots`, drawn by a Scene Render whose editor view, 800 by 600 pixels, reports `picked`. */
export function aCompDrawingTheDots(dots: CompGraphNode, { wired = [], picked }: { wired?: readonly string[]; picked?: Readonly<Record<string, JsonValue>> } = {}): CompGraph {
  const { view, projection, width, height } = anEditorViewFrom(LOOKING_DOWN_MINUS_Z, 800, 600, 90);
  const properties = { view: [...view], projection: [...projection], width, height, nodes: [{ path: "/Added/Dots", node_id: "Dots-id", is_its: "copies" }], ...(picked === undefined ? {} : { picked: { ...picked } }) };
  const draw = aGraphNode("draw", {
    inputs: ["scene", "view_camera", "pick_at"].map((name) => aGraphPort(name)),
    outputs: [aGraphPort("editor_view")],
    components: { state: "Running", contents: [{ path: EDITOR_VIEW_ROW_PATH, kind: EDITOR_VIEW_ROW_KIND, properties }] },
  });
  const source = aGraphNode("source", { outputs: [aGraphPort("out")] });
  return aCompGraph([source, dots, draw], [...wired.map((input) => aGraphLink(input, ["source", "out"], ["Dots", input])), aGraphLink("stage-in", ["Dots", "stage"], ["draw", "scene"])]);
}

/** The pick of the copy `index`, at `position` and sized 1 by 2 by 1 with `label` beside it, as the Scene Render node reports it. */
export function aPickOfTheCopy(index: number, position: readonly [number, number, number], label = ""): Record<string, JsonValue> {
  return { request: 1, path: "/Added/Dots/Mesh", pivot: null, axes: null, copy: index, copy_position: [...position], copy_size: [1, 2, 1], copy_label: label };
}
