// The mock runtime's live performance: the wires and nodes of a virtual set playing at 60 a second,
// two of its wires dropping now and then and one passing pictures over, a thousand wires, five hundred nodes, or those
// of the comp graph the mock draws.

import { fragmentOfTheNode, type CompGraph, type CompGraphNode, type LivePerformanceOfOneSecond, type MeasuredNode, type MeasuredWire, type PastHourAsked, type ProjectPastHour, type ProjectTick } from "@tatolab/tato-app-view-sdk/studio_readings";
import { SCENE_PIN_TYPE } from "@tatolab/tato-app-view-sdk/pin_model/pin_type_words";
import type { PinType } from "@tatolab/tato-app-view-sdk/pin_type_readings";
import type { TatolabBackend } from "../src/renderer/backend/tatolab_backend";
import type { LivePerformanceMeasured, LivePerformanceReading } from "../src/shared/tatolab_backend_contract";
import { mockCompIdOf, mockNodeIdOf } from "./mock_comp_fixtures";
import { mockPastHourOf } from "./mock_past_hour";
import { mockFinishedPicturesBackendOf, ticksThePictureCameAfter } from "./mock_finished_pictures";

const MOCK_LIVE_PERFORMANCE_SCENARIOS = ["virtual_set", "comp_graph", "thousand", "five_hundred_nodes", "card_without_times", "too_old"] as const;

/** Which project's live performance the mock's runtime measures, or that it measures none. */
export type MockLivePerformanceScenario = (typeof MOCK_LIVE_PERFORMANCE_SCENARIOS)[number];

/** The scenario `?live_performance=` names, `virtual_set` when it names none this mock knows. */
export function mockLivePerformanceScenarioNamed(named: string | null): MockLivePerformanceScenario {
  return MOCK_LIVE_PERFORMANCE_SCENARIOS.find((scenario) => scenario === named) ?? "virtual_set";
}

const TEXTURE: PinType = { type: "texture" };
const SCENE: PinType = { type: "named", named_pin_type: SCENE_PIN_TYPE };
const TENSOR: PinType = { type: "tensor" };
const AUDIO: PinType = { type: "audio" };
const FLOAT: PinType = { type: "float" };

/** A wire of the mock: its ends as `Node.port`, what it carries, how many it is sent a second, and the seconds of each minute it drops in, or how many of each second it passes over. */
interface MockWire {
  from: string;
  to: string;
  carries: PinType;
  sentASecond: number;
  dropsAtSeconds?: readonly number[];
  dropped?: number;
  passedOver?: number;
  /** The wire as the graph has it, for one the mock's comp graph draws. */
  drawn?: Pick<MeasuredWire, "link" | "source" | "target">;
}

const VIRTUAL_SET_WIRES: readonly MockWire[] = [
  { from: "Camera 1.picture", to: "Estimate Depth.picture", carries: TEXTURE, sentASecond: 60 },
  { from: "Camera 1.picture", to: "Segment Body Parts.picture", carries: TEXTURE, sentASecond: 60, passedOver: 38 },
  { from: "Camera 1.picture", to: "Compositor.layer 1", carries: TEXTURE, sentASecond: 60 },
  { from: "Camera 2.picture", to: "Compositor.layer 2", carries: TEXTURE, sentASecond: 60 },
  { from: "Camera 3.picture", to: "Write Frames.picture", carries: TEXTURE, sentASecond: 60, dropsAtSeconds: [9, 10, 31, 32, 52], dropped: 12 },
  { from: "Scene Render.picture", to: "Compositor.layer 3", carries: TEXTURE, sentASecond: 60 },
  { from: "Scene Render.picture", to: "Send.video", carries: TEXTURE, sentASecond: 60, dropsAtSeconds: [44], dropped: 14 },
  { from: "Estimate Depth.depth", to: "Scene Render.depth", carries: TENSOR, sentASecond: 60 },
  { from: "Instances.scene", to: "Scene Render.scene", carries: SCENE, sentASecond: 60 },
  { from: "Microphone.sound", to: "Audio Level.sound", carries: AUDIO, sentASecond: 47 },
];

const WORKED_OUT_WIRES: readonly MockWire[] = [
  { from: "Audio Level.level", to: "Follow.value", carries: FLOAT, sentASecond: 0 },
  { from: "Follow.value", to: "Compositor.mix", carries: FLOAT, sentASecond: 0 },
];

/** A thousand wires, every seventh dropping in one second of the minute. */
function aThousandWires(): readonly MockWire[] {
  const carried = [TEXTURE, SCENE, TENSOR, AUDIO, FLOAT];
  return Array.from({ length: 1_000 }, (_, index) => ({
    from: `Stage ${index % 250}.output ${Math.floor(index / 250)}`,
    to: `Stage ${(index % 250) + 1}.input ${Math.floor(index / 250)}`,
    carries: carried[index % carried.length] ?? FLOAT,
    sentASecond: 30 + (index % 31),
    ...(index % 7 === 0 ? { dropsAtSeconds: [index % 60], dropped: 1 + (index % 9) } : {}),
    ...(index % 11 === 0 ? { passedOver: 10 } : {}),
  }));
}

/** The comps besides `main` the five hundred nodes are in, forty each. */
const COMPS_BESIDES_MAIN = ["backdrop", "captions", "lower thirds", "monitors", "sound"] as const;

/** Five hundred nodes by name and comp, the first three hundred those of `?main_graph=large`. */
const FIVE_HUNDRED_NODES: readonly { node: string; comp: string }[] = Array.from({ length: 500 }, (_, index) => ({
  node: `stage-${String(index + 1).padStart(3, "0")}`,
  comp: index < 300 ? "main" : (COMPS_BESIDES_MAIN[Math.floor((index - 300) / 40)] ?? "main"),
}));

const NODES_OF_THE_SOUND_COMP: readonly string[] = ["Microphone", "Audio Level"];

const partsOf = (portOfANode: string): readonly [node: string, port: string] => {
  const [node = "", port = ""] = portOfANode.split(".");
  return [node, port];
};

const dropsInTheSecond = (wire: MockWire, second: number): number => (wire.dropsAtSeconds?.includes(second % 60) === true ? (wire.dropped ?? 0) : 0);

/** The nodes of `graph` that run, those in subgraphs among them. */
const nodesThatRun = (graph: Pick<CompGraph, "nodes">): readonly CompGraphNode[] =>
  graph.nodes.flatMap((node) => {
    const fragment = fragmentOfTheNode(node);
    return fragment !== null ? nodesThatRun(fragment) : node.components.graph_interface == null && !node.type.endsWith("Variable") ? [node] : [];
  });

const linksOf = (graph: Pick<CompGraph, "nodes" | "links">): readonly { link: CompGraph["links"][number]; nodes: readonly CompGraphNode[] }[] => [
  ...graph.links.map((link) => ({ link, nodes: graph.nodes })),
  ...graph.nodes.flatMap((node) => linksOf(fragmentOfTheNode(node) ?? { nodes: [], links: [] })),
];

/** The wires between the nodes of `graph` that run, each link's from the first of its ends that runs, or is drawn first, to the one that runs. */
function wiresOfTheGraph(graph: CompGraph): readonly MockWire[] {
  const running = new Set(nodesThatRun(graph).map(({ id }) => id));
  const links = linksOf(graph).filter(({ link }) => link.id !== "");
  return [...new Set(links.map(({ link }) => link.id))].flatMap((id) => {
    const parts = links.filter(({ link }) => link.id === id);
    const endsOf = (side: "source" | "target") => parts.flatMap(({ link, nodes }) => nodes.filter(({ name }) => name === link[side].node).map((node) => ({ node_id: node.id, node: node.name, comp: "main", port: link[side].port })));
    const source = endsOf("source").find(({ node_id }) => running.has(node_id)) ?? endsOf("source")[0];
    const target = endsOf("target").find(({ node_id }) => running.has(node_id));
    if (source === undefined || target === undefined) return [];
    return [{ from: `${source.node}.${source.port}`, to: `${target.node}.${target.port}`, carries: source.port === "audio" ? AUDIO : TEXTURE, sentASecond: 60, drawn: { link: id, source, target } }];
  });
}

/** The steps some nodes of the virtual set time and the share of a run each takes, then the values they report. */
const STEPS_OF_THE_VIRTUAL_SET: readonly { node: string; step: string; shareOfARun: number }[] = [
  { node: "Scene Render", step: "take_up", shareOfARun: 0.05 },
  { node: "Scene Render", step: "frame passes", shareOfARun: 0.6 },
  { node: "Scene Render", step: "lay out materials", shareOfARun: 0.25 },
  { node: "Estimate Depth", step: "run the model", shareOfARun: 0.9 },
];
const VALUES_OF_THE_VIRTUAL_SET: readonly { node: string; name: string; value: number }[] = [
  { node: "Scene Render", name: "triangles", value: 4_100_000 },
  { node: "Scene Render", name: "lights", value: 27 },
  { node: "Scene Render", name: "draw calls", value: 212 },
  { node: "Segment Body Parts", name: "people", value: 3 },
];

/** The passes the graphics card runs for some nodes of the virtual set, and how long each takes. */
const GRAPHICS_PASSES_OF_THE_VIRTUAL_SET: readonly { node: string; pass: string; averageMs: number }[] = [
  { node: "Scene Render", pass: "shadows", averageMs: 2.1 },
  { node: "Scene Render", pass: "color", averageMs: 6.4 },
  { node: "Scene Render", pass: "tone map", averageMs: 0.9 },
  { node: "Compositor", pass: "layers", averageMs: 1.6 },
];

/** The seconds of each minute the first wire of the mock's comp graph drops in, and how many in each. */
const DROPS_OF_THE_COMP_GRAPH = { dropsAtSeconds: [9, 31, 32], dropped: 12 } as const;

/** How long a run of the node at `index` takes in `second`, `atMost` for the slowest of them. */
const runMsOf = (index: number, second: number, atMost: number): number => ((index * 37 + second * 13) % 100) / 100 + (atMost * ((index % 9) + 1)) / 9;

/** The node whose runs are long in the ticks a picture comes late of. */
const RUNS_LONG_AT_TIMES = "Scene Render";

/** The mock's project, playing since a minute before it was first followed. */
class MockProjectPlaying {
  private readonly nodes: readonly MeasuredNode[];
  private readonly mainCompId: string;
  private readonly beganAtSecond = Math.floor(performance.now() / 1000) - 60;

  constructor(
    projectDirectory: string,
    private readonly wires: readonly MockWire[],
    nodesWithoutWires: readonly { node: string; comp: string; id?: string }[],
    private readonly workedOutWires: readonly MockWire[] = WORKED_OUT_WIRES,
  ) {
    this.mainCompId = mockCompIdOf({ project_directory: projectDirectory, comp_name: "main" });
    const namesOnTheWires = new Set([...wires, ...WORKED_OUT_WIRES].flatMap((wire) => [partsOf(wire.from)[0], partsOf(wire.to)[0]]));
    const nodes = nodesWithoutWires.length > 0 ? nodesWithoutWires : [...namesOnTheWires].map((node) => ({ node, comp: NODES_OF_THE_SOUND_COMP.includes(node) ? "sound" : "main" }));
    this.nodes = nodes.map(({ node, comp, id = mockNodeIdOf(this.mainCompId, node) }: { node: string; comp: string; id?: string }) => ({ node_id: id, node, comp, runs: node.startsWith("Camera") || node === "Microphone" ? "on_its_own" : node === "Follow" ? "inside_the_runs_of_others" : "on_each_tick_or_message" }));
  }

  private readonly measuredWireOf = ({ from, to, carries, drawn }: MockWire, index: number): MeasuredWire => ({ link: `Lmock-${from}-${to}`, source: this.endOf(from), target: this.endOf(to), ...drawn, made: index + 1, carries });

  private endOf(portOfANode: string): MeasuredWire["source"] {
    const [node, port] = partsOf(portOfANode);
    return { node_id: mockNodeIdOf(this.mainCompId, node), node, comp: "main", port };
  }

  private isHere = ({ node }: { node: string }): boolean => this.nodes.some((here) => here.node === node);

  /** What each step came to in one second, `runMsOf` a run of the node at a place of the list, and the last of each value. */
  private stepsAndValues(runMsOf: (index: number, atMost: number) => number | null): LivePerformanceOfOneSecond["steps_and_values"] {
    const steps = STEPS_OF_THE_VIRTUAL_SET.filter(this.isHere);
    const msOf = (atMost: number) => steps.map(({ node, shareOfARun }) => (runMsOf(this.nodes.findIndex((here) => here.node === node), atMost) ?? 0) * shareOfARun);
    const total = msOf(6).map((ms) => ms * 60);
    return {
      step_and_value_list: 1,
      times: steps.map(() => 60),
      median_ms: msOf(6),
      longest_ms: msOf(14),
      total_ms: total,
      own_ms: total.map((ms, index) => (steps[index]?.step === "frame passes" ? ms * 0.7 : ms)),
      last_value: VALUES_OF_THE_VIRTUAL_SET.filter(this.isHere).map(({ value }) => value),
      graphics_pass_average_ms: GRAPHICS_PASSES_OF_THE_VIRTUAL_SET.filter(this.isHere).map(({ averageMs }) => averageMs),
    };
  }

  /** The totals and the nodes' figures at the end of `second` of the machine's clock. */
  private atTheEndOf(second: number): LivePerformanceOfOneSecond {
    const played = second - this.beganAtSecond;
    const totalOf = (countOfASecond: (wire: MockWire, second: number) => number) => (wire: MockWire) => {
      const aMinute = Array.from({ length: 60 }, (_, at) => countOfASecond(wire, at)).reduce((sum, count) => sum + count, 0);
      return Math.floor(played / 60) * aMinute + Array.from({ length: played % 60 }, (_, at) => countOfASecond(wire, at)).reduce((sum, count) => sum + count, 0);
    };
    const runs = this.nodes.map((node) => (node.runs === "on_each_tick_or_message" ? 60 : null));
    const timeOf = (index: number, atMost: number) => (runs[index] === null ? null : runMsOf(index, second, atMost));
    return {
      measured_at_us: second * 1e6,
      wires: {
        wire_list: 1,
        sent: this.wires.map((wire) => wire.sentASecond * played),
        read: this.wires.map(totalOf((wire, at) => wire.sentASecond - (wire.passedOver ?? 0) - dropsInTheSecond(wire, at))),
        passed_over: this.wires.map((wire) => (wire.passedOver ?? 0) * played),
        dropped: this.wires.map(totalOf(dropsInTheSecond)),
        age_of_the_last_read_ms: this.wires.map((_, index) => 12 + (index % 20)),
        age_of_the_oldest_read_ms: this.wires.map((_, index) => 18 + (index % 20) + (index % 7)),
      },
      nodes: {
        node_list: 1,
        runs,
        median_ms: this.nodes.map((_, index) => timeOf(index, 6)),
        ninety_ninth_percentile_ms: this.nodes.map((_, index) => timeOf(index, 9)),
        longest_ms: this.nodes.map((_, index) => timeOf(index, 14)),
        processor_ms: this.nodes.map((_, index) => timeOf(index, 120)),
        ticks_skipped: this.nodes.map((node, index) => (runs[index] === null ? null : node.node === "Segment Body Parts" ? 38 : 0)),
        graphics_ms: this.nodes.map((node) => (node.node === "Scene Render" ? 588 : node.node === "Compositor" ? 96 : null)),
      },
      steps_and_values: this.stepsAndValues(timeOf),
      ticks_skipped_for_the_graphics_card: 0,
    };
  }

  /** What each node with runs did in `tick`. */
  ranIn(tick: number): ProjectTick {
    const late = ticksThePictureCameAfter(tick) - 1;
    return {
      nodes: this.nodes.flatMap(({ node_id, node, comp, runs }, index) => {
        if (runs !== "on_each_tick_or_message") return [];
        const tookMs = runMsOf(index, Math.floor(tick / 60), 6) + (node === RUNS_LONG_AT_TIMES ? (late * 1000) / 60 : 0);
        return [{ node_id, node: `${comp ?? ""}/${node}`, runs: 1, began_at_us: Math.round((tick * 1e6) / 60) + index * 40, took_ms: tookMs, processor_ms: tookMs * 0.4, graphics_ms: node === RUNS_LONG_AT_TIMES ? 9.8 : node === "Compositor" ? 1.6 : null }];
      }),
    };
  }

  /** What the nodes and wires `asked` did over the past hour. */
  overThePastHour({ nodes, wires }: PastHourAsked): ProjectPastHour {
    // The Frames tab asks after a node of the graph, which this project does not play.
    const others = nodes.filter((id) => this.nodes.every(({ node_id }) => node_id !== id)).map((id): MeasuredNode => ({ node_id: id, node: "output", comp: "main", runs: "on_each_tick_or_message" }));
    return mockPastHourOf(
      [...this.nodes, ...others].flatMap((node, index) => (nodes.includes(node.node_id) ? [{ node, msARun: runMsOf(index, 0, 6), graphicsMsARun: node.node === "Scene Render" ? 7.9 : node.node === "Compositor" ? 0.5 : null, values: VALUES_OF_THE_VIRTUAL_SET.filter((value) => value.node === node.node) }] : [])),
      this.wires.map((wire, index) => ({ ...this.measuredWireOf(wire, index), sentASecond: wire.sentASecond, passedOver: wire.passedOver ?? 0, dropped: wire.dropped ?? 0 })).filter(({ link }) => wires.includes(link)),
      (node) => mockNodeIdOf(this.mainCompId, node),
    );
  }

  measured(seconds: readonly number[], startsOver: boolean): LivePerformanceMeasured {
    return {
      project_id: "mock-project",
      starts_over: startsOver,
      wire_lists: startsOver ? [{ wire_list: 1, counted: this.wires.map(this.measuredWireOf), worked_out_at_each_read: (this.wires.length === 0 ? [] : this.workedOutWires).map(this.measuredWireOf) }] : [],
      node_lists: startsOver ? [{ node_list: 1, nodes: [...this.nodes] }] : [],
      step_and_value_lists: startsOver
        ? [
            {
              step_and_value_list: 1,
              steps: STEPS_OF_THE_VIRTUAL_SET.filter(this.isHere).map(({ node, step }) => ({ node_id: mockNodeIdOf(this.mainCompId, node), name: step })),
              values: VALUES_OF_THE_VIRTUAL_SET.filter(this.isHere).map(({ node, name }) => ({ node_id: mockNodeIdOf(this.mainCompId, node), name })),
              graphics_passes: GRAPHICS_PASSES_OF_THE_VIRTUAL_SET.filter(this.isHere).map(({ node, pass }) => ({ node_id: mockNodeIdOf(this.mainCompId, node), name: pass })),
            },
          ]
        : [],
      seconds: seconds.map((second) => this.atTheEndOf(second)),
    };
  }
}

/** What the runtime of `too_old` says to being asked for what it does not measure. */
const TOO_OLD = "The Tatolab runtime that is running is too old to measure this. Update it, then look again.";

/** The commands that follow a project's live performance and its nodes' finished pictures, each project followed being the one `scenario` names, its comp graph read by `readCompGraph`. */
export function mockLivePerformanceBackendOf(scenario: MockLivePerformanceScenario, readCompGraph: (compId: string) => Promise<CompGraph>): Pick<TatolabBackend, "followLivePerformance" | "stopFollowingLivePerformance" | "onLivePerformanceMeasured" | "followFinishedPictures" | "stopFollowingFinishedPictures" | "onPicturesFinished" | "readAProjectTick" | "readThePastHour"> {
  const listeners = new Set<(projectDirectory: string, reading: LivePerformanceReading) => void>();
  const stopByProject = new Map<string, () => void>();
  const playingIn = async (projectDirectory: string) => {
    if (scenario === "comp_graph") {
      const graph = await readCompGraph(mockCompIdOf({ project_directory: projectDirectory, comp_name: "main" }));
      return new MockProjectPlaying(projectDirectory, wiresOfTheGraph(graph).map((wire, index) => (index === 0 ? { ...wire, ...DROPS_OF_THE_COMP_GRAPH } : wire)), nodesThatRun(graph).map(({ id, name }) => ({ id, node: name, comp: "main" })), []);
    }
    if (scenario === "five_hundred_nodes") return new MockProjectPlaying(projectDirectory, [], FIVE_HUNDRED_NODES);
    return new MockProjectPlaying(projectDirectory, scenario === "thousand" ? aThousandWires() : VIRTUAL_SET_WIRES, []);
  };
  const tell = (projectDirectory: string, reading: LivePerformanceReading) => {
    for (const listener of [...listeners]) listener(projectDirectory, reading);
  };
  return {
    ...mockFinishedPicturesBackendOf(scenario === "too_old" ? TOO_OLD : null, scenario !== "card_without_times"),
    readThePastHour: async (projectDirectory, asked) => {
      if (scenario === "too_old") throw TOO_OLD;
      return (await playingIn(projectDirectory)).overThePastHour(asked);
    },
    readAProjectTick: async (projectDirectory, { tick }) => (await playingIn(projectDirectory)).ranIn(tick),
    followLivePerformance: async (projectDirectory) => {
      if (stopByProject.has(projectDirectory)) return;
      if (scenario === "too_old") return tell(projectDirectory, { kind: "not_measured", because: TOO_OLD });
      const playing = await playingIn(projectDirectory);
      let sentUpTo = Math.floor(performance.now() / 1000);
      tell(projectDirectory, { kind: "measured", measured: playing.measured(Array.from({ length: 61 }, (_, index) => sentUpTo - 60 + index), true) });
      const timer = window.setInterval(() => {
        sentUpTo += 1;
        tell(projectDirectory, { kind: "measured", measured: playing.measured([sentUpTo], false) });
      }, 1_000);
      stopByProject.set(projectDirectory, () => window.clearInterval(timer));
    },
    stopFollowingLivePerformance: async (projectDirectory) => {
      stopByProject.get(projectDirectory)?.();
      stopByProject.delete(projectDirectory);
    },
    onLivePerformanceMeasured: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
