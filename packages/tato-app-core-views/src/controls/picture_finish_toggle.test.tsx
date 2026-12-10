import { createInputValues } from "@tatolab/tato-app-view-sdk/pin_services/input_values";
import type { StreamGraphInputValueRead } from "@tatolab/tato-app-view-sdk/studio_readings";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test } from "vitest";
import type { FinishInput } from "./picture_finish";
import { PictureFinishToggle } from "./picture_finish_toggle";

Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);

const PROJECT = "/projects/virtual-set";
const STREAM_ASSET = "0df4a7aa-1111-2222-3333-444444444444";
const BLOOM: FinishInput = { address: { graph: { project_folder: PROJECT, stream_asset: STREAM_ASSET, level: [] }, node_id: "s1", input: "bloom", member: null }, finish_off: false };

afterEach(() => {
  document.body.replaceChildren();
});

test("the toggle is pressed while the finish reads off live, follows the runtime's readings, and says which way a press switches it", async () => {
  const inputValues = createInputValues({ transactInTheProject: () => expect.unreachable("the toggle sends through its caller"), newGestureIdempotencyKey: () => "never" });
  const takeTheBloom = (read: StreamGraphInputValueRead) =>
    inputValues.takeTheInputValues(PROJECT, { kind: "values", stream_asset: STREAM_ASSET, values: [{ level: [], node_id: "s1", input: "bloom", member: null, value_read: read }] });
  takeTheBloom({ value: true, comes_from: "saved" });
  const switched: boolean[] = [];
  const holder = document.createElement("div");
  document.body.append(holder);
  act(() => createRoot(holder).render(<PictureFinishToggle inputValues={inputValues} finishInputs={[BLOOM]} onSwitched={(isOff) => switched.push(isOff)} />));
  const toggle = holder.querySelector<HTMLButtonElement>("[data-perform-finish-toggle]") ?? expect.unreachable("no toggle drawn");

  expect(toggle.getAttribute("aria-label")).toBe("Without the finish");
  expect(toggle.getAttribute("aria-pressed")).toBe("false");
  act(() => toggle.click());
  expect(switched).toEqual([true]);
  expect(toggle.getAttribute("aria-pressed")).toBe("false");

  await act(async () => takeTheBloom({ value: false, comes_from: "live" }));
  expect(toggle.getAttribute("aria-pressed")).toBe("true");
  act(() => toggle.click());
  expect(switched).toEqual([true, false]);

  await act(async () => takeTheBloom({ value: true, comes_from: "saved" }));
  expect(toggle.getAttribute("aria-pressed")).toBe("false");
});
