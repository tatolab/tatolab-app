// A stand-in Browser Source on the every-pin-kind sample's graph, since no graph recording holds one: placed as `browser`, its
// ports as a real runtime described the node type (`recordings/lower-third-describe-browser-source-result.json`, a contract 6
// `tatolabd` 0.72.16 with the lower-third example open), its `video_in` and `audio_in` pin groups holding as many elements as
// the graph asks, each group's count input named after it, and `testpattern.video` wired into the first video element.

import lowerThirdDescribeBrowserSourceResult from "./recordings/lower-third-describe-browser-source-result.json?raw";
import { exactPinOfTheDeclaredPort } from "@tatolab/tato-app-view-sdk/pin_model/node_pins";
import { NODE_STUDIO_FIELDS_NONE_SET } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { JsonValue, NodeTypeDescription } from "../src/shared/tatolab_backend_contract";
import { isAJsonValue } from "../src/main/json_on_the_wire";
import type { MockGraphNode, MockGraphPort, MockStreamGraph } from "./mock_stream_fixtures";
import { mockFamilyOfThePort } from "./mock_port_families";
import { mockRecordedGraphOfTheEveryPinKindSample, recordedResultOfTheContractType } from "./mock_recordings";

/**
 * Browser Source, as the runtime described it in the lower-third example's interpreter, each group's count input taking no
 * wire, as the runtime describes it since TAT-886 and the recording predates.
 */
export function browserSourceDescribed(): NodeTypeDescription {
  const recorded = recordedResultOfTheContractType("lower-third-describe-browser-source-result", lowerThirdDescribeBrowserSourceResult, "DescribeNodeTypesToolResult");
  const [described] = recorded.node_types;
  if (described === undefined || "not_described_because" in described) throw new Error("the recording lower-third-describe-browser-source-result describes no Browser Source");
  const groupNames = new Set((described.pin_groups ?? []).map((group) => group.name));
  return { ...described, inputs: described.inputs.map((input) => (groupNames.has(input.name) ? { ...input, takes_a_wire: false } : input)) };
}

/** Browser Source as a runtime describes it while its node type is read from source, which lists no pin group. */
export function browserSourceDescribedFromSource(): NodeTypeDescription {
  const { pin_groups: _listedByTheInterpreter, ...described } = browserSourceDescribed();
  return described;
}

/** How many elements each of the stand-in Browser Source's pin groups holds. */
export interface BrowserSourceElements {
  readonly videoIn: number;
  readonly audioIn: number;
}

function standInBrowserSource(elements: BrowserSourceElements): MockGraphNode {
  const described = browserSourceDescribed();
  const saved: Record<string, JsonValue> = { video_in: elements.videoIn, audio_in: elements.audioIn, url: "https://example.com/lower-third.html" };
  const inputOf = (port: NodeTypeDescription["inputs"][number], name: string, slot: NonNullable<MockGraphPort["pin_group_slot"]> | null): MockGraphPort => {
    const family = mockFamilyOfThePort(port);
    const defaultValue = port.default_value !== undefined && port.default_value !== null && isAJsonValue(port.default_value) ? port.default_value : null;
    const savedValue = saved[name];
    return {
      name,
      family,
      stream_facts: null,
      values_checked: family === "records" ? false : null,
      pin: exactPinOfTheDeclaredPort(port),
      value_read: savedValue !== undefined ? { value: savedValue, comes_from: "saved" } : defaultValue === null ? null : { value: defaultValue, comes_from: "default" },
      ...(port.annotations === undefined ? {} : { annotations: port.annotations }),
      ...(port.takes_a_wire === undefined ? {} : { takes_a_wire: port.takes_a_wire }),
      ...(slot === null ? {} : { pin_group_slot: slot }),
    };
  };
  const groupNames = new Set((described.pin_groups ?? []).map((group) => group.name));
  const slotInputs = (described.pin_groups ?? []).flatMap((group) => {
    const count = group.name === "video_in" ? elements.videoIn : elements.audioIn;
    return Array.from({ length: count }, (_, slot) => group.inputs.map((port) => inputOf(port, `${group.name}.${slot}.${port.name}`, { group: group.name, slot, pin: port.name }))).flat();
  });
  return {
    name: "browser",
    type: described.node_type,
    kind: "process",
    state: "Running",
    config: {},
    pins: saved,
    input_defaults: {},
    input_ports: [...described.inputs.map((port) => (groupNames.has(port.name) ? { ...inputOf(port, port.name, null), counts_the_pin_group: port.name } : inputOf(port, port.name, null))), ...slotInputs],
    output_ports: described.outputs.map((port) => ({ name: port.name, family: mockFamilyOfThePort(port), stream_facts: null, values_checked: null, pin: exactPinOfTheDeclaredPort(port), value_read: null })),
    studio: { ...NODE_STUDIO_FIELDS_NONE_SET },
  };
}

/** The every-pin-kind sample's graph with the stand-in `browser` beside it, holding `elements`, `testpattern.video` wired into its first video element where it has one. */
export function mockEveryPinKindGraphWithAStandInBrowserSource(elements: BrowserSourceElements): MockStreamGraph {
  const graph = mockRecordedGraphOfTheEveryPinKindSample();
  return {
    ...graph,
    nodes: [...graph.nodes, standInBrowserSource(elements)],
    links: [
      ...graph.links,
      ...(elements.videoIn > 0 ? [{ id: "Lmockstandinbrowservideo0", source_node: "testpattern", source_port: "video", target_node: "browser", target_port: "video_in.0.video", state: "wired" as const }] : []),
    ],
  };
}
