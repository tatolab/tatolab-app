// @vitest-environment happy-dom
import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { aCompGraph } from "@tatolab/tato-app-view-sdk/comp_graph_builders";
import type { CompGraphReading, ListedCompsReading } from "@tatolab/tato-app-view-sdk/studio_readings";
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { useCompGraphs, type WatchOfTheCompGraphs } from "./comp_graphs_watched";

afterEach(cleanup);

test("graphs to be read once are watched until each has been read, and those left as read are not watched", () => {
  const watching = new Map<string, (reading: CompGraphReading) => void>();
  const watchCompGraph = (comp: string, listener: (reading: CompGraphReading) => void) => (watching.set(comp, listener), () => watching.delete(comp));
  const connection: TatoAppViewConnection = new Proxy(Object.create(null), { get: (_target, property) => (property === "watchCompGraph" ? watchCompGraph : undefined) });
  const listedComps: ListedCompsReading = JSON.parse(JSON.stringify({ kind: "listed", comps: ["main", "sound"].map((comp) => ({ comp, location: { project_directory: "/set" } })) }));
  const initialProps: { watch: WatchOfTheCompGraphs } = { watch: "left_as_read" };
  const { result, rerender } = renderHook(({ watch }) => useCompGraphs(connection, listedComps, "/set", watch), { initialProps });
  expect(watching.size).toBe(0);
  rerender({ watch: "read_once" });
  act(() => watching.get("main")?.({ kind: "read", graph: aCompGraph([], []) }));
  expect([...watching.keys()]).toEqual(["main", "sound"]);
  act(() => watching.get("sound")?.({ kind: "not_read", because: "It failed." }));
  expect(watching.size).toBe(0);
  expect([...result.current.keys()]).toEqual(["main", "sound"]);
});
