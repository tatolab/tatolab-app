import { BaseEdge, EdgeLabelRenderer, getBezierPath, useStore, type EdgeProps } from "@xyflow/react";
import { cn } from "cn";
import { memo, useContext, type ReactNode } from "react";
import { NodeGraphFigure } from "./node_graph_figure";
import { NodeGraphChangeMarksContext, NodeGraphLinkLiveWordsContext, NodeGraphLinkMarksContext, NodeGraphWireRoutesContext, type NodeGraphLinkFlowEdge } from "./support/node_graph_flow_elements";
import { useNodeGraphPointerRestedOn } from "./support/use_node_graph_pointer_rested_on";
import { nodeGraphWireMarkPoint, nodeGraphWirePath, type NodeGraphWireRoute } from "./support/node_graph_wire_routing";

/** Whether `route` runs between the two ends React Flow draws the link at now, so it is not a route laid before a card moved. */
function runsBetween(route: NodeGraphWireRoute, sourceX: number, sourceY: number, targetX: number, targetY: number): boolean {
  const first = route[0];
  const last = route.at(-1);
  const isAt = (point: { x: number; y: number } | undefined, x: number, y: number) => point !== undefined && Math.abs(point.x - x) < 0.5 && Math.abs(point.y - y) < 0.5;
  return isAt(first, sourceX, sourceY) && isAt(last, targetX, targetY);
}

/** How far above a link's middle its live words sit, in screen pixels. */
const LIVE_WORDS_ABOVE_THE_MIDDLE_PX = 6;

/** How far below a link's middle its mark sits, in pixels of the canvas: clear of a failed link's cross. */
const MARK_BELOW_THE_MIDDLE_PX = 8;

/** Above every card, a selected one included, which React Flow lifts to a z-index of 1000, so a link's live words and its mark are never hidden under a card. */
const LINK_WORDS_Z_INDEX = 1001;

/**
 * A link's live words centered above `middle`, in the canvas's layer of link labels, over the cards, and drawn at the same size on
 * screen whatever the canvas's zoom, so they read as well zoomed out to the whole graph as zoomed in.
 */
function NodeGraphLinkLiveWords({ middle, children }: { middle: { x: number; y: number }; children: ReactNode }) {
  const zoom = useStore((flow) => flow.transform[2]);
  return (
    <EdgeLabelRenderer>
      <div
        className="pointer-events-none absolute top-0 left-0 whitespace-nowrap"
        style={{
          transform: `translate(${middle.x}px, ${middle.y}px) scale(${1 / zoom}) translate(-50%, calc(-100% - ${LIVE_WORDS_ABOVE_THE_MIDDLE_PX}px))`,
          transformOrigin: "0 0",
          zIndex: LINK_WORDS_Z_INDEX,
        }}
        data-node-graph-link-live-words=""
      >
        {children}
      </div>
    </EdgeLabelRenderer>
  );
}

/** A link's mark centered below `middle`, over the cards, which can be closer together than it is wide, and as large on the canvas as a card's words. */
function NodeGraphLinkMarkWords({ middle, words }: { middle: { x: number; y: number }; words: string }) {
  return (
    <EdgeLabelRenderer>
      <NodeGraphFigure
        tone="warn"
        className="pointer-events-none absolute top-0 left-0"
        style={{ transform: `translate(${middle.x}px, ${middle.y}px) translate(-50%, ${MARK_BELOW_THE_MIDDLE_PX}px)`, zIndex: LINK_WORDS_Z_INDEX }}
        aria-hidden
        data-node-graph-link-mark=""
      >
        {words}
      </NodeGraphFigure>
    </EdgeLabelRenderer>
  );
}

/** A link on the canvas with its mark, if it has one. Every link's mark is told at once, and only a link whose own changed is drawn again. */
export function NodeGraphLinkView(props: EdgeProps<NodeGraphLinkFlowEdge>) {
  const mark = useContext(NodeGraphLinkMarksContext).get(props.data?.graphLink.link_id ?? props.id);
  return <NodeGraphLinkDrawn {...props} markWords={mark?.words ?? null} markDescription={mark?.description ?? null} />;
}

/**
 * A link on the canvas, drawn in the color of the pin it starts from and in its look: amber while the runtime warns of it or it
 * has a mark, whose words it draws below its middle, and red with a cross at its middle when it failed, so a failed link stands
 * out from a working one by more than its color. It runs along its route around the cards in its way, or as a curve while it has
 * none, as when a card it joins is dragged or a card covers one of its pins. While the pointer rests on it, it draws above its
 * middle what the canvas's live words of the link give, such as what the picture it carries is.
 */
const NodeGraphLinkDrawn = memo(function NodeGraphLinkDrawn({
  id,
  data,
  selected,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  markWords,
  markDescription,
}: EdgeProps<NodeGraphLinkFlowEdge> & { markWords: string | null; markDescription: string | null }) {
  const route = useContext(NodeGraphWireRoutesContext).get(id);
  const liveWordsOfTheLink = useContext(NodeGraphLinkLiveWordsContext);
  const isAddedByAnAgent = useContext(NodeGraphChangeMarksContext)?.added_link_ids.has(id) === true;
  const pointerRestedOn = useNodeGraphPointerRestedOn();
  if (data === undefined) return null;
  const isRouted = route !== undefined && runsBetween(route, sourceX, sourceY, targetX, targetY);
  const [curvePath, curveMiddleX, curveMiddleY] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, curvature: 0.4 });
  const linkPath = isRouted ? nodeGraphWirePath(route) : curvePath;
  const { look, description, warning_words: warningWords } = data.graphLink;
  const middle = isRouted ? nodeGraphWireMarkPoint(route) : { x: curveMiddleX, y: curveMiddleY };
  const failedMarkAt = look !== "failed" ? null : middle;
  const liveWords = liveWordsOfTheLink !== null && pointerRestedOn.isRestedOn ? liveWordsOfTheLink(data.graphLink.link_id) : null;
  return (
    <g
      data-node-graph-link={data.graphLink.link_id}
      data-look={look}
      data-pin-type={data.pin_type_key}
      data-routed={isRouted || undefined}
      data-selected={selected || undefined}
      data-added-by-an-agent={isAddedByAnAgent || undefined}
      data-warned={warningWords.length > 0 || markWords !== null || undefined}
      onPointerEnter={liveWordsOfTheLink === null ? undefined : pointerRestedOn.onPointerEnter}
      onPointerLeave={liveWordsOfTheLink === null ? undefined : pointerRestedOn.onPointerLeave}
    >
      <title>{[description, ...(markDescription === null ? [] : [markDescription]), ...(isAddedByAnAgent ? ["Added by an agent, not accepted yet"] : [])].join("\n")}</title>
      {isAddedByAnAgent && <path d={linkPath} className="node-graph-link-added-outline" aria-hidden />}
      <BaseEdge
        id={id}
        path={linkPath}
        interactionWidth={14}
        className={cn("node-graph-link", `node-graph-link-${look}`, selected === true && "node-graph-link-selected")}
      />
      {failedMarkAt !== null && (
        <g className="node-graph-link-failed-mark" transform={`translate(${failedMarkAt.x} ${failedMarkAt.y})`} aria-hidden data-node-graph-link-failed-mark="">
          <rect x={-6.5} y={-6.5} width={13} height={13} rx={3} />
          <path d="M -2.5 -2.5 L 2.5 2.5 M 2.5 -2.5 L -2.5 2.5" />
        </g>
      )}
      {middle !== null && markWords !== null && <NodeGraphLinkMarkWords middle={middle} words={markWords} />}
      {middle !== null && liveWords !== null && liveWords !== undefined && <NodeGraphLinkLiveWords middle={middle}>{liveWords}</NodeGraphLinkLiveWords>}
    </g>
  );
});
