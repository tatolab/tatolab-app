import { useCallback, useRef, useState } from "react";
import type { Connection, FinalConnectionState, OnConnectStartParams } from "@xyflow/react";
import { nodeGraphPinKey, type NodeGraphCanvasDraggedPin, type NodeGraphCanvasEditing, type NodeGraphCanvasPoint, type NodeGraphWireFits } from "./node_graph_canvas_contract";
import type { NodeGraphLinkFlowEdge } from "./node_graph_flow_elements";
import { pinEndOfTheRowKey } from "../../pin_model/node_pins";

/** A pin's side, name and member from the handle id React Flow reports. */
function pinOfAHandleId(handleId: string | null | undefined): { side: "input" | "output"; pin: string; member: string | null } | null {
  if (handleId === null || handleId === undefined) return null;
  const side = handleId.startsWith("input:") ? "input" : handleId.startsWith("output:") ? "output" : null;
  if (side === null) return null;
  const { name, member } = pinEndOfTheRowKey(handleId.slice(`${side}:`.length));
  return { side, pin: name, member };
}

/**
 * The wiring of a card's pins by a drag on the canvas: how the wire being dragged fits each pin, as the editing's answer gives
 * it, whether a connection can be wired, its wiring, and a wire let go over the canvas. The fits change twice a drag at most,
 * when the answer arrives and when the wire is let go, so the sockets that show them are drawn again only then.
 */
export function useNodeGraphWiring(editing: NodeGraphCanvasEditing | null, canvasPointOf: (clientPoint: { x: number; y: number }) => NodeGraphCanvasPoint) {
  const [wireFits, setWireFits] = useState<NodeGraphWireFits | null>(null);
  const pinDraggedOff = useRef<NodeGraphCanvasDraggedPin | null>(null);
  const askHowTheWireFits = useCallback(
    (_event: MouseEvent | TouchEvent, { nodeId, handleId }: OnConnectStartParams) => {
      const pin = pinOfAHandleId(handleId);
      const draggedOff = editing === null || nodeId === null || pin === null ? null : { node_id: nodeId, ...pin };
      pinDraggedOff.current = draggedOff;
      if (editing === null || draggedOff === null) return;
      void editing.fitsOfAWireFrom(draggedOff).then((fits) => {
        if (pinDraggedOff.current === draggedOff) setWireFits(fits);
      });
    },
    [editing],
  );
  const canTheConnectionBeWired = useCallback(
    (connection: Connection | NodeGraphLinkFlowEdge) => {
      const source = pinOfAHandleId(connection.sourceHandle);
      const target = pinOfAHandleId(connection.targetHandle);
      if (source?.side !== "output" || target?.side !== "input") return false;
      const draggedOff = pinDraggedOff.current;
      const farEnd = draggedOff?.side === "input" ? { node_id: connection.source, ...source } : { node_id: connection.target, ...target };
      const fit = wireFits?.get(nodeGraphPinKey(farEnd.node_id, farEnd.side, farEnd.pin, farEnd.member));
      return fit?.outcome !== "refused" || fit.takes_the_wire_though_refused;
    },
    [wireFits],
  );
  const wireThePinsClicked = useCallback(
    (connection: Connection) => {
      const source = pinOfAHandleId(connection.sourceHandle);
      const target = pinOfAHandleId(connection.targetHandle);
      // A wire dragged is sent where it is let go, by `followTheWireLetGo`, so its refusal shows there.
      if (editing === null || source === null || target === null || pinDraggedOff.current !== null) return;
      editing.onPinsWired({ node_id: connection.source, pin: source.pin, member: source.member }, { node_id: connection.target, pin: target.pin, member: target.member }, null);
    },
    [editing],
  );
  const followTheWireLetGo = useCallback(
    (event: MouseEvent | TouchEvent, connectionState: FinalConnectionState) => {
      pinDraggedOff.current = null;
      setWireFits(null);
      if (editing === null || connectionState.fromHandle === null) return;
      const pin = pinOfAHandleId(connectionState.fromHandle.id);
      if (pin === null) return;
      const clientPoint = "changedTouches" in event ? event.changedTouches[0] : event;
      if (clientPoint === undefined) return;
      const at = canvasPointOf({ x: clientPoint.clientX, y: clientPoint.clientY });
      const { fromHandle, toHandle, toNode } = connectionState;
      const pinLetGoOn = pinOfAHandleId(toHandle?.id);
      if (toHandle !== null && pinLetGoOn !== null) {
        if (pinLetGoOn.side === pin.side) return;
        const draggedOff = { node_id: fromHandle.nodeId, pin: pin.pin, member: pin.member };
        const letGoOn = { node_id: toHandle.nodeId, pin: pinLetGoOn.pin, member: pinLetGoOn.member };
        const from = connectionState.from ?? at.on_the_canvas;
        const letGo = { at, halfway_along_the_wire: { x: (from.x + at.on_the_canvas.x) / 2, y: (from.y + at.on_the_canvas.y) / 2 } };
        if (pin.side === "output") editing.onPinsWired(draggedOff, letGoOn, letGo);
        else editing.onPinsWired(letGoOn, draggedOff, letGo);
        return;
      }
      if (toNode === null) editing.onWireLetGoOverTheCanvas({ node_id: fromHandle.nodeId, ...pin }, at);
    },
    [editing, canvasPointOf],
  );
  return { wireFits, askHowTheWireFits, canTheConnectionBeWired, wireThePinsClicked, followTheWireLetGo };
}
