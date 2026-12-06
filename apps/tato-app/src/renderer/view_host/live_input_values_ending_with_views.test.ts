import type { StreamGraphAction } from "@tatolab/tato-app-view-sdk/studio_readings";
import { expect, test } from "vitest";
import { LiveInputValuesEndingWithViews } from "./live_input_values_ending_with_views";

const at = (input: string, value: number[] | null, stream = "s-uuid") => ({ operation: "set_node_input_value", stream, node: "draw-uuid", input, value }) as const;

function theInputValuesHeld() {
  const sent: { projectFolder: string; operations: readonly StreamGraphAction[] }[] = [];
  const liveInputValues = new LiveInputValuesEndingWithViews((projectFolder, operations) => sent.push({ projectFolder, operations }));
  return { liveInputValues, sent };
}

test("sets every input any open view holds back, one transaction per project, once the window's page goes for good, though not when it is only kept for coming back", () => {
  const { liveInputValues, sent } = theInputValuesHeld();
  const page = new EventTarget();
  liveInputValues.setEveryOneBackWhenThePageGoes(page);
  const sceneView = {};
  const otherSceneView = {};
  liveInputValues.hold(sceneView, "/set", [at("view_camera", [1, 2, 3]), at("view_width", [640])]);
  liveInputValues.hold(otherSceneView, "/set", [at("view_camera", [4, 5, 6])]);
  liveInputValues.hold(otherSceneView, "/other", [at("view_camera", [7], "o-uuid")]);

  page.dispatchEvent(Object.assign(new Event("pagehide"), { persisted: true }));
  expect(sent).toEqual([]);

  page.dispatchEvent(new Event("pagehide"));
  expect(sent).toEqual([
    { projectFolder: "/set", operations: [at("view_camera", null), at("view_width", null)] },
    { projectFolder: "/other", operations: [at("view_camera", null, "o-uuid")] },
  ]);

  liveInputValues.letGo(sceneView);
  liveInputValues.letGo(otherSceneView);
  expect(sent).toHaveLength(2);
});

test("leaves an input alone when a view that did not set it last lets go, and sets nothing back for a view holding nothing", () => {
  const { liveInputValues, sent } = theInputValuesHeld();
  const sceneView = {};
  const otherSceneView = {};
  liveInputValues.hold(sceneView, "/set", [at("view_camera", [1, 2, 3])]);
  liveInputValues.hold(otherSceneView, "/set", [at("view_camera", [4, 5, 6])]);
  liveInputValues.letGo(sceneView);
  liveInputValues.letGo({});
  expect(sent).toEqual([]);
  liveInputValues.letGo(otherSceneView);
  expect(sent).toEqual([{ projectFolder: "/set", operations: [at("view_camera", null)] }]);
});
