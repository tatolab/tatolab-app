// Where a node made from another lands on the canvas: beside it where that is free, else below the cards in the way. The
// runtime keeps where each card stands and not how large it is drawn, so a card's height is reckoned from its pins.

import { studioFieldsOfTheNode, type CompGraphNode } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { CompGraphCanvasPosition } from "./comp_graph_edits";

const CARD_WIDTH = 240;
/** What a card draws beside its pins: its title, and under a Material its lit ball. */
const CARD_HEIGHT_WITHOUT_PINS = 160;
const PIN_ROW_HEIGHT = 24;
const GAP_BETWEEN_CARDS = 24;

const heightOfACard = (pins: number) => CARD_HEIGHT_WITHOUT_PINS + pins * PIN_ROW_HEIGHT;

/** `wanted`, or the first place straight below it where a card of `pins` pins covers none of the cards of `nodes`. */
export function placeClearOfTheCards(nodes: readonly CompGraphNode[], wanted: CompGraphCanvasPosition, pins: number): CompGraphCanvasPosition {
  const inTheColumn = nodes
    .flatMap((node) => {
      const { position } = studioFieldsOfTheNode(node);
      if (position === null || Math.abs(position[0] - wanted.x) >= CARD_WIDTH + GAP_BETWEEN_CARDS) return [];
      return [{ top: position[1], bottom: position[1] + heightOfACard(node.ports.inputs.length + node.ports.outputs.length) }];
    })
    .toSorted((one, other) => one.top - other.top);
  let top = wanted.y;
  for (const card of inTheColumn) if (card.top < top + heightOfACard(pins) + GAP_BETWEEN_CARDS && card.bottom + GAP_BETWEEN_CARDS > top) top = card.bottom + GAP_BETWEEN_CARDS;
  return { x: wanted.x, y: top };
}
