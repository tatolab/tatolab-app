import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, test } from "vitest";
import { InstancesSection } from "../properties/instances_section";
import { copyPickedOfTheNode, copyPickedWords, copyPlaceWords, copySizeWords } from "./copy_picked";
import { editorViewReportedBy } from "./editor_view_report";
import { InstancePickedLabel, InstancesSelectedLabel } from "./instances_labels";
import { aCompDrawingTheDots, aPickOfTheCopy, theDots } from "./instances_of_a_node_test_support";

Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);
const mountedRoots: Root[] = [];

afterEach(() => {
  for (const root of mountedRoots.splice(0)) act(() => root.unmount());
  document.body.replaceChildren();
});

const DOTS = theDots();

/** What Properties and the Scene view's label show of the node with `picked` reported. */
function shownWith(picked: ReturnType<typeof aPickOfTheCopy> | undefined) {
  const graph = aCompDrawingTheDots(DOTS, { wired: ["positions"], ...(picked === undefined ? {} : { picked }) });
  const draw = graph.nodes.find((node) => node.name === "draw");
  const reported = draw === undefined ? null : editorViewReportedBy(draw);
  const holder = document.createElement("div");
  document.body.append(holder);
  const root = createRoot(holder);
  mountedRoots.push(root);
  act(() =>
    root.render(
      <>
        <InstancesSection graph={graph} node={DOTS} />
        {reported !== null && <InstancePickedLabel node={DOTS} reported={reported} />}
      </>,
    ),
  );
  return { properties: holder.querySelector("[data-properties-section]")?.textContent, label: holder.querySelector<HTMLElement>("[data-scene-instance-picked]") };
}

test("names the copy picked by its number from 1 among those drawn, with its place and size", () => {
  const picked = copyPickedOfTheNode(aCompDrawingTheDots(DOTS, { picked: aPickOfTheCopy(211, [1.234, 0, -3.5]) }), DOTS);
  if (picked === null || picked === "left") throw new Error("no copy is picked");
  expect(copyPickedWords(DOTS, picked)).toBe("instance 212 of 478");
  expect(copyPlaceWords(picked)).toBe("1.23, 0, -3.5");
  expect(copySizeWords(picked)).toBe("1, 2, 1");
  expect(copySizeWords({ ...picked, size: [0.5, 0.5, 0.5] })).toBe("0.5");
  expect(copyPickedWords(theDots({ reported: { count: 100 } }), picked), "past a count reported a frame apart").toBe("instance 212");
});

test("finds no copy where the pick is on something else, and none of another node's", () => {
  expect(copyPickedOfTheNode(aCompDrawingTheDots(DOTS, { picked: { request: 1, path: "/World/Cube" } }), DOTS)).toBeNull();
  expect(copyPickedOfTheNode(aCompDrawingTheDots(DOTS, { picked: aPickOfTheCopy(3, [0, 0, 0]) }), { id: "lanterns-id" })).toBeNull();
  expect(copyPickedOfTheNode(aCompDrawingTheDots(DOTS), DOTS)).toBeNull();
});

test("shows the count with its rule in Properties, and the copy picked there and beside it in the Scene view", () => {
  const none = shownWith(undefined);
  expect(none.properties).toContain("478 instances");
  expect(none.properties).toContain("Follows Positions: one instance per place");
  expect(none.properties).not.toContain("Picked");
  expect(none.label).toBeNull();

  const { properties, label } = shownWith(aPickOfTheCopy(211, [0, 0, 0]));
  expect(properties).toContain("instance 212 of 478");
  expect(properties).toContain("0, 0, 0");
  expect(properties).toContain("1, 2, 1");
  expect(label?.textContent).toBe("Dots · instance 212 of 478at 0, 0, 0 · size 1, 2, 1");
  expect([label?.style.left, label?.style.top], "at the middle of the view, which looks at the copy").toEqual(["50%", "50%"]);
});

test("shows the label of the copy picked beside its place and size", () => {
  const { properties, label } = shownWith(aPickOfTheCopy(3, [0, 0, 0], "car 0.97"));
  expect(properties).toContain("Its labelcar 0.97");
  expect(label?.textContent).toBe("Dots · instance 4 of 478car 0.97at 0, 0, 0 · size 1, 2, 1");
  expect(shownWith(aPickOfTheCopy(3, [0, 0, 0])).properties).not.toContain("Its label");
});

test("says a picked copy has left once it has, and labels none out of view", () => {
  const left = shownWith({ request: 1, path: "/Added/Dots/Mesh", copy: null });
  expect(left.properties).toContain("The instance picked has left.");
  expect(left.label).toBeNull();
  expect(shownWith(aPickOfTheCopy(1, [0, 0, 20])).label, "behind the camera").toBeNull();
  expect(shownWith(aPickOfTheCopy(1, [50, 0, 0])).label, "off to the side").toBeNull();
});

test("names the node selected with how many copies are alive in the Scene view's corner", () => {
  const lanterns = theDots({ values: { lifetime: 4 }, reported: { count: 37, last_spawned_at_seconds: 2 } });
  const holder = document.createElement("div");
  document.body.append(holder);
  const root = createRoot(holder);
  mountedRoots.push(root);
  act(() => root.render(<InstancesSelectedLabel graph={aCompDrawingTheDots(lanterns, { wired: ["spawn"] })} node={lanterns} />));
  expect(holder.textContent).toBe("Dots · 37 alive");
});
