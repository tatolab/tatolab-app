import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import type { CompGraphNode } from "@tatolab/tato-app-view-sdk/studio_readings";
import { nodeTitle } from "../shared/node_words";
import { useThePictureOfAPort } from "./picture_of_a_port";
import { RENDERED_OUTPUT } from "./scene_view_subject";

/** What `renderer`'s own camera sees, live and small; nothing while it has no picture to show. */
export function RenderedPicture({ connection, comp, renderer }: { connection: TatoAppViewConnection; comp: string; renderer: CompGraphNode }) {
  const { canvasRef, hasAPicture } = useThePictureOfAPort(connection, comp, renderer.id, RENDERED_OUTPUT);
  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={`What ${nodeTitle(renderer.name, renderer.type)}'s camera sees`}
      className={hasAPicture ? "port-preview-surface pointer-events-auto max-h-60 max-w-[min(30%,20rem)] shrink-0 rounded-md border border-line shadow-md" : "hidden"}
      onPointerDown={(event) => event.stopPropagation()}
      data-scene-rendered-picture=""
    />
  );
}
