import { BaseEdge, getBezierPath, type EdgeProps } from "@xyflow/react";
import { cn } from "cn";
import { useContext } from "react";
import { NodeGraphWireRoutesContext, type NodeGraphLinkFlowEdge } from "./support/node_graph_flow_elements";
import { nodeGraphWirePath, type NodeGraphWireRoute } from "./support/node_graph_wire_routing";

/** Whether `route` runs between the two ends React Flow draws the link at now, so it is not a route laid before a card moved. */
function runsBetween(route: NodeGraphWireRoute, sourceX: number, sourceY: number, targetX: number, targetY: number): boolean {
  const first = route[0];
  const last = route.at(-1);
  const isAt = (point: { x: number; y: number } | undefined, x: number, y: number) => point !== undefined && Math.abs(point.x - x) < 0.5 && Math.abs(point.y - y) < 0.5;
  return isAt(first, sourceX, sourceY) && isAt(last, targetX, targetY);
}

/** The point halfway along `route`, measured along its segments. */
function halfwayAlong(route: NodeGraphWireRoute): { x: number; y: number } | null {
  const segments = route.slice(1).map((end, index) => {
    const start = route[index] ?? end;
    return { start, end, length: Math.hypot(end.x - start.x, end.y - start.y) };
  });
  let lengthLeft = segments.reduce((total, segment) => total + segment.length, 0) / 2;
  for (const { start, end, length } of segments) {
    if (lengthLeft <= length) {
      const along = length === 0 ? 0 : lengthLeft / length;
      return { x: start.x + (end.x - start.x) * along, y: start.y + (end.y - start.y) * along };
    }
    lengthLeft -= length;
  }
  return route[0] ?? null;
}

/**
 * A link on the canvas, drawn in the colour of the pin it starts from and in its look, amber while the runtime warns of
 * it, and red with a cross at its middle when it failed, so a failed link stands out from a working one by more than its
 * colour. It runs along its route around the cards in its way, or as a curve while it has none, as when a card it joins is
 * dragged or a card covers one of its pins.
 */
export function NodeGraphLinkView({
  id,
  data,
  selected,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
}: EdgeProps<NodeGraphLinkFlowEdge>) {
  const route = useContext(NodeGraphWireRoutesContext).get(id);
  if (data === undefined) return null;
  const isRouted = route !== undefined && runsBetween(route, sourceX, sourceY, targetX, targetY);
  const [curvePath, curveMiddleX, curveMiddleY] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, curvature: 0.4 });
  const linkPath = isRouted ? nodeGraphWirePath(route) : curvePath;
  const { look, description, warning_words: warningWords } = data.graphLink;
  const failedMarkAt = look !== "failed" ? null : isRouted ? halfwayAlong(route) : { x: curveMiddleX, y: curveMiddleY };
  return (
    <g
      data-node-graph-link={data.graphLink.link_id}
      data-look={look}
      data-pin-type={data.pin_type_key}
      data-routed={isRouted || undefined}
      data-selected={selected || undefined}
      data-warned={warningWords.length > 0 || undefined}
    >
      <title>{description}</title>
      <BaseEdge
        id={id}
        path={linkPath}
        interactionWidth={14}
        className={cn("node-graph-link", `node-graph-link-${look}`, selected === true && "node-graph-link-selected")}
      />
      {failedMarkAt !== null && (
        <g className="node-graph-link-failed-mark" transform={`translate(${failedMarkAt.x} ${failedMarkAt.y})`} aria-hidden data-node-graph-link-failed-mark="">
          <circle r={7} />
          <path d="M -2.5 -2.5 L 2.5 2.5 M 2.5 -2.5 L -2.5 2.5" />
        </g>
      )}
    </g>
  );
}
