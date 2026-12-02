import { Handle, Position, useStore, useStoreApi, type NodeProps } from "@xyflow/react";
import { cn } from "cn";
import { ChevronDown, ChevronRight, Ellipsis, Plus, SquareX, TriangleAlert, type LucideIcon } from "lucide-react";
import { Fragment, memo, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { inputAddressKey, type InputAddress } from "../../pin_model/node_inputs";
import { nodeOfABody, takesAControl } from "../../pin_model/controlled_inputs";
import { freeConversionWords } from "../../pin_model/node_input_link";
import { nodePinLabel, nodePinRowKey, nodePinRows, nodePinsShown, nodePinWordsBesideItsSlot, pinGroupElementWords, type NodePin, type NodePinRow } from "../../pin_model/node_pins";
import { IconButtonMenu, MenuItem } from "../menus";
import { valueWords, wordsOfAValueOfNoType } from "../../pin_model/value_words";
import type { PinFlow, PinType } from "../../pin_type_readings";
import { pinTypeKey, pinTypeWords, pinWords, type PinTypeKey } from "../../pin_model/pin_type_words";
import { jsonTextOf, type StreamGraphPortPin } from "../../studio_readings";
import { InputControlMount } from "../input_control_mount";
import { NodeBodyMount } from "../node_body_mount";
import { NodeGraphNodesFoundContext } from "../node_graph_find_bar";
import { FULL_STRENGTH_FOCUS_RING_CLASS_NAMES } from "../support/full_strength_focus_ring";
import { nodeGraphPinKey, type NodeGraphCardCondition, type NodeGraphCardKind, type NodeGraphCanvasNode } from "../support/node_graph_canvas_contract";
import { NodeGraphCardKindMark, NodeGraphCardLanguageTag } from "./node_card_kind_mark";
import { type NodeGraphCardFlowNode, type NodeGraphFlowNode, type NodeGraphLinkFlowEdge, inputPinHandleId, outputPinHandleId, connectionLookupKeyOfTheHandle, NodeGraphEditableContext, NodeGraphWireFitsContext, NodeGraphCardAndFrameEditingContext, NodeGraphInputValuesContext, NodeGraphCardLiveOutputContext, NODE_GRAPH_INLINE_CONTROL_ATTRIBUTE } from "../support/node_graph_flow_elements";
import { useNodeGraphCardLiveOutputShown } from "../support/use_node_graph_card_live_output";
import { NODE_GRAPH_CARD_FAILURE_WORDS_HEIGHT, NODE_GRAPH_CARD_HEADER_HEIGHT, NODE_GRAPH_CARD_PIN_ROWS_PADDING, NODE_GRAPH_PIN_ROW_HEIGHT } from "../support/node_graph_layout";
import { isAPinSocketOfTheCardUnmeasured } from "../support/node_graph_pin_socket_measurement";

/** What a pin shows while the pointer rests on it: its name, beside its slot on a pin of a pin group, its type and flow in words and the facts of its stream, then its description, then what the runtime marks on the link that feeds it: a conversion it makes for free, naming both types, and each warning in the runtime's words. */
function nodeGraphPinTooltip(pin: NodePin): string {
  const facts = [nodePinWordsBesideItsSlot(pin), pinWords(pin.pin), ...pin.stream_facts_words].join(" · ");
  const freeConversion = freeConversionWords(pin.link, pin.pin);
  return [facts, pin.description, freeConversion, ...(pin.link?.warnings ?? []).map((warning) => warning.words)].filter((line) => line !== null).join("\n");
}

/** The attributes a socket's shape and colour are picked by: its flow (round while it has none) and its type's key. */
function socketLookAttributes(pin: StreamGraphPortPin | null): { "data-pin-type": PinTypeKey; "data-pin-flow": PinFlow | undefined } {
  return { "data-pin-type": pinTypeKey(pin), "data-pin-flow": pin?.flow };
}

/** Why a card's node failed, when the card shows it under its pins. */
export function failureWordsTheCardShows(graphNode: Pick<NodeGraphCanvasNode, "condition">): string | null {
  return graphNode.condition.look === "failed" ? graphNode.condition.failed_because : null;
}

/** The narrowest and the widest a card is drawn, in the canvas and in a preview outside it. */
const NODE_GRAPH_CARD_WIDTHS_PX = { narrowest: 180, widest: 360 } as const;

/** The box every card is drawn in, in the canvas and in a preview outside it. */
const NODE_GRAPH_CARD_CLASS_NAMES = "node-graph-card relative";

/** A pin's socket at the card's edge, shaped by its flow and coloured by its type, filled while a link joins it, and ringed in the wire's type where the runtime converts that link for free. */
function NodeGraphPinSocket({
  nodeId,
  side,
  pin,
  takesNewWires,
}: {
  nodeId: string;
  side: "input" | "output";
  pin: NodePin;
  /** False on a collapsed card, whose pins all meet at its header's edge, so no one pin can be told apart to wire. */
  takesNewWires: boolean;
}) {
  const isEditable = useContext(NodeGraphEditableContext);
  const wireFit = useContext(NodeGraphWireFitsContext)?.get(nodeGraphPinKey(nodeId, side, pin.name, pin.member));
  const handleType = side === "input" ? "target" : "source";
  const handleId = side === "input" ? inputPinHandleId(nodePinRowKey(pin)) : outputPinHandleId(nodePinRowKey(pin));
  // A socket is drawn again only when it gains its first link or loses its last; `useNodeConnections` would draw it
  // again for every link it gains or loses.
  const isLinked = useStore((state) => state.connectionLookup.has(connectionLookupKeyOfTheHandle(nodeId, handleType, handleId)));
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
      title={wireFit?.words ?? nodeGraphPinTooltip(pin)}
      data-wire-fit={wireFit?.outcome}
      data-stream-facts={pin.stream_facts_words.length === 0 ? undefined : pin.stream_facts_words.join(" · ")}
      data-linked={isLinked || undefined}
      data-bundle={pin.bundle === null ? undefined : pin.bundle.is_open ? "open" : "closed"}
      data-converts-for-free-from={wireTypeKeyOfAFreeConversion ?? undefined}
      data-empty-slot={pin.slot?.is_the_empty_slot === true || undefined}
    >
      {wireTypeKeyOfAFreeConversion !== null && <span aria-hidden className="node-graph-pin-wire-ring" data-pin-type={wireTypeKeyOfAFreeConversion} />}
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
  return <span ref={wordsElement} className="ml-auto max-w-1/2 min-w-0 truncate pl-2 text-fg-3 tabular-nums empty:hidden" data-node-graph-input-value={address.input} />;
}, haveTheSameInputAndType);

/** Whether a row's value words name the same input of the same type, so a new reading's equal address keeps the words' watch. */
function haveTheSameInputAndType(before: { address: InputAddress; pinType: PinType | null }, after: { address: InputAddress; pinType: PinType | null }): boolean {
  return inputAddressKey(before.address) === inputAddressKey(after.address) && (before.pinType === after.pinType || jsonTextOf(before.pinType) === jsonTextOf(after.pinType));
}

/** The mark a card's control carries, so the canvas hides it while zoomed out past reading it. */
const INLINE_CONTROL_HOST_ATTRIBUTES = { [NODE_GRAPH_INLINE_CONTROL_ATTRIBUTE]: "" } as const;

/** A control's place at its row's end. A control that is one number field fills its input's pill, so its place keeps the width it would take, holding the card as wide. */
const INLINE_CONTROL_CLASS_NAMES = "ml-auto shrink-0 pl-2 has-[[data-fills-the-pill]]:w-[88px]";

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
    const noControl = pinType.type === "named" ? <NodeGraphNamedTypeWords pinType={pinType} /> : null;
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
    <span className="ml-auto max-w-1/2 min-w-0 truncate pl-2 text-fg-3" data-node-graph-input-type-words>
      {pinTypeWords(pinType)}
    </span>
  );
}

/** A small mark beside a pin row's name, in `toneClassName`, saying `words` while the pointer rests on it and to a screen reader; `markAttributes` name what it marks. */
function NodeGraphPinRowMark({ icon: Icon, words, toneClassName, markAttributes }: { icon: LucideIcon; words: string; toneClassName: string; markAttributes: Record<`data-${string}`, string> }) {
  return (
    <span className={cn("ml-1 flex shrink-0", toneClassName)} title={words} {...markAttributes}>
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

/** One element of a pin group's array on a card: the slot's index, whether it is the empty one a group that follows its wires keeps last, and its rows. */
interface NodeGraphPinGroupElementRows {
  readonly slot: number;
  readonly is_the_empty_slot: boolean;
  readonly rows: readonly NodePinRow[];
}

/** What a card draws of its rows in turn: a pin's row, or a pin group's array of the rows of each of its slots. */
type NodeGraphCardRowsInTurn =
  | { readonly kind: "row"; readonly row: NodePinRow }
  | { readonly kind: "array"; readonly group: string; readonly slots: NonNullable<NodePin["slot"]>["slots"]; readonly elements: readonly NodeGraphPinGroupElementRows[] };

/** `rows` in turn, each run of rows of one pin group on one side gathered as its array, and each slot's rows as one of its elements. */
function nodeGraphCardRowsInTurn(rows: readonly NodePinRow[]): NodeGraphCardRowsInTurn[] {
  const inTurn: NodeGraphCardRowsInTurn[] = [];
  for (const row of rows) {
    const slot = row.node_pin.slot;
    const last = inTurn.at(-1);
    if (slot === null) {
      inTurn.push({ kind: "row", row });
      continue;
    }
    const array = last?.kind === "array" && last.group === slot.group && last.elements[0]?.rows[0]?.side === row.side ? last : null;
    const elements = array === null ? [] : [...array.elements];
    const element = elements.at(-1);
    if (element !== undefined && element.slot === slot.slot) elements[elements.length - 1] = { ...element, rows: [...element.rows, row] };
    else elements.push({ slot: slot.slot, is_the_empty_slot: slot.is_the_empty_slot, rows: [row] });
    const next: NodeGraphCardRowsInTurn = { kind: "array", group: slot.group, slots: slot.slots, elements };
    if (array === null) inTurn.push(next);
    else inTurn[inTurn.length - 1] = next;
  }
  return inTurn;
}

/** The most slots a group whose count is set holds, as the runtime bounds its count input. */
const MOST_SLOTS_OF_A_GROUP_WHOSE_COUNT_IS_SET = 64;

/** The count input of the pin group `group` whose count is set, and how many slots it holds, where the canvas takes edits and the count is not wired; `null` elsewhere. */
function useCountOfThePinGroup(graphNode: Pick<NodeGraphCanvasNode, "inputs" | "outputs">, group: string, slots: NonNullable<NodePin["slot"]>["slots"]): { slotCount: number; setTheCount: (count: number) => void } | null {
  const isEditable = useContext(NodeGraphEditableContext);
  const inputValues = useContext(NodeGraphInputValuesContext);
  if (slots !== "set_by_the_input_of_the_groups_name" || !isEditable || inputValues === null) return null;
  const countAddress = graphNode.inputs.find((input) => input.name === group && input.slot === null)?.value_address ?? null;
  if (countAddress === null) return null;
  const slotCount = 1 + Math.max(...[...graphNode.inputs, ...graphNode.outputs].map((other) => (other.slot?.group === group ? other.slot.slot : -1)));
  return { slotCount, setTheCount: (count: number) => inputValues.beginGesture(countAddress, "commit").release(count) };
}

/** The classes of a small button on a card's row, as a fold or an array's add. */
const NODE_GRAPH_ROW_BUTTON_CLASS_NAMES = cn("nodrag flex size-4 shrink-0 items-center justify-center rounded-sm text-fg-3 outline-none hover:bg-hover hover:text-fg disabled:opacity-40", FULL_STRENGTH_FOCUS_RING_CLASS_NAMES);

/**
 * The button on a pin group's row that adds a slot after its last, one commit of the group's count input, so one Undo step; none on a
 * group that follows its wires, where the count is wired or the canvas takes no edits. The runtime decides the slots from the count,
 * and the card draws what it then serves.
 */
function NodeGraphPinGroupAddButton({ graphNode, group, slots }: { graphNode: Pick<NodeGraphCanvasNode, "inputs" | "outputs">; group: string; slots: NonNullable<NodePin["slot"]>["slots"] }) {
  const count = useCountOfThePinGroup(graphNode, group, slots);
  if (count === null) return null;
  const words = `Add ${pinGroupElementWords({ group, slot: count.slotCount })}`;
  return (
    <button type="button" className={NODE_GRAPH_ROW_BUTTON_CLASS_NAMES} aria-label={words} title={words} disabled={count.slotCount >= MOST_SLOTS_OF_A_GROUP_WHOSE_COUNT_IS_SET} onClick={() => count.setTheCount(count.slotCount + 1)} data-node-graph-add-slot={group}>
      <Plus className="size-3" strokeWidth={2} aria-hidden />
    </button>
  );
}

/** The menu of the last element of a pin group whose count is set, which removes it, one commit of the group's count input; none on any other element. */
function NodeGraphPinGroupElementMenu({ graphNode, group, slots, slot }: { graphNode: Pick<NodeGraphCanvasNode, "inputs" | "outputs">; group: string; slots: NonNullable<NodePin["slot"]>["slots"]; slot: number }) {
  const count = useCountOfThePinGroup(graphNode, group, slots);
  if (count === null || slot !== count.slotCount - 1 || count.slotCount <= 1) return null;
  const title = pinGroupElementWords({ group, slot });
  return (
    <span className="nodrag flex" data-node-graph-element-menu={title}>
      <IconButtonMenu icon={Ellipsis} label={`More for ${title}`} size="compact">
        <MenuItem onChosen={() => count.setTheCount(count.slotCount - 1)} data-node-graph-remove-slot={group}>
          Remove {title}
        </MenuItem>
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
  aboveTheRows = null,
  socketOfThePin,
  beforeABundlesName = () => null,
  afterAnArraysName = () => null,
  anElementsMenu = () => null,
}: {
  graphNode: NodeGraphCardFaceNode;
  /** What leads the header, as the canvas's button that collapses the card. */
  beforeTheTitle?: ReactNode;
  /** What an open card draws between its header and its rows, as its node body. */
  aboveTheRows?: ReactNode;
  /** `takesNewWires` is false on a collapsed card, whose pins all meet at its header's edge. */
  socketOfThePin: (side: "input" | "output", pin: NodePin, takesNewWires: boolean) => ReactNode;
  /** What leads a bundle pin's row, as the canvas's button that shows or folds its members. */
  beforeABundlesName?: (side: "input" | "output", pin: NodePin) => ReactNode;
  /** What follows a pin group's name on its array's row, as the canvas's button that adds a slot to a group whose count is set. */
  afterAnArraysName?: (group: string, slots: NonNullable<NodePin["slot"]>["slots"]) => ReactNode;
  /** The menu at the end of an element's row, as the canvas's that removes the last slot of a group whose count is set. */
  anElementsMenu?: (group: string, slots: NonNullable<NodePin["slot"]>["slots"], slot: number) => ReactNode;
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
      .map((row) => <Fragment key={`${row.side}:${nodePinRowKey(row.node_pin)}`}>{socketOfThePin(row.side, row.node_pin, false)}</Fragment>);
  const pinRow = (row: NodePinRow, isInAnElement: boolean) => (
    <div
      key={`${row.side}:${nodePinRowKey(row.node_pin)}`}
      className={cn(
        "relative flex items-center px-3 py-0.5 text-2xs text-fg-2",
        row.side === "output" && "justify-end",
        row.node_pin.member !== null && (row.side === "input" ? "pl-6" : "pr-6"),
        isInAnElement && (row.side === "input" ? "pl-8" : "pr-8"),
        row.node_pin.slot?.is_the_empty_slot === true && "text-fg-3",
      )}
      style={{ minHeight: NODE_GRAPH_PIN_ROW_HEIGHT }}
      data-node-graph-pin-row={row.side}
      data-node-graph-member={row.node_pin.member ?? undefined}
      data-node-graph-pin-group={row.node_pin.slot?.group}
      data-node-graph-slot={row.node_pin.slot?.slot}
      data-node-graph-empty-slot={row.node_pin.slot?.is_the_empty_slot === true || undefined}
    >
      {row.side === "input" && row.node_pin.bundle !== null && beforeABundlesName(row.side, row.node_pin)}
      {row.side === "input" && row.node_pin.value_address !== null ? (
        <NodeGraphInputPill pin={row.node_pin} />
      ) : (
        <>
          <NodeGraphPinName side={row.side} pin={row.node_pin} />
          {row.side === "output" && row.node_pin.bundle !== null && beforeABundlesName(row.side, row.node_pin)}
          <NodeGraphFreeConversionWordsForAScreenReader pin={row.node_pin} />
          <NodeGraphLinkWarningMark pin={row.node_pin} />
          {row.side === "input" && <NodeGraphInputValueOfTheRow pin={row.node_pin} />}
        </>
      )}
      {takesASocket(row.node_pin) && socketOfThePin(row.side, row.node_pin, true)}
    </div>
  );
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
        <NodeGraphCardConditionTag condition={graphNode.condition} />
        {graphNode.is_collapsed && rows.filter((row) => takesASocket(row.node_pin)).map((row) => <Fragment key={`${row.side}:${nodePinRowKey(row.node_pin)}`}>{socketOfThePin(row.side, row.node_pin, false)}</Fragment>)}
      </div>
      {!graphNode.is_collapsed && aboveTheRows}
      {!graphNode.is_collapsed && rows.length > 0 && (
        <div style={{ paddingBlock: NODE_GRAPH_CARD_PIN_ROWS_PADDING }}>
          {nodeGraphCardRowsInTurn(rows).map((inTurn, index, allInTurn) => {
            if (inTurn.kind === "row") return pinRow(inTurn.row, false);
            // A group whose slots hold pins on both sides draws an array on each; its buttons sit on the first only.
            const isTheGroupsFirstArray = !allInTurn.slice(0, index).some((earlier) => earlier.kind === "array" && earlier.group === inTurn.group);
            const side = inTurn.elements[0]?.rows[0]?.side ?? "input";
            const arrayKey = `array:${side}:${inTurn.group}`;
            const allRows = inTurn.elements.flatMap((element) => element.rows);
            const count = inTurn.elements.filter((element) => !element.is_the_empty_slot).length;
            return (
              <div key={arrayKey} className="flex flex-col" data-node-graph-array={inTurn.group} data-node-graph-array-side={side}>
                <div className="relative flex items-center gap-1 px-3 py-0.5 text-2xs font-medium text-fg" style={{ minHeight: NODE_GRAPH_PIN_ROW_HEIGHT }} data-node-graph-sockets-meet={isFolded(arrayKey) || undefined}>
                  <NodeGraphFoldButton words={inTurn.group} isOpen={!isFolded(arrayKey)} onFolded={() => fold(arrayKey)} data-node-graph-array-fold={inTurn.group} />
                  <span className="truncate">{inTurn.group}</span>
                  <span className="font-normal text-fg-3 tabular-nums" data-node-graph-array-count={inTurn.group}>
                    {count}
                  </span>
                  <span className="ml-auto flex">{isTheGroupsFirstArray && afterAnArraysName(inTurn.group, inTurn.slots)}</span>
                  {isFolded(arrayKey) && socketsMeetingTheRow(allRows)}
                </div>
                {!isFolded(arrayKey) && (
                  <div className="relative flex flex-col py-0.5 before:absolute before:inset-x-1.5 before:inset-y-0 before:rounded-md before:bg-well">
                    {inTurn.elements.map((element) => {
                      const title = pinGroupElementWords({ group: inTurn.group, slot: element.slot });
                      const elementKey = `${arrayKey}:${element.slot}`;
                      return (
                        <Fragment key={elementKey}>
                          <div
                            className={cn("relative flex items-center gap-1 py-0.5 pr-3 pl-4 text-2xs font-medium", element.is_the_empty_slot ? "text-fg-3" : "text-fg")}
                            style={{ minHeight: NODE_GRAPH_PIN_ROW_HEIGHT }}
                            data-node-graph-element={title}
                            data-node-graph-sockets-meet={isFolded(elementKey) || undefined}
                          >
                            <NodeGraphFoldButton words={title} isOpen={!isFolded(elementKey)} onFolded={() => fold(elementKey)} data-node-graph-element-fold={title} />
                            <span className="truncate">{title}</span>
                            <span className="ml-auto flex">{isTheGroupsFirstArray && anElementsMenu(inTurn.group, inTurn.slots, element.slot)}</span>
                            {isFolded(elementKey) && socketsMeetingTheRow(element.rows)}
                          </div>
                          {!isFolded(elementKey) && element.rows.map((row) => pinRow(row, true))}
                        </Fragment>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

/** The chevron leading a pin group's row or one of its elements', which folds its rows away. */
function NodeGraphFoldButton({ words, isOpen, onFolded, ...dataAttributes }: { words: string; isOpen: boolean; onFolded: () => void } & Record<`data-${string}`, string>) {
  return (
    <button type="button" className={cn(NODE_GRAPH_ROW_BUTTON_CLASS_NAMES, "-ml-1")} aria-label={words} aria-expanded={isOpen} onClick={onFolded} {...dataAttributes}>
      {isOpen ? <ChevronDown className="size-3" strokeWidth={2} aria-hidden /> : <ChevronRight className="size-3" strokeWidth={2} aria-hidden />}
    </button>
  );
}

/** A pin's name on its row, telling its type, description and stream facts while the pointer rests on it. */
function NodeGraphPinName({ side, pin }: { side: "input" | "output"; pin: NodePin }) {
  return (
    <span
      className={cn("truncate", side === "output" && "text-right")}
      {...(side === "input" ? { "data-node-graph-input-pin": nodePinRowKey(pin) } : { "data-node-graph-output-pin": nodePinRowKey(pin) })}
      title={nodeGraphPinTooltip(pin)}
    >
      {nodePinLabel(pin)}
    </span>
  );
}

/**
 * An unwired input's name and value in one pill, as in Properties: the name on the left and the value on the right. A control
 * that is one number field fills the whole pill under the name, so a drag anywhere past the name moves the number, and a
 * ranged number fills grey as far as it lies across its range, as in Properties. A value of several parts or a list keeps the
 * control's width beside the name, so the card stays narrow, and the pill grows as tall as it.
 */
function NodeGraphInputPill({ pin }: { pin: NodePin }) {
  return (
    <div
      className="relative flex min-h-5 min-w-0 flex-1 items-center rounded-[5px] bg-well pr-1.5 pl-2 in-data-[node-graph-array]:bg-studio-control has-[[data-stacks-under-its-name]]:py-1 [--node-pill-name-room:50%] [--node-pill-range-fill:color-mix(in_oklab,var(--fg)_10%,transparent)]"
      data-pin-type={pinTypeKey(pin.pin)}
      data-node-graph-input-pill={pin.name}
    >
      <span className="relative z-10 flex max-w-1/2 min-w-0 items-center">
        <NodeGraphPinName side="input" pin={pin} />
      </span>
      <NodeGraphFreeConversionWordsForAScreenReader pin={pin} />
      <NodeGraphLinkWarningMark pin={pin} />
      <NodeGraphInputValueOfTheRow pin={pin} />
    </div>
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
  const failureWords = failureWordsTheCardShows(graphNode);
  const isEditable = useContext(NodeGraphEditableContext);
  const bodysNode = useMemo(() => (graphNode.node_type === null ? null : nodeOfABody(graphNode.node_type, graphNode.inputs)), [graphNode.node_type, graphNode.inputs]);
  const liveOutputOfTheCard = useContext(NodeGraphCardLiveOutputContext);
  const liveOutputShown = useNodeGraphCardLiveOutputShown(graphNode.node_id);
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
    >
      <NodeGraphCardHeaderAndPinRows
        graphNode={graphNode}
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
        socketOfThePin={(side, pin, takesNewWires) => <NodeGraphPinSocket nodeId={graphNode.node_id} side={side} pin={pin} takesNewWires={takesNewWires} />}
        beforeABundlesName={(side, pin) => cardAndFrameEditing !== null && <NodeGraphBundleOpenButton nodeId={graphNode.node_id} side={side} pin={pin} onBundleOpened={cardAndFrameEditing.onBundleOpened} />}
        afterAnArraysName={(group, slots) => <NodeGraphPinGroupAddButton graphNode={graphNode} group={group} slots={slots} />}
        anElementsMenu={(group, slots, slot) => <NodeGraphPinGroupElementMenu graphNode={graphNode} group={group} slots={slots} slot={slot} />}
      />
      {liveOutputOfTheCard !== null && liveOutputShown.isShown && !graphNode.is_collapsed && (
        <div className="node-graph-card-live-output nodrag" data-node-graph-card-live-output={graphNode.node_id}>
          {liveOutputOfTheCard(graphNode.node_id)}
        </div>
      )}
      {failureWords !== null && !graphNode.is_collapsed && (
        <p
          className="node-graph-card-failure-words w-0 min-w-full px-2.5 py-1.5 text-2xs leading-4 text-danger-text"
          style={{ height: NODE_GRAPH_CARD_FAILURE_WORDS_HEIGHT }}
          title={failureWords}
          data-node-graph-failure-words
        >
          <span className="line-clamp-2 break-words">{failureWords}</span>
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
      <span className="node-graph-card-condition-tag ml-auto shrink-0 rounded-sm bg-well px-1.5 text-[10px] leading-4 font-medium text-fg-3" data-node-graph-condition-tag="restarting">
        Restarting
      </span>
    );
  if (condition.look === "not_ready")
    return (
      <span
        className="node-graph-card-condition-tag ml-auto flex shrink-0 items-center gap-1 rounded-sm bg-well px-1.5 text-[10px] leading-4 font-medium text-warn-text"
        title={condition.not_ready_because}
        data-node-graph-condition-tag="not_ready"
      >
        <TriangleAlert className="size-3" strokeWidth={1.75} aria-hidden />
        Not ready
      </span>
    );
  return (
    <span className="node-graph-card-condition-tag ml-auto flex shrink-0 items-center gap-1 rounded-sm bg-danger-soft px-1.5 text-[10px] leading-4 font-medium text-danger-text" data-node-graph-condition-tag="failed">
      <SquareX className="size-3" strokeWidth={1.75} aria-hidden />
      Failed
    </span>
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
        socketOfThePin={(side, pin) => <span aria-hidden className="node-graph-pin node-graph-pin-of-a-preview" data-side={side} {...socketLookAttributes(pin.pin)} />}
      />
    </div>
  );
}
