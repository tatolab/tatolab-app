import { Handle, Position, useStore, useStoreApi, type NodeProps } from "@xyflow/react";
import { cn } from "cn";
import { ChevronDown, ChevronRight, Ellipsis, Plus, SquareX, TriangleAlert, type LucideIcon } from "lucide-react";
import { Fragment, memo, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactElement, type ReactNode, type RefObject } from "react";
import { inputAddressKey, type InputAddress } from "../../pin_model/node_inputs";
import { nodeOfABody, takesAControl } from "../../pin_model/controlled_inputs";
import { freeConversionWords } from "../../pin_model/node_input_link";
import { elementSlotOfThePin, nodePinCodeName, nodePinLabel, nodePinRowKey, nodePinRows, nodePinsShown, nodePinWordsBesideItsSlot, pinGroupAdditionWords, pinGroupCountWords, pinGroupElementWords, readableName, type NodePin, type NodePinRow } from "../../pin_model/node_pins";
import { arrayElementMenuItems, type NodeGraphArrayEdit } from "../../pin_model/array_edits";
import { IconButtonMenu, MenuItem } from "../menus";
import { valueWords, wordsOfAValueOfNoType } from "../../pin_model/value_words";
import type { PinFlow, PinType } from "../../pin_type_readings";
import { pinTypeKey, pinTypeKeyOfTheType, pinTypeWords, pinWords, type PinTypeKey } from "../../pin_model/pin_type_words";
import { jsonTextOf, type StreamGraphPortPin } from "../../studio_readings";
import { InputControlMount } from "../input_control_mount";
import { WithCardTooltip } from "../control_tooltip";
import { NodeBodyMount } from "../node_body_mount";
import { NodeGraphNodesFoundContext } from "../node_graph_find_bar";
import { FULL_STRENGTH_FOCUS_RING_CLASS_NAMES } from "../support/full_strength_focus_ring";
import { nodeGraphPinKey, type NodeGraphCardCondition, type NodeGraphCardKind, type NodeGraphCanvasNode } from "../support/node_graph_canvas_contract";
import { NodeGraphCardAddedTag, NodeGraphCardChangedValues } from "./node_card_change_marks";
import { NodeGraphTag } from "./node_graph_tag";
import { NodeGraphCardKindMark, NodeGraphCardLanguageTag } from "./node_card_kind_mark";
import { type NodeGraphCardFlowNode, type NodeGraphFlowNode, type NodeGraphLinkFlowEdge, inputPinHandleId, outputPinHandleId, connectionLookupKeyOfTheHandle, NodeGraphEditableContext, NodeGraphWireFitsContext, NodeGraphCardAndFrameEditingContext, NodeGraphInputValuesContext, NodeGraphCardLiveOutputContext, NodeGraphCardStandingPicturesContext, NodeGraphCardFigureContext, NodeGraphChangeMarksContext, NODE_GRAPH_INLINE_CONTROL_ATTRIBUTE } from "../support/node_graph_flow_elements";
import { useNodeGraphCardLiveOutputShown } from "../support/use_node_graph_card_live_output";
import { NODE_GRAPH_CARD_CONDITION_WORDS_HEIGHT, NODE_GRAPH_CARD_HEADER_HEIGHT, NODE_GRAPH_CARD_PIN_ROWS_PADDING, NODE_GRAPH_PIN_ROW_HEIGHT } from "../support/node_graph_layout";
import { isAPinSocketOfTheCardUnmeasured } from "../support/node_graph_pin_socket_measurement";

/**
 * What a pin's card says while the pointer rests on its row, as Unreal and Blender describe a pin: its label, the name it goes by
 * in its node's code, its type and flow in words and the facts of its stream, its description, then what the runtime marks on the
 * link that feeds it: a conversion it makes for free, naming both types, and each warning in the runtime's words. Properties opens
 * the same card beside a port's row.
 */
export function NodeGraphPinCardWords({ pin }: { pin: NodePin }) {
  const freeConversion = freeConversionWords(pin.link, pin.pin);
  const warnings = (pin.link?.warnings ?? []).map((warning) => warning.words);
  return (
    <div className="flex min-w-0 flex-col gap-2" data-node-graph-pin-card={nodePinRowKey(pin)}>
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-fg">
          <NodeGraphPinMark pin={pin.pin} />
          <span className="min-w-0 break-words">{nodePinLabel(pin)}</span>
        </span>
        <span className="font-mono text-2xs break-all text-fg-3">{elementSlotOfThePin(pin) === null ? nodePinCodeName(pin) : nodePinWordsBesideItsSlot(pin)}</span>
      </div>
      <div className="flex flex-wrap gap-1">
        {[pinWords(pin.pin), ...pin.stream_facts_words].map((fact, index) => (
          <NodeGraphTag key={`${index}:${fact}`} className="bg-line-strong text-fg-2">
            {fact}
          </NodeGraphTag>
        ))}
      </div>
      {pin.description !== null && <p className="text-2xs leading-4 text-fg-2">{pin.description}</p>}
      {freeConversion !== null && <p className="text-2xs leading-4 text-fg-2">{freeConversion}</p>}
      {warnings.map((words, index) => (
        <p key={`${index}:${words}`} className="flex gap-1.5 text-2xs leading-4 text-warn-text">
          <TriangleAlert className="mt-0.5 size-3 shrink-0" strokeWidth={1.75} aria-hidden />
          {words}
        </p>
      ))}
    </div>
  );
}

/** How far from its row a pin's card opens: clear of the socket on the card's edge and the halo it grows while the pointer is on it. */
const NODE_GRAPH_PIN_CARD_OFFSET_PX = 12;

/**
 * `target`, a pin's row or a socket drawn outside one, opening the pin's card beside the node's card while the pointer rests on
 * it, out to the left of an input and the right of an output, so it covers none of the card's other rows; none while `isShut`,
 * as while a wire is dragged, when a socket says how the wire fits instead.
 */
function NodeGraphPinCard({ side, pin, isShut, target }: { side: "input" | "output"; pin: NodePin; isShut: boolean; target: ReactElement }) {
  return <WithCardTooltip card={<NodeGraphPinCardWords pin={pin} />} control={target} side={side === "input" ? "left" : "right"} sideOffset={NODE_GRAPH_PIN_CARD_OFFSET_PX} isShut={isShut} />;
}

/** The attributes a socket's shape and color are picked by: its flow (round while it has none) and its type's key. */
function socketLookAttributes(pin: StreamGraphPortPin | null): { "data-pin-type": PinTypeKey; "data-pin-flow": PinFlow | undefined } {
  return { "data-pin-type": pinTypeKey(pin), "data-pin-flow": pin?.flow };
}

/** What the card says under its pins of how its node is doing: why it failed, or the window's words of why it is not ready; `null` for nothing. */
export function conditionWordsTheCardShows(graphNode: Pick<NodeGraphCanvasNode, "condition">): string | null {
  const { condition } = graphNode;
  if (condition.look === "failed") return condition.failed_because;
  if (condition.look === "not_ready") return condition.card_words ?? null;
  return null;
}

/** The narrowest and the widest a card is drawn, in the canvas and in a preview outside it. */
const NODE_GRAPH_CARD_WIDTHS_PX = { narrowest: 180, widest: 360 } as const;

/** The box every card is drawn in, in the canvas and in a preview outside it. */
const NODE_GRAPH_CARD_CLASS_NAMES = "node-graph-card relative";

/** A pin's socket at the card's edge, shaped by its flow and colored by its type, filled while a link joins it, and ringed in the wire's type where the runtime converts that link for free. */
function NodeGraphPinSocket({
  nodeId,
  side,
  pin,
  takesNewWires,
  opensItsPinCard,
}: {
  nodeId: string;
  side: "input" | "output";
  pin: NodePin;
  /** False on a collapsed card, whose pins all meet at its header's edge, so no one pin can be told apart to wire. */
  takesNewWires: boolean;
  /** True for a socket drawn outside its pin's row, as on a collapsed card's header or a folded array's, which has no row to open its pin's card from. */
  opensItsPinCard: boolean;
}) {
  const isEditable = useContext(NodeGraphEditableContext);
  const wireFit = useContext(NodeGraphWireFitsContext)?.get(nodeGraphPinKey(nodeId, side, pin.name, pin.member));
  const handleType = side === "input" ? "target" : "source";
  const handleId = side === "input" ? inputPinHandleId(nodePinRowKey(pin)) : outputPinHandleId(nodePinRowKey(pin));
  // A socket is drawn again only when it gains its first link or loses its last; `useNodeConnections` would draw it
  // again for every link it gains or loses.
  const isLinked = useStore((state) => state.connectionLookup.has(connectionLookupKeyOfTheHandle(nodeId, handleType, handleId)));
  const isAWireDragged = useStore((state) => state.connection.inProgress);
  // A Trigger is drawn as an arrow, which has no edge to ring; the runtime converts no Trigger for free in any case.
  const wireConvertedForFree = pin.pin?.flow === "trigger" ? null : (pin.link?.converts_for_free_from ?? null);
  const wireTypeKeyOfAFreeConversion = wireConvertedForFree === null ? null : pinTypeKey(wireConvertedForFree);
  return (
    <Handle
      type={handleType}
      position={side === "input" ? Position.Left : Position.Right}
      id={handleId}
      isConnectable={isEditable && takesNewWires}
      className="node-graph-pin"
      {...socketLookAttributes(pin.pin)}
      title={wireFit?.words ?? undefined}
      data-wire-fit={wireFit?.outcome}
      data-stream-facts={pin.stream_facts_words.length === 0 ? undefined : pin.stream_facts_words.join(" · ")}
      data-linked={isLinked || undefined}
      data-bundle={pin.bundle === null ? undefined : pin.bundle.is_open ? "open" : "closed"}
      data-converts-for-free-from={wireTypeKeyOfAFreeConversion ?? undefined}
    >
      {wireTypeKeyOfAFreeConversion !== null && <span aria-hidden className="node-graph-pin-wire-ring" data-pin-type={wireTypeKeyOfAFreeConversion} />}
      {opensItsPinCard && <NodeGraphPinCard side={side} pin={pin} isShut={isAWireDragged} target={<span aria-hidden className="absolute inset-0 rounded-full" data-node-graph-pin-card-target />} />}
    </Handle>
  );
}

/** The words of the value an unwired input holds, at its row's end, written as JSON for an input with no exact type. They are written from the store as each value arrives, so a value that changes draws no card again. */
const NodeGraphInputValueWords = memo(function NodeGraphInputValueWords({ address, pinType }: { address: InputAddress; pinType: PinType | null }) {
  const inputValues = useContext(NodeGraphInputValuesContext);
  const wordsElement = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const element = wordsElement.current;
    if (inputValues === null || element === null) return;
    return inputValues.watchValue(address, (shown) => {
      const words = (pinType === null ? wordsOfAValueOfNoType(shown.value) : valueWords(pinType, shown.value)) ?? "";
      element.textContent = words;
      element.title = words;
    });
  }, [inputValues, address, pinType]);
  return <span ref={wordsElement} className="min-w-0 truncate text-fg-3 tabular-nums empty:hidden" data-node-graph-input-value={address.input} />;
}, haveTheSameInputAndType);

/** Whether a row's value words name the same input of the same type, so a new reading's equal address keeps the words' watch. */
function haveTheSameInputAndType(before: { address: InputAddress; pinType: PinType | null }, after: { address: InputAddress; pinType: PinType | null }): boolean {
  return inputAddressKey(before.address) === inputAddressKey(after.address) && (before.pinType === after.pinType || jsonTextOf(before.pinType) === jsonTextOf(after.pinType));
}

/** The mark a card's control carries, so the canvas hides it while zoomed out past reading it. */
const INLINE_CONTROL_HOST_ATTRIBUTES = { [NODE_GRAPH_INLINE_CONTROL_ATTRIBUTE]: "" } as const;

/** A control's place in its row's field cell, as wide as the cell, so every field of the card's inputs is one width. */
const INLINE_CONTROL_CLASS_NAMES = "flex w-full min-w-0 justify-end";

/**
 * What an input's row shows of its value at its end: the control `takesAControl` gives it, or its value in words where the table
 * has none, and nothing for one that holds no value of its own. An input of a type only a wire carries shows only a control its
 * wire drives, such as a preview its node type names; one of a named type shows its type's name where the table has no control
 * for it.
 */
function NodeGraphInputValueOfTheRow({ pin }: { pin: NodePin }) {
  const isEditable = useContext(NodeGraphEditableContext);
  const controlled = takesAControl(pin);
  if (controlled !== null && controlled.driven_by !== null) {
    const pinType = controlled.declaration.pin_type;
    const noControl = pinTypeKeyOfTheType(pinType) === "named" ? <NodeGraphNamedTypeWords pinType={pinType} /> : null;
    return <InputControlMount input={controlled} surface="node" readOnly={!isEditable} fallback={null} noControl={noControl} className={INLINE_CONTROL_CLASS_NAMES} hostAttributes={INLINE_CONTROL_HOST_ATTRIBUTES} />;
  }
  if (pin.value_address === null) return null;
  const wordsOfTheValue = <NodeGraphInputValueWords address={pin.value_address} pinType={pin.pin?.pin_type ?? null} />;
  if (controlled === null) return wordsOfTheValue;
  return <InputControlMount input={controlled} surface="node" readOnly={!isEditable} fallback={wordsOfTheValue} className={INLINE_CONTROL_CLASS_NAMES} hostAttributes={INLINE_CONTROL_HOST_ATTRIBUTES} />;
}

/** The name of the named type an input takes, at its row's end, where no control draws the input. */
function NodeGraphNamedTypeWords({ pinType }: { pinType: PinType }) {
  return (
    <span className="min-w-0 truncate text-fg-3" data-node-graph-input-type-words>
      {pinTypeWords(pinType)}
    </span>
  );
}

/** A small mark beside a pin row's name, in `toneClassName`, saying `words` to a screen reader, as the pin's card says it while the pointer rests on the row; `markAttributes` name what it marks. */
function NodeGraphPinRowMark({ icon: Icon, words, toneClassName, markAttributes }: { icon: LucideIcon; words: string; toneClassName: string; markAttributes: Record<`data-${string}`, string> }) {
  return (
    <span className={cn("ml-1 flex shrink-0", toneClassName)} {...markAttributes}>
      <Icon className="size-2.5" strokeWidth={2} aria-label={words} />
    </span>
  );
}

/** The amber triangle beside the name of an input whose link the runtime warns of, saying each warning in its words; none on any other pin. */
function NodeGraphLinkWarningMark({ pin }: { pin: NodePin }) {
  const warningWords = (pin.link?.warnings ?? []).map((warning) => warning.words);
  if (warningWords.length === 0) return null;
  return <NodeGraphPinRowMark icon={TriangleAlert} words={warningWords.join("\n")} toneClassName="text-warn-text" markAttributes={{ "data-node-graph-link-warning": pin.name }} />;
}

/** What a screen reader hears of an input whose link the runtime converts for free, which its socket shows in two tones; none on any other pin. */
function NodeGraphFreeConversionWordsForAScreenReader({ pin }: { pin: NodePin }) {
  const words = freeConversionWords(pin.link, pin.pin);
  return words === null ? null : <span className="sr-only" data-node-graph-free-conversion={pin.name}>{words}</span>;
}

/** Whether a card draws a socket for `pin`: every pin a link may end or start at, as the runtime marks it. */
function takesASocket(pin: Pick<NodePin, "takes_a_wire">): boolean {
  return pin.takes_a_wire;
}

/** How deep a row sits on a card: a pin's own, an array's item, or a pin of an item of more than one pin. */
type NodeGraphRowDepth = 0 | 1 | 2;

/** An item of an array that holds one pin, drawn as that pin's row: the item's title in place of the pin's name, and its menu. */
interface NodeGraphElementOfOnePin {
  readonly title: string;
  readonly menu: ReactNode;
}

/** One element of a pin group's array on a card: its index and its rows. */
interface NodeGraphPinGroupElementRows {
  readonly slot: number;
  readonly rows: readonly NodePinRow[];
}

/**
 * What a card draws of its rows in turn: a pin's row, or a pin group's array on one side, with the row of its count input, which
 * its own row stands for, and the rows of each of its elements.
 */
type NodeGraphCardRowsInTurn =
  | { readonly kind: "row"; readonly row: NodePinRow }
  | { readonly kind: "array"; readonly group: string; readonly side: "input" | "output"; readonly count: NodePinRow | null; readonly elements: readonly NodeGraphPinGroupElementRows[] };

/**
 * `rows` in turn, the rows of each pin group on each side gathered as one array where its first row is, and each element's rows
 * as one of its elements. A group's count input joins its first array, and makes one where the group has no element, so a group
 * of no element is still drawn.
 */
function nodeGraphCardRowsInTurn(rows: readonly NodePinRow[]): NodeGraphCardRowsInTurn[] {
  type ArrayInTurn = Extract<NodeGraphCardRowsInTurn, { kind: "array" }>;
  const inTurn: NodeGraphCardRowsInTurn[] = [];
  for (const row of rows) {
    const slot = row.node_pin.slot;
    if (slot === null) {
      inTurn.push({ kind: "row", row });
      continue;
    }
    // A count input joins its group's first array, on either side, since its socket sits on the array's own row.
    const at = inTurn.findIndex((earlier) => earlier.kind === "array" && earlier.group === slot.group && (slot.kind === "count" || earlier.side === row.side));
    const earlier = inTurn[at];
    const array: ArrayInTurn = earlier?.kind === "array" ? earlier : { kind: "array", group: slot.group, side: row.side, count: null, elements: [] };
    let next: ArrayInTurn;
    if (slot.kind === "count") next = { ...array, count: row };
    else {
      const ofTheElement = array.elements.find((element) => element.slot === slot.slot);
      const others = array.elements.filter((element) => element !== ofTheElement);
      next = { ...array, elements: [...others, { slot: slot.slot, rows: [...(ofTheElement?.rows ?? []), row] }].sort((elementA, elementB) => elementA.slot - elementB.slot) };
    }
    if (at === -1) inTurn.push(next);
    else inTurn[at] = next;
  }
  return inTurn;
}

/** The most elements a pin group holds, as the runtime bounds its count input. */
const MOST_ELEMENTS_OF_A_PIN_GROUP = 64;

/** The classes of a small button on a card's row, as a fold or an array's add. */
const NODE_GRAPH_ROW_BUTTON_CLASS_NAMES = cn("nodrag flex size-4 shrink-0 items-center justify-center rounded-sm text-fg-3 outline-none hover:bg-hover hover:text-fg disabled:opacity-40", FULL_STRENGTH_FOCUS_RING_CLASS_NAMES);

/** The button on a pin group's row that adds an element after its last, as one Undo step; the card draws what the runtime then serves. */
function NodeGraphPinGroupAddButton({ group, elementCount, onEdited }: { group: string; elementCount: number; onEdited: (edit: NodeGraphArrayEdit) => void }) {
  const words = pinGroupAdditionWords(group);
  return (
    <button type="button" className={NODE_GRAPH_ROW_BUTTON_CLASS_NAMES} aria-label={words} title={words} disabled={elementCount >= MOST_ELEMENTS_OF_A_PIN_GROUP} onClick={() => onEdited({ kind: "add" })} data-node-graph-add-slot={group}>
      <Plus className="size-3" strokeWidth={2} aria-hidden />
    </button>
  );
}

/** The menu of an element of a pin group, which removes, duplicates or moves it, each as one Undo step. */
function NodeGraphPinGroupElementMenu({ group, slot, elementCount, onEdited }: { group: string; slot: number; elementCount: number; onEdited: (edit: NodeGraphArrayEdit) => void }) {
  const title = pinGroupElementWords({ slot });
  return (
    <span className="nodrag flex" data-node-graph-element-menu={title} data-node-graph-element-group={group}>
      <IconButtonMenu icon={Ellipsis} label={`More for ${title}`} size="compact">
        {arrayElementMenuItems(slot, elementCount, MOST_ELEMENTS_OF_A_PIN_GROUP).map((item) => (
          <MenuItem key={item.name} isDisabled={item.disabled} onChosen={() => onEdited(item.edit)} data-node-graph-element-edit={item.name}>
            {item.words}
          </MenuItem>
        ))}
      </IconButtonMenu>
    </span>
  );
}

/** What a card's header and pin rows draw of a node. */
type NodeGraphCardFaceNode = Pick<NodeGraphCanvasNode, "title" | "type_name" | "description" | "condition" | "inputs" | "outputs" | "is_collapsed" | "kind">;

/** A card's header and its rows, one full-width row per pin, outputs first, then the inputs; the canvas and a preview outside it both draw it, and `socketOfThePin` draws the socket of each pin that takes a wire. */
function NodeGraphCardHeaderAndPinRows({
  graphNode,
  beforeTheTitle = null,
  besideTheTitle = null,
  aboveTheRows = null,
  socketOfThePin,
  beforeABundlesName = () => null,
  afterAnArraysName = () => null,
  anElementsMenu = () => null,
  arePinCardsShut = false,
  pictureWiredInto = () => null,
}: {
  graphNode: NodeGraphCardFaceNode;
  /** What leads the header, as the canvas's button that collapses the card. */
  beforeTheTitle?: ReactNode;
  /** A tag in the header beside the one of its condition, as the canvas's on a card an agent added. */
  besideTheTitle?: ReactNode;
  /** What an open card draws between its header and its rows, as its node body. */
  aboveTheRows?: ReactNode;
  /** `takesNewWires` is false on a collapsed card, whose pins all meet at its header's edge. */
  socketOfThePin: (side: "input" | "output", pin: NodePin, takesNewWires: boolean, opensItsPinCard: boolean) => ReactNode;
  /** What leads a bundle pin's row, as the canvas's button that shows or folds its members. */
  beforeABundlesName?: (side: "input" | "output", pin: NodePin) => ReactNode;
  /** What follows a pin group's name on its array's row, as the canvas's button that adds an element. */
  afterAnArraysName?: (group: string, elementCount: number) => ReactNode;
  /** The menu at the end of an element's row, as the canvas's that removes, duplicates or moves it. */
  anElementsMenu?: (group: string, slot: number, elementCount: number) => ReactNode;
  /** True while no pin's card opens: in a preview outside the canvas, and while a wire is dragged on it, so a socket's words on how the wire fits are what shows. */
  arePinCardsShut?: boolean;
  /** What an input's row draws of the wire into it, before its field, as the live picture wired in. */
  pictureWiredInto?: (inputName: string) => ReactNode;
}) {
  const rows = nodePinRows(nodePinsShown(graphNode.inputs), nodePinsShown(graphNode.outputs));
  const [foldedKeys, setFoldedKeys] = useState<ReadonlySet<string>>(() => new Set());
  const isFolded = (key: string) => foldedKeys.has(key);
  const fold = (key: string) => setFoldedKeys((folded) => {
    const next = new Set(folded);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    return next;
  });
  const socketsMeetingTheRow = (rowsFolded: readonly NodePinRow[]) =>
    rowsFolded
      .filter((row) => takesASocket(row.node_pin))
      .map((row) => <Fragment key={`${row.side}:${nodePinRowKey(row.node_pin)}`}>{socketOfThePin(row.side, row.node_pin, false, true)}</Fragment>);
  // An input's row is two cells, its name and its field, as Unreal's Blueprint node lays them; on the card's grid they are
  // its first two columns, so every name and every field line up. A control too wide to sit beside its name goes under it.
  // In an array the rows keep the card's grid, each level of it indented, so its items' fields line up with every other
  // field; an item of one pin is that pin's row under the item's title, with its menu after the field.
  const pinRow = (row: NodePinRow, depth: NodeGraphRowDepth, asTheElement: NodeGraphElementOfOnePin | null = null) => {
    const pin = row.node_pin;
    const key = `${row.side}:${nodePinRowKey(pin)}`;
    const rowAttributes = {
      style: { minHeight: NODE_GRAPH_PIN_ROW_HEIGHT },
      "data-node-graph-pin-row": row.side,
      "data-node-graph-member": pin.member ?? undefined,
      "data-node-graph-pin-group": pin.slot?.group,
      "data-node-graph-slot": elementSlotOfThePin(pin)?.slot,
    };
    const rowElement =
      row.side === "output" ? (
        <div className={cn("relative col-start-4 flex items-center justify-end gap-1 py-0.5 pr-3 text-2xs text-fg-2", pin.member !== null && "pr-6", depth === 1 && "pr-6", depth === 2 && "pr-9")} {...rowAttributes}>
          {asTheElement?.menu}
          <NodeGraphPinName side="output" pin={pin} shownName={asTheElement?.title} />
          {pin.bundle !== null && beforeABundlesName("output", pin)}
          <NodeGraphFreeConversionWordsForAScreenReader pin={pin} />
          <NodeGraphLinkWarningMark pin={pin} />
          {takesASocket(pin) && socketOfThePin("output", pin, true, false)}
        </div>
      ) : (
        <div
          className={cn(
            "relative col-span-2 col-start-1 grid grid-cols-subgrid items-center gap-x-2 gap-y-1 py-0.5 pl-3 text-2xs text-fg-2",
            (pin.member !== null || depth === 1) && "pl-6",
            depth === 2 && "pl-9",
          )}
          data-node-graph-input-pill={pin.value_address === null ? undefined : pin.name}
          data-pin-type={pin.value_address === null ? undefined : pinTypeKey(pin.pin)}
          {...rowAttributes}
        >
          <span className="flex min-w-0 items-center self-center" data-node-graph-input-name-cell>
            {pin.bundle !== null && beforeABundlesName("input", pin)}
            <NodeGraphPinName side="input" pin={pin} shownName={asTheElement?.title} />
            <NodeGraphFreeConversionWordsForAScreenReader pin={pin} />
            <NodeGraphLinkWarningMark pin={pin} />
          </span>
          <span
            className="col-start-2 flex min-w-0 items-center justify-end gap-1 empty:hidden has-[[data-stacks-under-its-name]]:col-span-full"
            data-node-graph-input-field-cell
          >
            {pictureWiredInto(pin.name)}
            <NodeGraphInputValueOfTheRow pin={pin} />
            {asTheElement?.menu}
          </span>
          {takesASocket(pin) && socketOfThePin("input", pin, true, false)}
        </div>
      );
    return <NodeGraphPinCard key={key} side={row.side} pin={pin} isShut={arePinCardsShut} target={rowElement} />;
  };
  return (
    <>
      <div
        className="node-graph-card-header relative flex items-center gap-2 px-2"
        data-node-graph-sockets-meet={graphNode.is_collapsed || undefined}
        style={{ height: NODE_GRAPH_CARD_HEADER_HEIGHT }}
        title={graphNode.description ?? undefined}
        data-kind={graphNode.kind.look}
      >
        {beforeTheTitle}
        <NodeGraphCardKindMark kind={graphNode.kind} />
        <span className="min-w-0 flex-1 truncate text-xs font-semibold text-fg">
          {graphNode.title}
        </span>
        {graphNode.type_name !== null && (
          <span className="node-graph-card-type shrink-0 text-[10.5px]" data-node-graph-card-type={graphNode.type_name}>
            {graphNode.type_name}
          </span>
        )}
        <NodeGraphCardLanguageTag kind={graphNode.kind} />
        {besideTheTitle}
        <NodeGraphCardConditionTag condition={graphNode.condition} />
        {graphNode.is_collapsed && rows.filter((row) => takesASocket(row.node_pin)).map((row) => <Fragment key={`${row.side}:${nodePinRowKey(row.node_pin)}`}>{socketOfThePin(row.side, row.node_pin, false, true)}</Fragment>)}
      </div>
      {!graphNode.is_collapsed && aboveTheRows}
      {!graphNode.is_collapsed && rows.length > 0 && (
        // The rows on the card's grid: the inputs' names, their fields, a gap that takes what width is left, then the
        // outputs, each side filling its columns from the top in its own turn. The names' columns give way first, so the
        // card keeps within its widest and a label too long for it ends in an ellipsis.
        <div className="grid grid-flow-row-dense grid-cols-[minmax(0,max-content)_minmax(72px,max-content)_minmax(12px,1fr)_minmax(0,max-content)] items-start" style={{ paddingBlock: NODE_GRAPH_CARD_PIN_ROWS_PADDING }} data-node-graph-pin-rows>
          {nodeGraphCardRowsInTurn(rows).map((inTurn, index, allInTurn) => {
            if (inTurn.kind === "row") return pinRow(inTurn.row, 0);
            // A group whose slots hold pins on both sides draws an array on each; its buttons sit on the first only.
            const isTheGroupsFirstArray = !allInTurn.slice(0, index).some((earlier) => earlier.kind === "array" && earlier.group === inTurn.group);
            const side = inTurn.side;
            const arrayKey = `array:${side}:${inTurn.group}`;
            const allRows = inTurn.elements.flatMap((element) => element.rows);
            const count = new Set(allInTurn.flatMap((other) => (other.kind === "array" && other.group === inTurn.group ? other.elements.map((element) => element.slot) : []))).size;
            const isInput = side === "input";
            // An array's row reads as any pin's: its name where every name is, the words of its count where a field is, then
            // its add button and the chevron that folds it; its items sit a level in, under it.
            const arrayRow = (
              <div
                className={cn("relative items-center gap-x-2 py-0.5 text-2xs text-fg-2", isInput ? "col-span-2 grid grid-cols-subgrid pl-3" : "flex justify-end gap-1 pr-3")}
                style={{ minHeight: NODE_GRAPH_PIN_ROW_HEIGHT }}
                data-node-graph-array-row={inTurn.group}
                data-node-graph-sockets-meet={isFolded(arrayKey) || undefined}
              >
                {!isInput && <span className="text-fg-3 tabular-nums" data-node-graph-array-count={inTurn.group}>{pinGroupCountWords(count)}</span>}
                <span className={cn("truncate", !isInput && "order-last")}>{readableName(inTurn.group)}</span>
                <span className={cn("flex min-w-0 items-center justify-end gap-1", !isInput && "contents")}>
                  {isInput && <span className="truncate text-fg-3 tabular-nums" data-node-graph-array-count={inTurn.group}>{pinGroupCountWords(count)}</span>}
                  {isTheGroupsFirstArray && afterAnArraysName(inTurn.group, count)}
                  {inTurn.elements.length > 0 ? (
                    <NodeGraphFoldButton words={readableName(inTurn.group)} isOpen={!isFolded(arrayKey)} onFolded={() => fold(arrayKey)} data-node-graph-array-fold={inTurn.group} />
                  ) : (
                    // An array of no items has nothing to fold; the chevron's room stays, so its add button lines up with every other array's.
                    <span aria-hidden className="size-4 shrink-0" />
                  )}
                </span>
                {inTurn.count !== null && takesASocket(inTurn.count.node_pin) && socketOfThePin(inTurn.count.side, inTurn.count.node_pin, true, true)}
                {isFolded(arrayKey) && socketsMeetingTheRow(allRows)}
              </div>
            );
            // The count takes no wire, so the array's row opens its pin's card as the row of any input that takes none does.
            const countsRow = inTurn.count;
            const arrayRowOpeningTheCountsCard =
              countsRow !== null && !takesASocket(countsRow.node_pin) ? <NodeGraphPinCard side={countsRow.side} pin={countsRow.node_pin} isShut={arePinCardsShut} target={arrayRow} /> : arrayRow;
            return (
              <div key={arrayKey} className={cn(isInput ? "col-span-2 col-start-1 grid grid-cols-subgrid" : "col-start-4 flex flex-col")} data-node-graph-array={inTurn.group} data-node-graph-array-side={side}>
                {arrayRowOpeningTheCountsCard}
                {!isFolded(arrayKey) &&
                  inTurn.elements.map((element) => {
                    const title = pinGroupElementWords(element);
                    const elementKey = `${arrayKey}:${element.slot}`;
                    const menu = isTheGroupsFirstArray ? anElementsMenu(inTurn.group, element.slot, count) : null;
                    const [onlyRow] = element.rows;
                    if (element.rows.length === 1 && onlyRow !== undefined) {
                      return (
                        <div key={elementKey} className={cn(isInput ? "col-span-2 grid grid-cols-subgrid" : "flex flex-col")} data-node-graph-element={title}>
                          {pinRow(onlyRow, 1, { title, menu })}
                        </div>
                      );
                    }
                    return (
                      <div key={elementKey} className={cn(isInput ? "col-span-2 grid grid-cols-subgrid" : "flex flex-col")} data-node-graph-element={title}>
                        <div
                          className={cn("relative items-center gap-x-2 py-0.5 text-2xs text-fg-2", isInput ? "col-span-2 grid grid-cols-subgrid pl-6" : "flex justify-end gap-1 pr-6")}
                          style={{ minHeight: NODE_GRAPH_PIN_ROW_HEIGHT }}
                          data-node-graph-sockets-meet={isFolded(elementKey) || undefined}
                        >
                          <span className={cn("truncate", !isInput && "order-last")}>{title}</span>
                          <span className={cn("flex min-w-0 items-center justify-end gap-1", !isInput && "contents")}>
                            {menu}
                            <NodeGraphFoldButton words={title} isOpen={!isFolded(elementKey)} onFolded={() => fold(elementKey)} data-node-graph-element-fold={title} />
                          </span>
                          {isFolded(elementKey) && socketsMeetingTheRow(element.rows)}
                        </div>
                        {!isFolded(elementKey) && element.rows.map((row) => pinRow(row, 2))}
                      </div>
                    );
                  })}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

/** The chevron at the end of a pin group's row or one of its items', which folds its rows away. */
function NodeGraphFoldButton({ words, isOpen, onFolded, ...dataAttributes }: { words: string; isOpen: boolean; onFolded: () => void } & Record<`data-${string}`, string>) {
  return (
    <button type="button" className={NODE_GRAPH_ROW_BUTTON_CLASS_NAMES} aria-label={words} aria-expanded={isOpen} onClick={onFolded} {...dataAttributes}>
      {isOpen ? <ChevronDown className="size-3" strokeWidth={2} aria-hidden /> : <ChevronRight className="size-3" strokeWidth={2} aria-hidden />}
    </button>
  );
}

/** A pin's label on its row, ending in an ellipsis where the card has no room for all of it; its card says it whole. */
function NodeGraphPinName({ side, pin, shownName }: { side: "input" | "output"; pin: NodePin; shownName?: string | undefined }) {
  return (
    <span
      className={cn("truncate", side === "output" && "text-right")}
      {...(side === "input" ? { "data-node-graph-input-pin": nodePinRowKey(pin) } : { "data-node-graph-output-pin": nodePinRowKey(pin) })}
    >
      {shownName ?? nodePinLabel(pin)}
    </span>
  );
}

/** The chevron leading a bundle pin's row, which shows a row for each of its members or folds them back into the bundle's row. */
function NodeGraphBundleOpenButton({ nodeId, side, pin, onBundleOpened }: { nodeId: string; side: "input" | "output"; pin: NodePin; onBundleOpened: (nodeId: string, side: "input" | "output", pin: string, open: boolean) => void }) {
  const isOpen = pin.bundle?.is_open === true;
  return (
    <button
      type="button"
      className={cn("nodrag flex size-4 shrink-0 items-center justify-center rounded-sm text-fg-3 outline-none hover:bg-hover hover:text-fg", side === "input" ? "-ml-1 mr-0.5" : "-mr-1 ml-0.5", FULL_STRENGTH_FOCUS_RING_CLASS_NAMES)}
      aria-label={`${pin.name} members`}
      aria-expanded={isOpen}
      onClick={() => onBundleOpened(nodeId, side, pin.name, !isOpen)}
      data-node-graph-bundle-open={pin.name}
    >
      {isOpen ? <ChevronDown className="size-3" strokeWidth={2} aria-hidden /> : <ChevronRight className="size-3" strokeWidth={2} aria-hidden />}
    </button>
  );
}

/** Measures the card's pin sockets again whenever React Flow holds no place for one of them, which would leave its links undrawn and its pins unable to start a wire; React Flow measures a card only when its size changes. */
function useEveryPinSocketOfTheCardMeasured(nodeId: string, graphNode: NodeGraphCardFaceNode): RefObject<HTMLDivElement | null> {
  const reactFlowStore = useStoreApi<NodeGraphFlowNode, NodeGraphLinkFlowEdge>();
  const cardElement = useRef<HTMLDivElement>(null);
  const inputSocketIds = nodePinsShown(graphNode.inputs).filter(takesASocket).map((pin) => inputPinHandleId(nodePinRowKey(pin)));
  const outputSocketIds = nodePinsShown(graphNode.outputs).map((pin) => outputPinHandleId(nodePinRowKey(pin)));
  const isAPinSocketUnmeasured = useStore((state) => isAPinSocketOfTheCardUnmeasured(state.nodeLookup.get(nodeId)?.internals.handleBounds, inputSocketIds, outputSocketIds));
  useLayoutEffect(() => {
    if (!isAPinSocketUnmeasured) return;
    const flowNodeElement = cardElement.current?.closest<HTMLDivElement>(".react-flow__node");
    if (flowNodeElement === null || flowNodeElement === undefined) return;
    reactFlowStore.getState().updateNodeInternals(new Map([[nodeId, { id: nodeId, nodeElement: flowNodeElement, force: true }]]));
  }, [isAPinSocketUnmeasured, nodeId, reactFlowStore]);
  return cardElement;
}

/** A card on the canvas: its header, the body its node type's module draws, a row per pin and what it says of its condition; it is drawn again only when its node, its selection or what the canvas around it shares changes. */
export function NodeGraphCardView({ id, data, selected: isSelected }: NodeProps<NodeGraphCardFlowNode>) {
  const cardElement = useEveryPinSocketOfTheCardMeasured(id, data.graphNode);
  const cardAndFrameEditing = useContext(NodeGraphCardAndFrameEditingContext);
  const nodesFound = useContext(NodeGraphNodesFoundContext);
  const { graphNode } = data;
  const findLook = nodesFound.current_node_id === graphNode.node_id ? "current" : nodesFound.found_node_ids.has(graphNode.node_id) ? "found" : undefined;
  const conditionWords = conditionWordsTheCardShows(graphNode);
  const isEditable = useContext(NodeGraphEditableContext);
  const bodysNode = useMemo(() => (graphNode.node_type === null ? null : nodeOfABody(graphNode.node_type, graphNode.inputs)), [graphNode.node_type, graphNode.inputs]);
  const liveOutputOfTheCard = useContext(NodeGraphCardLiveOutputContext);
  const changeMarks = useContext(NodeGraphChangeMarksContext);
  const isAddedByAnAgent = changeMarks?.added_node_ids.has(graphNode.node_id) === true;
  const changedValues = changeMarks?.changed_values_by_node_id.get(graphNode.node_id) ?? [];
  const liveOutputShown = useNodeGraphCardLiveOutputShown(graphNode.node_id);
  const standingPictures = useContext(NodeGraphCardStandingPicturesContext);
  const figureOfTheCard = useContext(NodeGraphCardFigureContext);
  const drawsItsLiveOutputAtRest = standingPictures?.drawsItsLiveOutputAtRest(graphNode.node_id) === true;
  const isAWireDragged = useStore((state) => state.connection.inProgress);
  const arrayEditing = cardAndFrameEditing === null || !isEditable ? null : (group: string, edit: NodeGraphArrayEdit) => cardAndFrameEditing.onArrayEdited(graphNode.node_id, group, edit);
  return (
    <div
      ref={cardElement}
      onPointerEnter={liveOutputShown.onPointerEnter}
      onPointerLeave={liveOutputShown.onPointerLeave}
      className={cn(NODE_GRAPH_CARD_CLASS_NAMES, isSelected && "node-graph-card-selected")}
      style={{ minWidth: NODE_GRAPH_CARD_WIDTHS_PX.narrowest, maxWidth: NODE_GRAPH_CARD_WIDTHS_PX.widest }}
      data-node-graph-card={graphNode.node_id}
      data-selected={isSelected || undefined}
      data-found={findLook}
      data-condition={graphNode.condition.look}
      data-collapsed={graphNode.is_collapsed || undefined}
      data-subgraph={graphNode.subgraph ?? undefined}
      data-added-by-an-agent={isAddedByAnAgent || undefined}
      data-values-changed-by-an-agent={changedValues.length > 0 || undefined}
    >
      {(changedValues.length > 0 || figureOfTheCard !== null) && (
        <div className="node-graph-card-hung-above">
          {figureOfTheCard?.(graphNode.node_id)}
          {changedValues.length > 0 && <NodeGraphCardChangedValues changedValues={changedValues} canPutBack={changeMarks?.can_put_back === true} />}
        </div>
      )}
      <NodeGraphCardHeaderAndPinRows
        graphNode={graphNode}
        arePinCardsShut={isAWireDragged}
        pictureWiredInto={(inputName) => standingPictures?.wiredInto(graphNode.node_id, inputName)}
        besideTheTitle={isAddedByAnAgent && <NodeGraphCardAddedTag />}
        beforeTheTitle={
          cardAndFrameEditing !== null && (
            <button
              type="button"
              className={cn("nodrag -mr-1 flex size-4 shrink-0 items-center justify-center rounded-sm text-fg-3 outline-none hover:bg-hover hover:text-fg", FULL_STRENGTH_FOCUS_RING_CLASS_NAMES)}
              aria-label={`${graphNode.title} pins`}
              aria-expanded={!graphNode.is_collapsed}
              onClick={() => cardAndFrameEditing.onCardCollapsed(graphNode.node_id, !graphNode.is_collapsed)}
              data-node-graph-card-collapse={graphNode.node_id}
            >
              {graphNode.is_collapsed ? <ChevronRight className="size-3" strokeWidth={2} aria-hidden /> : <ChevronDown className="size-3" strokeWidth={2} aria-hidden />}
            </button>
          )
        }
        aboveTheRows={bodysNode !== null && <NodeBodyMount node={bodysNode} readOnly={!isEditable} />}
        socketOfThePin={(side, pin, takesNewWires, opensItsPinCard) => <NodeGraphPinSocket nodeId={graphNode.node_id} side={side} pin={pin} takesNewWires={takesNewWires} opensItsPinCard={opensItsPinCard} />}
        beforeABundlesName={(side, pin) => cardAndFrameEditing !== null && <NodeGraphBundleOpenButton nodeId={graphNode.node_id} side={side} pin={pin} onBundleOpened={cardAndFrameEditing.onBundleOpened} />}
        afterAnArraysName={(group, elementCount) => arrayEditing !== null && <NodeGraphPinGroupAddButton group={group} elementCount={elementCount} onEdited={(edit) => arrayEditing(group, edit)} />}
        anElementsMenu={(group, slot, elementCount) => arrayEditing !== null && <NodeGraphPinGroupElementMenu group={group} slot={slot} elementCount={elementCount} onEdited={(edit) => arrayEditing(group, edit)} />}
      />
      {liveOutputOfTheCard !== null && (liveOutputShown.isShown || drawsItsLiveOutputAtRest) && !graphNode.is_collapsed && (
        <div className={cn("nodrag", drawsItsLiveOutputAtRest ? "node-graph-card-live-output-at-rest" : "node-graph-card-live-output")} data-node-graph-card-live-output={graphNode.node_id}>
          {liveOutputOfTheCard(graphNode.node_id)}
        </div>
      )}
      {conditionWords !== null && !graphNode.is_collapsed && (
        <p
          className={`node-graph-card-condition-words w-0 min-w-full px-2.5 py-1.5 text-2xs leading-4 ${graphNode.condition.look === "failed" ? "text-danger-text" : "text-warn-text"}`}
          style={{ height: NODE_GRAPH_CARD_CONDITION_WORDS_HEIGHT }}
          title={conditionWords}
          data-node-graph-failure-words={graphNode.condition.look === "failed" ? "" : undefined}
          data-node-graph-not-ready-words={graphNode.condition.look === "not_ready" ? "" : undefined}
        >
          <span className="line-clamp-2 break-words">{conditionWords}</span>
        </p>
      )}
    </div>
  );
}

/** The tag at a card header's right saying its node failed, is not ready or is restarting; a healthy card has none. */
function NodeGraphCardConditionTag({ condition }: { condition: NodeGraphCardCondition }) {
  if (condition.look === "healthy") return null;
  if (condition.look === "restarting")
    return (
      <NodeGraphTag className="node-graph-card-condition-tag ml-auto shrink-0 bg-well font-medium text-fg-3" data-node-graph-condition-tag="restarting">
        Restarting
      </NodeGraphTag>
    );
  if (condition.look === "not_ready")
    return (
      <NodeGraphTag className="node-graph-card-condition-tag ml-auto flex shrink-0 items-center gap-1 bg-well font-medium text-warn-text" title={condition.not_ready_because} data-node-graph-condition-tag="not_ready">
        <TriangleAlert className="size-3" strokeWidth={1.75} aria-hidden />
        Not ready
      </NodeGraphTag>
    );
  return (
    <NodeGraphTag className="node-graph-card-condition-tag ml-auto flex shrink-0 items-center gap-1 bg-danger-soft font-medium text-danger-text" data-node-graph-condition-tag="failed">
      <SquareX className="size-3" strokeWidth={1.75} aria-hidden />
      Failed
    </NodeGraphTag>
  );
}

/** A port's mark beside its name outside the canvas, as Properties and the Library list ports: the socket a card draws for it, filled. */
export function NodeGraphPinMark({ pin }: { pin: StreamGraphPortPin | null }) {
  return <span aria-hidden className="node-graph-pin-mark" {...socketLookAttributes(pin)} />;
}

/** An input's mark beside its name outside the canvas, in a slot as wide as a socket: its `NodeGraphPinMark` where it takes a wire, else nothing, so the names of a list of inputs line up. */
export function NodeGraphPinMarkSlot({ pin, takesAWire }: { pin: StreamGraphPortPin | null; takesAWire: boolean }) {
  return <span className="node-graph-pin-mark-slot">{takesAWire && <NodeGraphPinMark pin={pin} />}</span>;
}

/** How much smaller than in the graph a card's preview is drawn. */
const NODE_GRAPH_CARD_PREVIEW_SCALE = 0.85;

/** The narrowest a card's preview is drawn, which a popover drawing one beside itself keeps room for. */
export const NODE_GRAPH_CARD_PREVIEW_NARROWEST_WIDTH_PX = Math.ceil(NODE_GRAPH_CARD_WIDTHS_PX.narrowest * NODE_GRAPH_CARD_PREVIEW_SCALE);

/** A node's card as the graph would draw it once placed, smaller and outside any canvas: its name and kind on the header and a row per pin, none linked. */
export function NodeGraphCardPreview({ title, kind, inputs, outputs }: { title: string; kind: NodeGraphCardKind; inputs: readonly NodePin[]; outputs: readonly NodePin[] }) {
  return (
    <div
      className={cn(NODE_GRAPH_CARD_CLASS_NAMES, "w-max")}
      style={{ zoom: NODE_GRAPH_CARD_PREVIEW_SCALE, minWidth: NODE_GRAPH_CARD_WIDTHS_PX.narrowest, maxWidth: `min(${NODE_GRAPH_CARD_WIDTHS_PX.widest}px, 100%)` }}
      data-condition="healthy"
      data-node-graph-card-preview={title}
    >
      <NodeGraphCardHeaderAndPinRows
        graphNode={{ title, type_name: null, description: null, condition: { look: "healthy" }, inputs, outputs, is_collapsed: false, kind }}
        arePinCardsShut
        socketOfThePin={(side, pin) => <span aria-hidden className="node-graph-pin node-graph-pin-of-a-preview" data-side={side} {...socketLookAttributes(pin.pin)} />}
      />
    </div>
  );
}
