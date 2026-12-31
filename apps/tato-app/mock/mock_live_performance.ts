// The mock runtime's live performance: the wires and nodes of a virtual set playing at 60 a second,
// two of its wires dropping now and then and one passing pictures over, or a thousand wires.

import type { LivePerformanceOfOneSecond, MeasuredNode, MeasuredWire } from "@tatolab/tato-app-view-sdk/studio_readings";
import { SCENE_PIN_TYPE } from "@tatolab/tato-app-view-sdk/pin_model/pin_type_words";
import type { PinType } from "@tatolab/tato-app-view-sdk/pin_type_readings";
import type { TatolabBackend } from "../src/renderer/backend/tatolab_backend";
import type { LivePerformanceMeasured, LivePerformanceReading } from "../src/shared/tatolab_backend_contract";

const MOCK_LIVE_PERFORMANCE_SCENARIOS = ["virtual_set", "thousand", "too_old"] as const;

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

function endOf(portOfANode: string): MeasuredWire["source"] {
  const [node = "", port = ""] = portOfANode.split(".");
  return { node_id: `node-${node}`, node, comp: "main", port };
}

function measuredWireOf({ from, to, carries }: MockWire, index: number): MeasuredWire {
  return { link: `Lmock-${from}-${to}`, made: index + 1, carries, source: endOf(from), target: endOf(to) };
}

const dropsInTheSecond = (wire: MockWire, second: number): number => (wire.dropsAtSeconds?.includes(second % 60) === true ? (wire.dropped ?? 0) : 0);

/** The mock's project, playing since a minute before it was first followed. */
class MockProjectPlaying {
  private readonly nodes: readonly MeasuredNode[];
  private readonly beganAtSecond = Math.floor(performance.now() / 1000) - 60;

  constructor(private readonly wires: readonly MockWire[]) {
    const nodesByName = new Map([...wires, ...WORKED_OUT_WIRES].flatMap((wire) => [endOf(wire.from), endOf(wire.to)]).map((end) => [end.node, end] as const));
    this.nodes = [...nodesByName.values()].map(({ node_id, node, comp }) => ({ node_id, node, comp: comp ?? null, runs: node.startsWith("Camera") || node === "Microphone" ? "on_its_own" : node === "Follow" ? "inside_the_runs_of_others" : "on_each_tick_or_message" }));
  }

  /** The totals and the nodes' figures at the end of `second` of the machine's clock. */
  private atTheEndOf(second: number): LivePerformanceOfOneSecond {
    const played = second - this.beganAtSecond;
    const totalOf = (countOfASecond: (wire: MockWire, second: number) => number) => (wire: MockWire) => {
      const aMinute = Array.from({ length: 60 }, (_, at) => countOfASecond(wire, at)).reduce((sum, count) => sum + count, 0);
      return Math.floor(played / 60) * aMinute + Array.from({ length: played % 60 }, (_, at) => countOfASecond(wire, at)).reduce((sum, count) => sum + count, 0);
    };
    const runs = this.nodes.map((node) => (node.runs === "on_each_tick_or_message" ? 60 : null));
    const timeOf = (index: number, atMost: number) => (runs[index] === null ? null : ((index * 37 + second * 13) % 100) / 100 + (atMost * ((index % 9) + 1)) / 9);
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
        graphics_ms: this.nodes.map((node) => (node.node === "Scene Render" ? 9.8 : node.node === "Compositor" ? 1.6 : null)),
      },
      ticks_skipped_for_the_graphics_card: 0,
    };
  }

  measured(seconds: readonly number[], startsOver: boolean): LivePerformanceMeasured {
    return {
      project_id: "mock-project",
      starts_over: startsOver,
      wire_lists: startsOver ? [{ wire_list: 1, counted: this.wires.map(measuredWireOf), worked_out_at_each_read: WORKED_OUT_WIRES.map(measuredWireOf) }] : [],
      node_lists: startsOver ? [{ node_list: 1, nodes: [...this.nodes] }] : [],
      seconds: seconds.map((second) => this.atTheEndOf(second)),
    };
  }
}

/** The commands that follow a project's live performance, each project followed being the one `scenario` names. */
export function mockLivePerformanceBackendOf(scenario: MockLivePerformanceScenario): Pick<TatolabBackend, "followLivePerformance" | "stopFollowingLivePerformance" | "onLivePerformanceMeasured"> {
  const listeners = new Set<(projectDirectory: string, reading: LivePerformanceReading) => void>();
  const stopByProject = new Map<string, () => void>();
  const playing = new MockProjectPlaying(scenario === "thousand" ? aThousandWires() : VIRTUAL_SET_WIRES);
  const tell = (projectDirectory: string, reading: LivePerformanceReading) => {
    for (const listener of [...listeners]) listener(projectDirectory, reading);
  };
  return {
    followLivePerformance: async (projectDirectory) => {
      if (stopByProject.has(projectDirectory)) return;
      if (scenario === "too_old") return tell(projectDirectory, { kind: "not_measured", because: "The Tatolab runtime that is running is too old to measure this. Update it, then look again." });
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
