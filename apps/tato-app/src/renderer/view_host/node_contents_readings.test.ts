import { afterEach, expect, test, vi } from "vitest";
import { aCompGraph, aGraphNode } from "@tatolab/tato-app-view-sdk/comp_graph_builders";
import type { CompGraph, NodeContentsRows } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { ReadNodeContentsToolResult } from "../../shared/tatolab_backend_contract";
import { CompGraphReadings } from "./comp_graph_readings";
import type { CompGraphReading } from "./studio_view_contract";

afterEach(() => {
  vi.useRealTimers();
});

const MS_TO_READ_THE_CONTENTS = 100;

function prim(path: string): NodeContentsRows[number] {
  return { path, kind: "Mesh", properties: {} };
}

/** A project placing one comp, whose Scene node holds `served.rows` of the revision `served.revision`, which the graph names and `readNodeContents` answers after a while, refusing while `served.isRefusing`. */
function aProjectHoldingAScene() {
  const served: { revision: string; rows: NodeContentsRows; not_ready_because: string | null; isRefusing: boolean } = { revision: "first", rows: [prim("/World/Chair")], not_ready_because: null, isRefusing: false };
  const contentsReads: string[] = [];
  let pushTheGraphChanged = (): void => undefined;
  const graph = (): CompGraph =>
    aCompGraph(
      [
        aGraphNode("street", {
          kind: "fragment",
          fragment: {
            nodes: [aGraphNode("scene", { id: "scene-id", components: { not_ready_because: served.not_ready_because, contents_held: { rows: served.rows.length, revision: served.revision } } })],
            links: [],
          },
        }),
      ],
      [],
      { project_id: "project" },
    );
  const backend = {
    followCompGraphChanges: () => Promise.resolve(),
    stopFollowingCompGraphChanges: () => Promise.resolve(),
    onCompGraphChanged: (listener: (comp: string, inputValueChange: null) => void) => {
      pushTheGraphChanged = () => listener("main", null);
      return () => undefined;
    },
    onProjectTransactionsChanged: () => () => undefined,
    describeCompGraph: () => Promise.resolve(graph()),
    readNodeContents: (projectId: string, node: string): Promise<ReadNodeContentsToolResult> => {
      contentsReads.push(`${projectId}/${node}`);
      const { revision, rows: contents, isRefusing } = served;
      return new Promise((resolve, reject) => setTimeout(() => (isRefusing ? reject(new Error("busy")) : resolve({ revision, contents })), MS_TO_READ_THE_CONTENTS));
    },
  };
  return { backend, served, contentsReads, pushTheGraphChanged: () => pushTheGraphChanged() };
}

/** What each reading told a view of the scene: the paths of its rows, or `none yet`. */
function primsTold(readings: readonly CompGraphReading[]): string[] {
  return readings.map((reading) => {
    const contents = reading.kind === "read" ? reading.graph.nodes[0]?.fragment?.nodes[0]?.components.contents : undefined;
    return contents?.map((row) => row.path).join(" ") ?? "none yet";
  });
}

test("a graph is shown before its scene's prims are read, and they are read again only once the scene holds others", async () => {
  vi.useFakeTimers();
  const { backend, served, contentsReads, pushTheGraphChanged } = aProjectHoldingAScene();
  const told: CompGraphReading[] = [];
  new CompGraphReadings(backend).watchCompGraph("main", (reading) => told.push(reading));
  await vi.advanceTimersByTimeAsync(1);
  expect(primsTold(told)).toEqual(["none yet"]);
  await vi.advanceTimersByTimeAsync(MS_TO_READ_THE_CONTENTS);
  expect(primsTold(told)).toEqual(["none yet", "/World/Chair"]);

  served.not_ready_because = "loading";
  pushTheGraphChanged();
  await vi.advanceTimersByTimeAsync(10 * MS_TO_READ_THE_CONTENTS);
  expect(contentsReads).toEqual(["project/scene-id"]);
  expect(primsTold(told)).toEqual(["none yet", "/World/Chair", "/World/Chair"]);

  Object.assign(served, { revision: "second", rows: [prim("/World/Armchair")] });
  pushTheGraphChanged();
  await vi.advanceTimersByTimeAsync(10 * MS_TO_READ_THE_CONTENTS);
  expect(contentsReads).toHaveLength(2);
  expect(primsTold(told).slice(3)).toEqual(["/World/Armchair"]);
});

test("a scene that changes while its prims are read is read once more, and a read that failed is made again", async () => {
  vi.useFakeTimers();
  const { backend, served, contentsReads, pushTheGraphChanged } = aProjectHoldingAScene();
  const told: CompGraphReading[] = [];
  new CompGraphReadings(backend).watchCompGraph("main", (reading) => told.push(reading));
  await vi.advanceTimersByTimeAsync(1);
  Object.assign(served, { revision: "second", rows: [prim("/World/Armchair")] });
  pushTheGraphChanged();
  await vi.advanceTimersByTimeAsync(10 * MS_TO_READ_THE_CONTENTS);
  expect(contentsReads).toHaveLength(2);
  expect(primsTold(told).at(-1)).toBe("/World/Armchair");

  Object.assign(served, { revision: "third", rows: [prim("/World/Sofa")], isRefusing: true });
  pushTheGraphChanged();
  await vi.advanceTimersByTimeAsync(2 * MS_TO_READ_THE_CONTENTS);
  expect(primsTold(told).at(-1)).toBe("/World/Armchair");
  served.isRefusing = false;
  await vi.advanceTimersByTimeAsync(1_000 + MS_TO_READ_THE_CONTENTS);
  expect(primsTold(told).at(-1)).toBe("/World/Sofa");
});
