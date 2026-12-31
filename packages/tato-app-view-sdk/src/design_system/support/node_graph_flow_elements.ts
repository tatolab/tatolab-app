import type { Edge, Node } from "@xyflow/react";
import { createContext, type ReactNode } from "react";
import type { NodeGraphPosition } from "./node_graph_layout";
import type { NodeGraphWireRoute } from "./node_graph_wire_routing";
import type { PinTypeKey } from "../../pin_model/pin_type_words";
import type { InputValues } from "../../pin_services/input_values";
import type { NodeGraphCanvasNode, NodeGraphCanvasFrame, NodeGraphCanvasNote, NodeGraphCanvasLink, NodeGraphCanvasEditing, NodeGraphChangeMarks, NodeGraphLinkMark, NodeGraphWireFits } from "./node_graph_canvas_contract";

/** A card as React Flow holds it. */
export type NodeGraphCardFlowNode = Node<
  { graphNode: NodeGraphCanvasNode },
  "node_graph_card"
>;

/** A note as React Flow holds it. */
export type NodeGraphNoteFlowNode = Node<
  { graphNote: NodeGraphCanvasNote },
  "node_graph_note"
>;

/** A frame as React Flow holds it. */
export type NodeGraphFrameFlowNode = Node<
  { graphFrame: NodeGraphCanvasFrame },
  "node_graph_frame"
>;

/** Any node React Flow holds for the canvas: a card, a note or a frame. */
export type NodeGraphFlowNode = NodeGraphCardFlowNode | NodeGraphNoteFlowNode | NodeGraphFrameFlowNode;

/** A link as React Flow holds it, with the type key of the pin it starts from, which colors it. */
export type NodeGraphLinkFlowEdge = Edge<
  { graphLink: NodeGraphCanvasLink; pin_type_key: PinTypeKey },
  "node_graph_link"
>;

/** The React Flow handle id of the socket of a card's input row whose key, as `nodePinRowKey` writes it, is `rowKey`. */
export const inputPinHandleId = (rowKey: string) => `input:${rowKey}`;

/** The React Flow handle id of the socket of a card's output row whose key, as `nodePinRowKey` writes it, is `rowKey`. */
export const outputPinHandleId = (rowKey: string) => `output:${rowKey}`;

/** The key React Flow 12 keeps a handle's links under in its store's `connectionLookup`, as its `useNodeConnections` spells it. */
export const connectionLookupKeyOfTheHandle = (nodeId: string, handleType: "source" | "target", handleId: string) => `${nodeId}-${handleType}-${handleId}`;

/** The attribute every inline control on a card carries, which the canvas hides by while zoomed out past reading it. */
export const NODE_GRAPH_INLINE_CONTROL_ATTRIBUTE = "data-node-graph-inline-control";

/** The store a card's rows read each input's value from; `null` shows no value. */
export const NodeGraphInputValuesContext = createContext<InputValues | null>(null);

/** What a card draws of its node's live output, by the card's node id, while the pointer rests on it or it is the one card selected; `null` draws none. */
export const NodeGraphCardLiveOutputContext = createContext<((nodeId: string) => ReactNode) | null>(null);

/** The pictures a card draws all the time it is on the canvas, rather than only while it is pointed at or selected; `null` draws none. */
export interface NodeGraphCardStandingPictures {
  /** Whether the card of the node `nodeId` draws its live output at rest too. */
  drawsItsLiveOutputAtRest(nodeId: string): boolean;
  /** What the row of the input `inputName` of the node `nodeId` draws of the wire into it, in its field's place; `null` for nothing. */
  wiredInto(nodeId: string, inputName: string): ReactNode;
}
export const NodeGraphCardStandingPicturesContext = createContext<NodeGraphCardStandingPictures | null>(null);

/** What an agent changed in the graph that waits to be accepted or undone; `null` marks nothing. */
export const NodeGraphChangeMarksContext = createContext<NodeGraphChangeMarks | null>(null);

/** The mark of each link that has one, by the link's id. */
export const NodeGraphLinkMarksContext = createContext<ReadonlyMap<string, NodeGraphLinkMark>>(new Map());

/** What a link draws live of what it carries, by its link id, while the pointer rests on it; `null` draws nothing. */
export const NodeGraphLinkLiveWordsContext = createContext<((linkId: string) => ReactNode) | null>(null);

/** What the card `nodeId` draws above its right corner; `null` while cards draw nothing there. */
export const NodeGraphCardFigureContext = createContext<((nodeId: string) => ReactNode) | null>(null);

/** The card selected while it is the only one, which draws its live output, `null` while none or several are; each card watches whether it is that card, so a new selection draws again only the cards it changes. */
export type NodeGraphTheOneCardSelected = { current: () => string | null; watch: (onChange: () => void) => () => void };

export const NodeGraphTheOneCardSelectedContext = createContext<NodeGraphTheOneCardSelected>({ current: () => null, watch: () => () => undefined });

/** A `NodeGraphTheOneCardSelected` the canvas tells each new selection with `set`. */
export function createNodeGraphTheOneCardSelected(): NodeGraphTheOneCardSelected & { set: (nodeId: string | null) => void } {
  let theOneCard: string | null = null;
  const watchers = new Set<() => void>();
  return {
    current: () => theOneCard,
    watch: (onChange) => {
      watchers.add(onChange);
      return () => watchers.delete(onChange);
    },
    set: (nodeId) => {
      if (nodeId === theOneCard) return;
      theOneCard = nodeId;
      for (const onChange of watchers) onChange();
    },
  };
}

/** Each wire's route around the cards in its way, by link id; a link with none is drawn as a curve. */
export const NodeGraphWireRoutesContext = createContext<ReadonlyMap<string, NodeGraphWireRoute>>(new Map());

/** Whether the canvas takes edits, which lets its pins start wires and its notes be edited. */
export const NodeGraphEditableContext = createContext<boolean>(false);

/** How the wire being dragged fits each pin, once the runtime has answered; `null` while no wire is dragged or no answer has arrived. */
export const NodeGraphWireFitsContext = createContext<NodeGraphWireFits | null>(null);

/** What a note asks for when its text is edited or it is resized. */
export const NodeGraphNoteEditingContext = createContext<NodeGraphCanvasEditing["onNoteChanged"] | null>(null);

/** What a note's corners ask for when a resize ends; `null` on a read-only canvas. */
export const NodeGraphNoteResizingContext = createContext<((noteId: string, resized: NodeGraphPosition & { width: number; height: number }) => void) | null>(null);

/** What a card's chevron and a frame's title ask for on an editable canvas; `null` on a read-only one. */
export const NodeGraphCardAndFrameEditingContext = createContext<Pick<NodeGraphCanvasEditing, "onFrameChanged" | "onFrameRemoved" | "onCardCollapsed" | "onBundleOpened" | "onArrayEdited"> | null>(null);

/** The colors the canvas's frames use beyond the presets, which each frame's Color menu offers again. */
export const NodeGraphFrameColorsUsedContext = createContext<readonly string[]>([]);

/** Opens the color picker for the frame it names. */
export const NodeGraphFrameColorPickingContext = createContext<(frameId: string) => void>(() => undefined);

/** Which of a frame's words is typed on its tab: its title or its description. */
export type NodeGraphFrameWordsFieldName = "title" | "description";

/** A frame's title or description being edited, with what was typed for it before its field opened. */
export interface NodeGraphFrameWordsBeingEdited {
  frame_id: string;
  field: NodeGraphFrameWordsFieldName;
  typed_ahead?: string;
}

/** The frame whose title or description is being edited, and how a frame starts or stops having one edited; `null` outside a canvas. */
export const NodeGraphFrameWordsEditingContext = createContext<{
  frameWordsBeingEdited: NodeGraphFrameWordsBeingEdited | null;
  editTheFrameWords: (edited: NodeGraphFrameWordsBeingEdited | null) => void;
} | null>(null);
