import { aGraphLink, aGraphNode, aGraphPort, aStreamGraph } from "@tatolab/tato-app-view-sdk/stream_graph_builders";
import { expect, test } from "vitest";
import { sceneViewSubjectOf } from "./scene_view_subject";

const SCENE = aGraphNode("room", { id: "room-id", outputs: [aGraphPort("stage"), aGraphPort("prims")] });
const RENDERER = aGraphNode("draw", { id: "draw-id", inputs: [aGraphPort("scene"), aGraphPort("view_camera"), aGraphPort("pick_at")], outputs: [aGraphPort("render"), aGraphPort("editor_view")] });

test("shows the node drawing an editor view with the Scene node whose stage is linked into it, the link naming nodes by name", () => {
  expect(sceneViewSubjectOf(aStreamGraph([SCENE, RENDERER], [aGraphLink("stage-in", ["room", "stage"], ["draw", "scene"])]))).toEqual({ kind: "scene", renderer: RENDERER, scene: SCENE });
});

test("says when no node draws an editor view, or none has a stage linked in", () => {
  const drawingWithoutAView = aGraphNode("old", { inputs: [aGraphPort("scene")], outputs: [aGraphPort("render")] });
  expect(sceneViewSubjectOf(aStreamGraph([SCENE, drawingWithoutAView], [aGraphLink("stage-in", ["room", "stage"], ["old", "scene"])]))).toEqual({ kind: "no_editor_view" });
  expect(sceneViewSubjectOf(aStreamGraph([SCENE, RENDERER], []))).toEqual({ kind: "no_stage_linked", renderer: RENDERER });
});
