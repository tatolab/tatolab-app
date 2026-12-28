import type { NodeGraphCanvasEditAnswer, NodeGraphWireLetGo } from "@tatolab/tato-app-view-sdk/design_system/support/node_graph_canvas_contract";
import { ActionButton } from "@tatolab/tato-app-view-sdk/design_system/action_button";
import { IconButton } from "@tatolab/tato-app-view-sdk/design_system/icon_button";
import { X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CompGraphEditRefusal, SuggestedGraphEditToSend } from "../shared/comp_graph_edit_sending";
import { toTheCanvasPixel } from "../shared/comp_graph_edits";
import { nameInWords, nodeTypeClassName } from "../shared/node_words";
import { useTakingTheSuggestedEdit } from "../shared/taking_the_suggested_edit";

const CARD_WIDTH_PX = 320;
/** How far the card stays from the graph's edges, and from the point the wire was let go at, so it covers neither the socket nor its name. */
const CARD_GAP_PX = 8;
const CARD_GAP_FROM_THE_DROP_PX = 14;

/** Half of a small card, so a node placed halfway along a wire has the wire's middle under its own. */
const HALF_OF_A_PLACED_CARD = { x: 95, y: 40 };

/** The one node type a suggested edit places, `null` when it places none or several. */
function nodeTypeTheSuggestedEditPlaces({ edit }: SuggestedGraphEditToSend): string | null {
  const placed = edit.operations.flatMap((operation) => (operation.operation === "add_node" ? [operation.type] : []));
  return placed.length === 1 ? (placed[0] ?? null) : null;
}

/** What the button that takes a suggested edit says: the node it inserts between the two pins, named by its type in words. */
function wordsThatTakeTheSuggestedEdit(suggested: SuggestedGraphEditToSend): string {
  const nodeType = nodeTypeTheSuggestedEditPlaces(suggested);
  return nodeType === null ? "Apply the fix" : `Insert ${nameInWords(nodeTypeClassName(nodeType))}`;
}

/** `suggested` with the one node it places set down halfway along the wire refused, under the same key; every operation else, and a place the runtime gave, as it named them. */
export function suggestedEditPlacedOnTheWire(suggested: SuggestedGraphEditToSend, halfwayAlongTheWire: NodeGraphWireLetGo["halfway_along_the_wire"]): SuggestedGraphEditToSend {
  if (nodeTypeTheSuggestedEditPlaces(suggested) === null) return suggested;
  const position = toTheCanvasPixel({ x: halfwayAlongTheWire.x - HALF_OF_A_PLACED_CARD.x, y: halfwayAlongTheWire.y - HALF_OF_A_PLACED_CARD.y });
  return {
    ...suggested,
    edit: {
      ...suggested.edit,
      operations: suggested.edit.operations.map((operation) => (operation.operation !== "add_node" || (operation.studio ?? null) !== null ? operation : { ...operation, studio: { position } })),
    },
  };
}

/**
 * The card beside a pin a wire was let go of on when the runtime refused the link: why, in its words, and a button that inserts the node it names between the two
 * pins, wired on both sides as one Undo step. Escape, a press or a scroll outside it, or its Dismiss puts it away.
 */
export function CompGraphRefusedWireCard({
  refusal,
  wireLetGo,
  sendTheSuggestedEdit,
  onPutAway,
}: {
  refusal: CompGraphEditRefusal;
  wireLetGo: NodeGraphWireLetGo;
  sendTheSuggestedEdit: (suggested: SuggestedGraphEditToSend) => Promise<NodeGraphCanvasEditAnswer>;
  onPutAway: () => void;
}) {
  const card = useRef<HTMLDivElement>(null);
  const { isTheFixBeingApplied, takeTheFix } = useTakingTheSuggestedEdit(sendTheSuggestedEdit);
  const { suggestedEdit } = refusal;
  const { x, y } = wireLetGo.at.in_the_element;
  const [top, setTop] = useState(y + CARD_GAP_FROM_THE_DROP_PX);
  useLayoutEffect(() => {
    const height = card.current?.offsetHeight ?? 0;
    const graphHeight = card.current?.offsetParent?.clientHeight ?? 0;
    const fitsUnderTheDrop = graphHeight === 0 || y + CARD_GAP_FROM_THE_DROP_PX + height + CARD_GAP_PX <= graphHeight;
    setTop(fitsUnderTheDrop ? y + CARD_GAP_FROM_THE_DROP_PX : Math.max(CARD_GAP_PX, y - CARD_GAP_FROM_THE_DROP_PX - height));
  }, [y, refusal]);
  useEffect(() => {
    const putAwayFromOutside = (event: Event) => {
      if (event.target instanceof Node && card.current?.contains(event.target) === true) return;
      onPutAway();
    };
    const putAwayOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onPutAway();
    };
    document.addEventListener("pointerdown", putAwayFromOutside, true);
    document.addEventListener("wheel", putAwayFromOutside, { capture: true, passive: true });
    document.addEventListener("keydown", putAwayOnEscape, true);
    return () => {
      document.removeEventListener("pointerdown", putAwayFromOutside, true);
      document.removeEventListener("wheel", putAwayFromOutside, true);
      document.removeEventListener("keydown", putAwayOnEscape, true);
    };
  }, [onPutAway]);
  return (
    <div
      ref={card}
      role="alert"
      className="absolute z-20 flex flex-col gap-2 rounded-lg border border-line-strong bg-raised p-3 text-xs shadow-(--shadow-pop)"
      style={{
        left: `max(${CARD_GAP_PX}px, min(${x}px, calc(100% - ${CARD_WIDTH_PX + CARD_GAP_PX}px)))`,
        top,
        width: `min(${CARD_WIDTH_PX}px, calc(100% - ${2 * CARD_GAP_PX}px))`,
      }}
      data-comp-graph-refused-wire={suggestedEdit === null ? "words_alone" : "with_a_suggested_edit"}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1 break-words whitespace-pre-line text-fg select-text">
          <span className="block font-medium text-danger-text">{refusal.lead.replace(/:$/, "")}</span>
          {refusal.words}
        </div>
        <IconButton icon={X} label="Dismiss" size="compact" onPressed={onPutAway} data-comp-graph-refused-wire-action="dismiss" />
      </div>
      {suggestedEdit !== null && (
        <span className="self-start">
          <ActionButton
            size="small"
            tooltip="Places it between the two pins and wires both sides, as one step Undo takes back."
            disabledReason={isTheFixBeingApplied ? "Applying the fix…" : null}
            onPressed={() => takeTheFix(suggestedEditPlacedOnTheWire(suggestedEdit, wireLetGo.halfway_along_the_wire))}
            data-suggested-graph-edit="take"
          >
            {wordsThatTakeTheSuggestedEdit(suggestedEdit)}
          </ActionButton>
        </span>
      )}
    </div>
  );
}
