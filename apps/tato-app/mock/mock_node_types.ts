// The browser mock's `list_node_types` and `describe_node_types`: the runtime's answers for streamlib's
// sample project Pulse Stage, replayed for the mock's open project, which is that sample, or for the
// every-pin-kind sample while `?main_graph=` shows one of its graphs. With `?wire_controls=named` each described
// Texture input names the Studio's `preview` control, as a node type annotating it would.

import { pathInsideTheFolder } from "@tatolab/tato-app-view-sdk/paths_on_this_computer";
import type { NodeFileStartingPoint } from "@tatolab/tato-app-view-sdk/studio_readings";
import { PULSE_STAGE_FOLDER_NAME } from "./mock_pulse_stage_sample";
import type { MockRecordedNodeTypes } from "./mock_recordings";
import type { MockTatolabOptions } from "./mock_tatolab_options";
import type { DescribeNodeTypesToolResult, JsonValue, ListNodeTypesToolResult, NodeTypeDescribedOrWhyNot, NodeTypeDescription } from "../src/shared/tatolab_backend_contract";

/** One node type as `list_node_types` lists it under a source. */
type NodeTypeListedUnderASource = ListNodeTypesToolResult["sources"][number]["node_types"][number];

/** A node type declared by a node file made from the runtime's node template, listed and described as the runtime does once the file is in the project. */
export interface MockNodeTypeFromTheTemplate {
  listed: NodeTypeListedUnderASource;
  described: NodeTypeDescription;
}

/** `nodeType`, declared at `pathInTheProject` by a file made from the runtime's node template: a process that reads Image frames on `video_in` and hands each on on `video_out`. */
export function mockNodeTypeFromTheTemplate(nodeType: string, pathInTheProject: string): MockNodeTypeFromTheTemplate {
  const documentation = "Hands on each frame it reads, unchanged.";
  return {
    listed: { node_type: nodeType, documentation, category: null, kind: "process", described_from: "interpreter" },
    described: {
      node_type: nodeType,
      source: "project",
      described_from: "interpreter",
      documentation,
      category: null,
      kind: "process",
      declared_at: { path: pathInTheProject, line: 5 },
      inputs: [{ name: "video_in", documentation: "The frames this node reads.", pin_type: { kind: "is", pin_type: { type: "texture" } }, flow: "stream", mode: "wire_only", lifetime: "kept" }],
      outputs: [{ name: "video_out", documentation: "Each frame read from `video_in`, unchanged.", pin_type: { kind: "is", pin_type: { type: "texture" } }, flow: "stream" }],
    },
  };
}

/** `nodeType`, declared at `pathInTheProject` by a file made from the runtime's picture effect template: one picture in, a setting from 0 to 1, and the picture with the effect out. */
function mockPictureEffectFromTheTemplate(nodeType: string, pathInTheProject: string): MockNodeTypeFromTheTemplate {
  const documentation = "Fade a picture toward black and white by `amount`.";
  const category = "Filters";
  return {
    listed: { node_type: nodeType, documentation, category, kind: "process", described_from: "interpreter" },
    described: {
      node_type: nodeType,
      source: "project",
      described_from: "interpreter",
      documentation,
      category,
      kind: "process",
      declared_at: { path: pathInTheProject, line: 6 },
      inputs: [
        { name: "image", documentation: "The picture the effect is drawn on.", pin_type: { kind: "is", pin_type: { type: "texture" } }, flow: "stream", mode: "wire_only", lifetime: "kept" },
        {
          name: "amount",
          documentation: "0 leaves the picture as it is, 1 takes all its color.",
          pin_type: { kind: "is", pin_type: { type: "float" } },
          flow: "value",
          annotations: { range: { minimum: 0, maximum: 1 } },
          mode: "wire_or_value",
          takes_a_wire: true,
          default_value: 0.5,
          lifetime: "kept",
          value_json_schema: { type: "number", minimum: 0, maximum: 1 },
        },
      ],
      outputs: [{ name: "result", documentation: "The picture with the effect.", pin_type: { kind: "is", pin_type: { type: "texture" } }, flow: "stream" }],
    },
  };
}

/** One node a module added from the Marketplace brings, as its catalog entry names it: its `<module>:<class>` and one line on what it does. */
export interface MockNodeOfAModuleAdded {
  import_path: string;
  summary: string;
}

/** The node types a module added from the Marketplace brings, as the runtime lists its installed distribution once its wheel is in the project's environment. */
interface MockModuleAdded {
  source: Extract<ListNodeTypesToolResult["sources"][number], { source: "installed_distribution" }>;
  described: NodeTypeDescription[];
}

/** `node`, brought by the distribution `distribution` at `version`: a source handing one Image frame on at a time on `video`. */
function mockDescriptionOfTheNodeAdded(node: MockNodeOfAModuleAdded, distribution: string, version: string): NodeTypeDescription {
  return {
    node_type: node.import_path,
    source: "installed_distribution",
    distribution,
    distribution_version: version,
    described_from: "interpreter",
    documentation: node.summary,
    category: null,
    kind: "process",
    inputs: [],
    outputs: [{ name: "video", documentation: "The frames it hands on.", pin_type: { kind: "is", pin_type: { type: "texture" } }, flow: "stream" }],
  };
}

/**
 * The node types the project gains while the mock runs, each taken as the runtime takes it once it reads them: those the node
 * files made from the runtime's node template declare, as the project's own, and those each module added from the Marketplace
 * brings, as its installed distribution; listed, described, and placed by `graphEditGrounds`.
 */
export class MockNodeTypesTheProjectGains {
  private readonly nodeTypesMade: MockNodeTypeFromTheTemplate[] = [];
  private readonly modulesAdded: MockModuleAdded[] = [];
  private readonly groupsTheProjectFiles = new Map<string, string>();
  private readonly changedListeners = new Set<() => void>();

  constructor(private readonly graphEditGrounds: { nodeTypesDescribed: readonly NodeTypeDescription[] }) {}

  get made(): readonly MockNodeTypeFromTheTemplate[] {
    return this.nodeTypesMade;
  }

  /** The sources the modules added bring, in the order they were added. */
  get sourcesOfTheModulesAdded(): ListNodeTypesToolResult["sources"] {
    return this.modulesAdded.map(({ source }) => source);
  }

  /** Every node type the project gained, described. */
  get described(): readonly NodeTypeDescription[] {
    return [...this.nodeTypesMade.map(({ described }) => described), ...this.modulesAdded.flatMap(({ described }) => described)];
  }

  /** Take `nodeType`, which a new node file at `pathInTheProject` made from the template for `startingPoint` declares, and tell each listener the project's node types changed. */
  take(nodeType: string, pathInTheProject: string, startingPoint: NodeFileStartingPoint): void {
    const madeFromTheTemplate = startingPoint === "picture_effect" ? mockPictureEffectFromTheTemplate(nodeType, pathInTheProject) : mockNodeTypeFromTheTemplate(nodeType, pathInTheProject);
    this.nodeTypesMade.push(madeFromTheTemplate);
    this.gain([madeFromTheTemplate.described]);
  }

  /** Take each of `nodes`, which the distribution `distribution` at `version` brings once its module is added, and tell each listener the project's node types changed. */
  takeTheModule(distribution: string, version: string, nodes: readonly MockNodeOfAModuleAdded[]): void {
    const described = nodes.map((node) => mockDescriptionOfTheNodeAdded(node, distribution, version));
    this.modulesAdded.push({
      source: {
        source: "installed_distribution",
        distribution,
        distribution_version: version,
        node_types: described.map(({ node_type, documentation, category, kind }) => ({ node_type, documentation, category, kind, described_from: "interpreter" })),
        graph_generators: [],
        unreadable_modules: [],
      },
      described,
    });
    this.gain(described);
  }

  /** The group the project files `nodeType` under, as `set_node_type_group` filed it; `undefined` while nothing of the project's own files it. */
  groupTheProjectFiles(nodeType: string): string | undefined {
    return this.groupsTheProjectFiles.get(nodeType);
  }

  /** File `nodeType` under `group`, or with `null` take the project's own filing away, and tell each listener the project's node types changed. */
  fileUnderAGroup(nodeType: string, group: string | null): void {
    if (group === null) this.groupsTheProjectFiles.delete(nodeType);
    else this.groupsTheProjectFiles.set(nodeType, group);
    this.tellEachListener();
  }

  /** File each node type a `set_node_type_group` of `operations` files, as an undo or redo applies them; the other operations, in order. */
  fileTheGroupsOf(operations: readonly JsonValue[]): JsonValue[] {
    return operations.filter((operation) => {
      const filing = mockNodeTypeGroupFiledBy(operation);
      if (filing !== null) this.fileUnderAGroup(filing.nodeType, filing.group);
      return filing === null;
    });
  }

  private gain(described: readonly NodeTypeDescription[]): void {
    this.graphEditGrounds.nodeTypesDescribed = [...this.graphEditGrounds.nodeTypesDescribed, ...described];
    this.tellEachListener();
  }

  private tellEachListener(): void {
    for (const listener of this.changedListeners) listener();
  }

  onChanged(listener: () => void): () => void {
    this.changedListeners.add(listener);
    return () => this.changedListeners.delete(listener);
  }
}

/** The project folder the recordings answer for, under `compsFolder`: the mock's open project, Pulse Stage. */
function projectFolderTheRecordingsAnswerFor(compsFolder: string): string {
  return pathInsideTheFolder(compsFolder, PULSE_STAGE_FOLDER_NAME);
}

/** `listed`, under the group the project files it in when it files it, served with `category_from` as the runtime serves it. */
function filedAsTheProjectFilesIt(listed: NodeTypeListedUnderASource, gained: MockNodeTypesTheProjectGains): NodeTypeListedUnderASource {
  const group = gained.groupTheProjectFiles(listed.node_type);
  return group === undefined ? listed : { ...listed, category: group, category_from: "project" };
}

/** The node types the project in `projectDirectory` lists, as the runtime's `list_node_types` listed them; `null` for a folder holding no project. */
export function mockNodeTypesListed(projectDirectory: string, compsFolder: string, recorded: MockRecordedNodeTypes, gained: MockNodeTypesTheProjectGains): ListNodeTypesToolResult | null {
  if (projectDirectory !== projectFolderTheRecordingsAnswerFor(compsFolder)) return null;
  const listed = structuredClone(recorded.listed);
  const sources = listed.sources
    .map((source) => (source.source === "project" ? { ...source, node_types: [...source.node_types, ...gained.made.map(({ listed }) => structuredClone(listed))] } : source))
    .map((source) => ({ ...source, node_types: source.node_types.map((listed) => filedAsTheProjectFilesIt(listed, gained)) }));
  const builtInSourceIndex = sources.findIndex((source) => source.source === "built_in");
  const sourcesBeforeTheBuiltIns = builtInSourceIndex === -1 ? sources : sources.slice(0, builtInSourceIndex);
  const builtInSources = builtInSourceIndex === -1 ? [] : sources.slice(builtInSourceIndex);
  return { ...listed, sources: [...sourcesBeforeTheBuiltIns, ...structuredClone(gained.sourcesOfTheModulesAdded), ...builtInSources], project_directory: projectDirectory };
}

/** The node type and the group a `set_node_type_group` history operation files it under, `null` for putting it back; `null` for any other operation. */
function mockNodeTypeGroupFiledBy(operation: JsonValue): { nodeType: string; group: string | null } | null {
  if (typeof operation !== "object" || operation === null || Array.isArray(operation) || operation["operation"] !== "set_node_type_group") return null;
  const { node_type: nodeType, to } = operation;
  return typeof nodeType === "string" && (typeof to === "string" || to === null) ? { nodeType, group: to } : null;
}

/**
 * `nodeType` filed under `group` in the project in `projectDirectory`, or with `null` put back, as the runtime's `set_node_type_group`
 * files it, recorded as one transaction by `recordTheTransaction` with the operation that undoes it; the words it refuses in for a
 * node type the project does not list or a group with a blank name in it, else `null`.
 */
export function mockSetTheNodeTypeGroup(
  projectDirectory: string,
  compsFolder: string,
  recorded: MockRecordedNodeTypes,
  gained: MockNodeTypesTheProjectGains,
  nodeType: string,
  group: string | null,
  recordTheTransaction: (operations: JsonValue[], inverseOperations: JsonValue[]) => void,
): string | null {
  const listed = mockNodeTypesListed(projectDirectory, compsFolder, recorded, gained);
  if (listed === null) return `set_node_type_group failed: ${projectDirectory} holds no project: it has no tatolab-project.json`;
  if (group !== null && group.split("/").some((name) => name.trim() === "")) {
    return `set_node_type_group failed: ${JSON.stringify(group)} cannot file \`${nodeType}\`: a group is one or more names split by \`/\`, none of them blank, as \`Effects/Stylize\``;
  }
  const isListed = listed.sources.some((source) => source.node_types.some((listedType) => listedType.node_type === nodeType));
  if (group !== null && !isListed) {
    return `set_node_type_group failed: neither the project \`${recorded.listed.project_name}\` nor the runtime offers a node type \`${nodeType}\`; \`list_node_types\` lists the ones they do`;
  }
  const from = gained.groupTheProjectFiles(nodeType) ?? null;
  gained.fileUnderAGroup(nodeType, group);
  recordTheTransaction([{ operation: "set_node_type_group", node_type: nodeType, from, to: group }], [{ operation: "set_node_type_group", node_type: nodeType, from: group, to: from }]);
  return null;
}

/** `nodeType` with each Texture input naming the Studio's `preview` control, as its author's annotation would. */
function withEachTextureInputPreviewed(nodeType: NodeTypeDescribedOrWhyNot): NodeTypeDescribedOrWhyNot {
  if ("not_described_because" in nodeType) return nodeType;
  return {
    ...nodeType,
    inputs: nodeType.inputs.map((input) => (input.pin_type?.kind === "is" && input.pin_type.pin_type.type === "texture" ? { ...input, annotations: { ...input.annotations, control: "preview" } } : input)),
  };
}

/**
 * Each of `nodeTypes` the project in `projectDirectory` lists, as the runtime's `describe_node_types` described it, its ports'
 * families and its wire controls as `served` asks; `null` for a folder holding no project. A node type the recording does not describe is refused in the runtime's words, the whole call with it.
 */
export function mockNodeTypesDescribed(
  projectDirectory: string,
  compsFolder: string,
  nodeTypes: readonly string[],
  served: Pick<MockTatolabOptions, "areWireControlsNamed">,
  recorded: MockRecordedNodeTypes,
  gained: MockNodeTypesTheProjectGains,
): DescribeNodeTypesToolResult | null {
  if (projectDirectory !== projectFolderTheRecordingsAnswerFor(compsFolder)) return null;
  const recordedByType = new Map<string, NodeTypeDescribedOrWhyNot>([
    ...recorded.described.node_types.map((nodeType) => [nodeType.node_type, nodeType] as const),
    ...gained.described.map((described) => [described.node_type, described] as const),
  ]);
  return {
    node_types: nodeTypes.map((nodeType) => {
      const described = recordedByType.get(nodeType);
      if (described === undefined) {
        throw `describe_node_types failed: neither the project \`${recorded.listed.project_name}\` nor the runtime offers a node type \`${nodeType}\`; \`list_node_types\` lists the ones they do`;
      }
      const copied = structuredClone(described);
      return served.areWireControlsNamed ? withEachTextureInputPreviewed(copied) : copied;
    }),
  };
}
