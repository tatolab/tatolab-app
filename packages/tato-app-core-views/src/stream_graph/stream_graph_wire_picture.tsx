import { useEffect, useState, type ReactNode } from "react";
import { pictureDescriptionWords, type PortViewerEvent, type TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { mayCarryAPicture, type PortViewerTarget, type StreamGraph } from "@tatolab/tato-app-view-sdk/studio_readings";
import { PictureCaption } from "@tatolab/tato-app-view-sdk/design_system/picture_caption";
import { linkIdAsTheCanvasKeysIt } from "../shared/stream_graph_edits";

/** The output a link of `graph` keyed `linkId` on the canvas starts at, read as a port viewer reads it, when it may carry pictures; `null` for a link that carries something else, or that the graph no longer holds. */
export function pictureOutputOfTheLink(graph: Pick<StreamGraph, "nodes" | "links">, stream: string, linkId: string): PortViewerTarget | null {
  const link = graph.links.find((graphLink) => linkIdAsTheCanvasKeysIt(graphLink) === linkId);
  if (link === undefined || (link.source.member ?? null) !== null) return null;
  const sourceNode = graph.nodes.find((node) => node.name === link.source.node);
  const sourcePort = sourceNode?.ports.outputs.find((outputPort) => outputPort.name === link.source.port);
  if (sourceNode === undefined || sourcePort === undefined || !mayCarryAPicture(sourcePort.pin_type)) return null;
  return { stream, node_id: sourceNode.id, port: sourcePort.name };
}

/**
 * What a picture wire says of the pictures it carries while the pointer rests on it: the colour space the latest one names and
 * whether it is 8-bit or float, as the runtime states them, read from the output the wire starts at only while it is drawn.
 * It says nothing until a picture arrives, so a wire whose node sends none stays as it was.
 */
export function StreamGraphWirePictureWords({ connection, output }: { connection: TatoAppViewConnection; output: PortViewerTarget }) {
  const [words, setWords] = useState<string | null>(null);
  const { stream, node_id: nodeId, port } = output;
  useEffect(() => {
    setWords(null);
    const stopWatching = connection.watchPortViewer(
      { stream, node_id: nodeId, port },
      (event: PortViewerEvent) => {
        if (event.kind === "image_frame") event.video_frame.close();
        if (event.kind === "image_frame" || event.kind === "image_pixels") setWords(pictureDescriptionWords(event.picture));
        else if (event.kind !== "message") setWords(null);
      },
      () => setWords(null),
    );
    return stopWatching;
  }, [connection, stream, nodeId, port]);
  if (words === null) return null;
  return (
    <PictureCaption className="block max-w-80" data-stream-graph-wire-picture={words}>
      {words}
    </PictureCaption>
  );
}

/**
 * What each link of `graph` draws while the pointer rests on it: a picture wire, what its pictures are. `null` inside a
 * subgraph, as the runtime reads the outputs of a stream's own level only, or while the level's graph is not read.
 */
export function liveWordsOfTheLinksOf(graph: Pick<StreamGraph, "nodes" | "links"> | null, isInsideASubgraph: boolean, stream: string, connection: TatoAppViewConnection): ((linkId: string) => ReactNode) | null {
  if (graph === null || isInsideASubgraph) return null;
  return (linkId) => {
    const output = pictureOutputOfTheLink(graph, stream, linkId);
    return output === null ? null : <StreamGraphWirePictureWords connection={connection} output={output} />;
  };
}
