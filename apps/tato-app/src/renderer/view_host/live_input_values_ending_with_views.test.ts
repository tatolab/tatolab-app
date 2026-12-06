import type { StreamGraphAction } from "@tatolab/tato-app-view-sdk/studio_readings";
import { expect, test } from "vitest";
import { LiveInputValuesEndingWithViews, liveInputValuesOfTheWindow } from "./live_input_values_ending_with_views";

const at = (input: string, value: number[] | null, stream = "s-uuid") => ({ operation: "set_node_input_value", stream, node: "draw-uuid", input, value }) as const;

function theInputValuesHeld() {
  const sent: { projectFolder: string; operations: readonly StreamGraphAction[] }[] = [];
  const sentAtOnce: { projectFolder: string; operations: readonly StreamGraphAction[] }[] = [];
  const liveInputValues = new LiveInputValuesEndingWithViews((projectFolder, operations) => sent.push({ projectFolder, operations }));
  const page = new EventTarget();
  liveInputValues.setEveryOneBackWhenThePageGoes(page, (projectFolder, operations) => sentAtOnce.push({ projectFolder, operations }));
  return { liveInputValues, sent, sentAtOnce, page };
}

test("sets every input any open view holds back at once, one transaction per project, once the window's page goes for good, though not when it is only kept for coming back", () => {
  const { liveInputValues, sent, sentAtOnce, page } = theInputValuesHeld();
  const sceneView = {};
  const otherSceneView = {};
  liveInputValues.hold(sceneView, "/set", [at("view_camera", [1, 2, 3]), at("view_width", [640])]);
  liveInputValues.hold(otherSceneView, "/set", [at("view_camera", [4, 5, 6])]);
  liveInputValues.hold(otherSceneView, "/other", [at("view_camera", [7], "o-uuid")]);

  page.dispatchEvent(Object.assign(new Event("pagehide"), { persisted: true }));
  expect(sentAtOnce).toEqual([]);

  page.dispatchEvent(new Event("pagehide"));
  expect(sentAtOnce).toEqual([
    { projectFolder: "/set", operations: [at("view_camera", null), at("view_width", null)] },
    { projectFolder: "/other", operations: [at("view_camera", null, "o-uuid")] },
  ]);

  liveInputValues.letGo(sceneView);
  liveInputValues.letGo(otherSceneView);
  expect(sent).toEqual([]);
  expect(sentAtOnce).toHaveLength(2);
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

test("hands an input a view sets back itself to the view that set it before, though not one another view set since", () => {
  const { liveInputValues, sent } = theInputValuesHeld();
  const sceneView = {};
  const otherSceneView = {};
  liveInputValues.hold(sceneView, "/set", [at("view_prim", [1])]);
  liveInputValues.hold(otherSceneView, "/set", [at("view_prim", [2])]);
  liveInputValues.hold(sceneView, "/set", [at("view_prim", null)]);
  expect(sent).toEqual([]);
  liveInputValues.hold(otherSceneView, "/set", [at("view_prim", null)]);
  expect(sent).toEqual([]);

  liveInputValues.hold(sceneView, "/set", [at("view_prim", [1])]);
  liveInputValues.hold(otherSceneView, "/set", [at("view_prim", [2])]);
  liveInputValues.hold(otherSceneView, "/set", [at("view_prim", null)]);
  expect(sent).toEqual([{ projectFolder: "/set", operations: [at("view_prim", [1])] }]);
});

test("the window sets its views' live values back straight through the backend as its page goes, past an undo still unanswered, for its open project alone", () => {
  const sentToTheBackend: { operations: readonly StreamGraphAction[]; mode: string }[] = [];
  const page = new EventTarget();
  let openProjectFolder: string | null = "/set";
  const liveInputValues = liveInputValuesOfTheWindow(
    page,
    {
      transactInTheOpenProject: (operations, mode) => {
        sentToTheBackend.push({ operations, mode });
        return new Promise(() => undefined);
      },
    },
    () => openProjectFolder,
    // Every transaction in order waits on an undo that is never answered.
    { transactInTheProject: () => new Promise(() => undefined) },
  );
  liveInputValues.hold({}, "/set", [at("view_camera", [1, 2, 3])]);
  liveInputValues.hold({}, "/closed", [at("view_camera", [4], "c-uuid")]);
  page.dispatchEvent(new Event("pagehide"));
  expect(sentToTheBackend).toEqual([{ operations: [at("view_camera", null)], mode: "live" }]);

  openProjectFolder = null;
  liveInputValues.hold({}, "/set", [at("view_camera", [1, 2, 3])]);
  page.dispatchEvent(new Event("pagehide"));
  expect(sentToTheBackend).toHaveLength(1);
});
