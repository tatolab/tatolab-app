// When each watched node finished its pictures as the host serves it to its views, those of the last
// minute held for a view that starts watching after the others.

import { allPicturesHeldOf, finishedPicturesHeldWith, NO_PICTURES_HELD, type FinishedPicturesHeld } from "@tatolab/tato-app-view-sdk/finished_pictures_held";
import type { FinishedPicturesReading, PicturesFinished } from "../../shared/tatolab_backend_contract";
import type { TatolabBackend } from "../backend/tatolab_backend";
import { ReadingsFollowedWhileWatched } from "./readings_followed_while_watched";
import type { StopWatching } from "./studio_view_contract";

/** What the host follows nodes' finished pictures through. */
type FinishedPicturesBackend = Pick<TatolabBackend, "followFinishedPictures" | "stopFollowingFinishedPictures" | "onPicturesFinished">;

/** A node by its id in its graph, of the project in `projectFolder`. */
type NodeOfAProject = { projectFolder: string; node: string };

/** What is held of one node: the pictures of the last minute, or why they are not told. */
type HeldOfANode = { kind: "finished"; of: Pick<PicturesFinished, "project_id" | "node">; pictures: FinishedPicturesHeld } | { kind: "not_told"; because: string };

/** What is held once `reading` came; `null` for pictures sent to who followed before, ahead of this follower's own last minute. */
function heldWith(held: HeldOfANode | null, reading: FinishedPicturesReading): HeldOfANode | null {
  if (reading.kind === "not_told") return reading;
  const { finished } = reading;
  if (!finished.starts_over && held?.kind !== "finished") return null;
  return { kind: "finished", of: finished, pictures: finishedPicturesHeldWith(held?.kind === "finished" ? held.pictures : NO_PICTURES_HELD, finished, performance.now()) };
}

/** The finished pictures of every watched node, followed through `backend`. */
export class FinishedPicturesReadings {
  private readonly nodes: ReadingsFollowedWhileWatched<NodeOfAProject, FinishedPicturesReading, HeldOfANode>;

  constructor(backend: FinishedPicturesBackend) {
    this.nodes = new ReadingsFollowedWhileWatched<NodeOfAProject, FinishedPicturesReading, HeldOfANode>(({ projectFolder, node }) => JSON.stringify([projectFolder, node]), {
      follow: ({ projectFolder, node }) => backend.followFinishedPictures(projectFolder, node),
      stopFollowing: ({ projectFolder, node }) => backend.stopFollowingFinishedPictures(projectFolder, node),
      readingWhenRefused: (because) => ({ kind: "not_told", because }),
      heldWith,
      readingOfAllHeld: (held) => (held.kind === "finished" ? { kind: "finished", finished: allPicturesHeldOf(held.of, held.pictures) } : held),
    });
    backend.onPicturesFinished((projectFolder, node, reading) => this.nodes.take({ projectFolder, node }, reading));
  }

  /** Follow them only while the window is shown. */
  setReadingAllowed(isAllowed: boolean): void {
    this.nodes.setReadingAllowed(isAllowed);
  }

  readonly watchFinishedPictures = (projectFolder: string, node: string, listener: (reading: FinishedPicturesReading) => void): StopWatching => this.nodes.watch({ projectFolder, node }, listener);
}
