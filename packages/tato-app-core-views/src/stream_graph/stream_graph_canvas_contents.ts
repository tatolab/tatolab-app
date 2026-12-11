// A stream's graph as the node graph canvas draws it: a card per node keyed by its name and titled as the
// studio writes it, where it was left and the frame it sits in, its declared ports as pins of their types,
// a link per link of the graph drawn by its state and the warnings the runtime gives it, a frame per
// labelled group and the graph's canvas notes. A node or link the running stream does not hold yet, and one
// a diagnostic of the stream names, shows it.

import type {
  NodeGraphCanvasFrame,
  NodeGraphCanvasLink,
  NodeGraphCanvasNode,
  NodeGraphCanvasNote,
  NodeGraphCardCondition,
  NodeGraphLinkLook,
} from "@tatolab/tato-app-view-sdk/design_system/support/node_graph_canvas_contract";
import type { GraphAddress } from "@tatolab/tato-app-view-sdk/pin_model/node_inputs";
import {
  canvasNotesOfTheGraph,
  fragmentKindOfTheNode,
  fragmentOfTheNode,
  studioFieldsOfTheNode,
  type NodeTypeDescription,
  type ProjectAsset,
  type StreamCondition,
  type StreamDiagnosticKind,
  type StreamGraph,
  type StreamGraphLink,
  type StreamGraphNode,
} from "@tatolab/tato-app-view-sdk/studio_readings";
import { descriptionWords, nodeInputs, nodeOutputs, type WiresReadAt } from "../shared/node_pins_of_the_graph";
import { isANameTheCodeGave, nodeTitle, nodeTypeClassName } from "../shared/node_words";
import { missingObjectOfTheModel, missingObjectWords } from "../scene/missing_object_of_a_model";
import { linkIdAsTheCanvasKeysIt } from "../shared/stream_graph_edits";
import { cardKindOf } from "../shared/node_card_kind";
import { diagnosticCardWords, diagnosticsAtTheLink, diagnosticsAtTheNode, doesTheDiagnosticSayWhyTheNodeFailed, doesTheDiagnosticWarn, theDiagnosticShown, whatTheWindowSaysIsWrong } from "../shared/stream_condition_words";

/** The diagnostics a node's own fields already carry, which its card shows from them. */
const DIAGNOSTICS_THE_NODE_CARRIES: ReadonlySet<StreamDiagnosticKind> = new Set(["node_raising", "node_not_ready"]);

/** What the canvas draws of one stream's graph. */
export interface StreamGraphCanvasContents {
  nodes: NodeGraphCanvasNode[];
  links: NodeGraphCanvasLink[];
  frames: NodeGraphCanvasFrame[];
  notes: NodeGraphCanvasNote[];
}

/** How a link in `linkState` is drawn, and its state in words; a link the runtime renders with no state is waiting to be wired, as the runtime reads it. */
function linkLookAndWords(linkState: StreamGraphLink["state"]): {
  look: NodeGraphLinkLook;
  words: string;
} {
  switch (linkState) {
    case "wired":
      return { look: "carrying", words: "wired" };
    case undefined:
    case "pending":
      return { look: "waiting", words: "waiting to be wired" };
    case "error":
      return { look: "failed", words: "failed" };
    case "disconnecting":
      return { look: "ending", words: "disconnecting" };
    case "disconnected":
      return { look: "ending", words: "disconnected" };
  }
}

/**
 * How a node's card shows how it is doing: `Error` failed, in the card's words of a failure of it the window names, else with the
 * runtime's reason; a `process()` that keeps raising failed with what it raised; any other diagnostic of `condition` at it that
 * fails, in the card's words; a node not ready yet not ready with the runtime's reason, then a diagnostic that warns in its words;
 * `Restarting` restarting; every other state healthy.
 */
function cardConditionOf(node: StreamGraphNode, condition: StreamCondition | null, graph: StreamGraph, assets: readonly ProjectAsset[]): NodeGraphCardCondition {
  const { components } = node;
  const diagnostic = theDiagnosticShown(diagnosticsAtTheNode(condition, node.name).filter(({ kind }) => !DIAGNOSTICS_THE_NODE_CARRIES.has(kind)));
  const failing = diagnostic !== undefined && !doesTheDiagnosticWarn(diagnostic.kind) ? diagnostic : undefined;
  if (components.state === "Error") return { look: "failed", failed_because: failing !== undefined && doesTheDiagnosticSayWhyTheNodeFailed(failing.kind) ? diagnosticCardWords(failing) : components.failed_because };
  if (components.process_raising_because !== null) return { look: "failed", failed_because: [whatTheWindowSaysIsWrong("node_raising"), components.process_raising_because].filter((words) => words !== null).join(" ") };
  if (failing !== undefined) return { look: "failed", failed_because: diagnosticCardWords(failing) };
  if (components.not_ready_because !== null) {
    const missing = missingObjectOfTheModel(graph, node, assets);
    return { look: "not_ready", not_ready_because: components.not_ready_because, ...(missing === null ? {} : { card_words: missingObjectWords(missing) }) };
  }
  if (diagnostic !== undefined) return { look: "not_ready", not_ready_because: diagnosticCardWords(diagnostic) };
  if (components.state === "Restarting") return { look: "restarting" };
  return { look: "healthy" };
}

/**
 * How `link` is drawn: by the diagnostic of `condition` naming it that says the most, with what is wrong in the window's words where
 * it has them and the runtime's words, else by its state, in words alone.
 */
function linkLookAndWordsOf(link: StreamGraphLink, condition: StreamCondition | null): { look: NodeGraphLinkLook; whatIsWrong: string | null; words: string } {
  const diagnostic = theDiagnosticShown(diagnosticsAtTheLink(condition, link));
  if (diagnostic !== undefined) return { look: doesTheDiagnosticWarn(diagnostic.kind) ? "waiting" : "failed", whatIsWrong: whatTheWindowSaysIsWrong(diagnostic.kind), words: diagnostic.words };
  return { ...linkLookAndWords(link.state), whatIsWrong: null };
}

/** A link's state line on its hover text: its ends, then what is wrong in the window's words with the runtime's on a line of their own after them, or the runtime's or its state's words alone. */
function linkStateLine(link: StreamGraphLink, whatIsWrong: string | null, words: string): string {
  const ends = `${linkEndInWords(link.source)} → ${linkEndInWords(link.target)}`;
  return whatIsWrong === null ? `${ends}, ${words}` : `${ends}: ${whatIsWrong}\nDetails: ${words}`;
}

/** One end of a link as its words name it: the node and port, and the member of a bundle it starts or ends at. */
function linkEndInWords(end: StreamGraphLink["source"]): string {
  return [end.node, end.port, ...(end.member === undefined || end.member === null ? [] : [end.member])].join(".");
}

/** How `link` is drawn and what it says: by its state or what `condition` says of it, with the warnings the runtime gives it in its words, which a pointer resting on it reads after its state. */
function canvasLinkOf(link: StreamGraphLink, condition: StreamCondition | null): NodeGraphCanvasLink {
  const { look, whatIsWrong, words } = linkLookAndWordsOf(link, condition);
  const warningWords = (link.warnings ?? []).map((warning) => warning.words);
  return {
    link_id: linkIdAsTheCanvasKeysIt(link),
    source_node_id: link.source.node,
    source_pin: link.source.port,
    source_member: link.source.member ?? null,
    target_node_id: link.target.node,
    target_pin: link.target.port,
    target_member: link.target.member ?? null,
    look,
    description: [linkStateLine(link, whatIsWrong, words), ...warningWords].join("\n"),
    warning_words: warningWords,
  };
}

/** Whether `typeName` is an ID, as a view type's UUID, which tells a person nothing beside a title; Properties' Copy ID copies it. */
function isAnId(typeName: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(typeName);
}

/** The quiet type beside a card's title: a generated subgraph's generator, or a node's type when its name is the one the code gave; none on a placed stream, whose header's mark already says it, and none that is an ID. */
function typeNameOnTheCard(node: StreamGraphNode): string | null {
  if (fragmentOfTheNode(node) !== null)
    return fragmentKindOfTheNode(node) === "placed_stream"
      ? null
      : nodeTypeClassName(node.type);
  const typeName = nodeTypeClassName(node.type);
  return isANameTheCodeGave(node.name, node.type) && !isAnId(typeName) ? typeName : null;
}

/** Whether `a` and `b` hold the same values; it compares JSON-shaped data only (plain objects, arrays and primitives), as a `NodeGraphCanvasNode` is. */
function holdTheSameValues(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (
    typeof a !== "object" ||
    typeof b !== "object" ||
    a === null ||
    b === null ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return false;
  const aEntries = Object.entries(a);
  const bValues = new Map(Object.entries(b));
  return (
    aEntries.length === bValues.size &&
    aEntries.every(
      ([key, value]) =>
        bValues.has(key) && holdTheSameValues(value, bValues.get(key)),
    )
  );
}

/**
 * `graph` as the canvas draws it, each node keyed by its name, as a link's ends name it, with each node type's and port's
 * documentation as `describedByType`, each node type's description by its type, gives it, and each unlinked input that holds a value addressed at `valuesAt`, the level of the
 * graph it is; `null` addresses none. A link renders on every input it feeds, one that takes no stored value too, so a
 * linked input is addressed by none. A node that `previous` draws the same is drawn by the very object `previous` holds, so its
 * card is not drawn again; a value is not part of it. Each diagnostic of `condition`, the stream's as the runtime lists it, shows
 * on the node or link it names; a level inside a subgraph is handed none. Each input that takes a wire reads it at `wiresAt`,
 * `null` reading none. A Model whose part its scene no longer holds says so on its card, naming the scene file by `assets`.
 */
export function streamGraphCanvasContents(
  graph: StreamGraph,
  describedByType: ReadonlyMap<string, NodeTypeDescription>,
  previous: StreamGraphCanvasContents | null = null,
  valuesAt: GraphAddress | null = null,
  condition: StreamCondition | null = null,
  wiresAt: WiresReadAt | null = null,
  assets: readonly ProjectAsset[] = [],
): StreamGraphCanvasContents {
  const groups = graph.groups ?? [];
  const groupIds = new Set(groups.map((group) => group.id));
  const previousNodeById = new Map(
    (previous?.nodes ?? []).map((node) => [node.node_id, node]),
  );
  const keptWhereTheSame = (node: NodeGraphCanvasNode): NodeGraphCanvasNode => {
    const previousNode = previousNodeById.get(node.node_id);
    return previousNode !== undefined && holdTheSameValues(previousNode, node)
      ? previousNode
      : node;
  };
  return {
    nodes: graph.nodes.map((node) => {
      const studio = studioFieldsOfTheNode(node);
      return keptWhereTheSame({
        node_id: node.name,
        title: nodeTitle(node.name, node.type),
        type_name: typeNameOnTheCard(node),
        node_type: node.type,
        description: descriptionWords(
          describedByType.get(node.type)?.documentation,
        ),
        condition: cardConditionOf(node, condition, graph, assets),
        inputs: nodeInputs(
          graph,
          node,
          describedByType.get(node.type),
          valuesAt,
          wiresAt,
        ),
        outputs: nodeOutputs(node, describedByType.get(node.type)),
        saved_position:
          studio.position === null
            ? null
            : { x: studio.position[0], y: studio.position[1] },
        frame_id:
          studio.group !== null && groupIds.has(studio.group)
            ? studio.group
            : null,
        is_collapsed: studio.collapsed === true,
        subgraph:
          fragmentOfTheNode(node) === null ? null : fragmentKindOfTheNode(node),
        kind: cardKindOf(node),
      });
    }),
    links: graph.links.map((link) => canvasLinkOf(link, condition)),
    frames: groups.map((group) => ({
      frame_id: group.id,
      title: group.title,
      description: group.description ?? null,
      colour: group.colour ?? null,
    })),
    notes: canvasNotesOfTheGraph(graph).map((note) => ({
      note_id: note.id,
      text: note.text,
      position: { x: note.position[0], y: note.position[1] },
      size: { width: note.size[0], height: note.size[1] },
    })),
  };
}
