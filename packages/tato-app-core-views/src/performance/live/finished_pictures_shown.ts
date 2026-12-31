// The pictures one node finished in the last minute as a view shows them, and what ran in the tick of one of them.

import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { finishedPicturesHeldWith, NO_PICTURES_HELD, type FinishedPicturesHeld } from "@tatolab/tato-app-view-sdk/finished_pictures_held";
import type { ProjectTickAsked, ProjectTickReading } from "@tatolab/tato-app-view-sdk/studio_readings";
import { useEffect, useState } from "react";

/** The pictures a node finished in the last minute, or why they are not told. */
export type FinishedPicturesShown = { kind: "finished"; held: FinishedPicturesHeld } | { kind: "not_told"; because: string };

/** The pictures the node `nodeId` of the project in `projectFolder` finished in the last minute, more as they come; the last ones stay while `isPaused`, when nothing is followed, and carrying on begins with the last minute again, as does another `timesAsked`. `null` before the first, and once none were followed for another reason than a pause. */
export function useFinishedPictures(connection: TatoAppViewConnection, projectFolder: string | null, nodeId: string | null, isPaused: boolean, timesAsked: number): FinishedPicturesShown | null {
  const [shown, setShown] = useState<{ projectFolder: string; nodeId: string; pictures: FinishedPicturesShown } | null>(null);
  useEffect(() => {
    if (isPaused) return;
    if (projectFolder === null || nodeId === null) return setShown(null);
    // Added to as each reading arrives, as one that is never drawn is still part of the minute.
    let held = NO_PICTURES_HELD;
    const show = (pictures: FinishedPicturesShown) => setShown({ projectFolder, nodeId, pictures });
    return connection.watchFinishedPictures(
      projectFolder,
      nodeId,
      (reading) => {
        if (reading.kind === "not_told") return show(reading);
        held = finishedPicturesHeldWith(held, reading.finished, performance.now());
        show({ kind: "finished", held });
      },
      (because) => show({ kind: "not_told", because }),
    );
  }, [connection, projectFolder, nodeId, isPaused, timesAsked]);
  return shown !== null && shown.projectFolder === projectFolder && shown.nodeId === nodeId ? shown.pictures : null;
}

/** A tick that was read: what every node did in it, or why it can't be told. */
export interface ProjectTickShown {
  readonly tick: number;
  readonly reading: ProjectTickReading;
  /** Whether another tick is asked for since, which is shown once it is read. */
  readonly isBeforeTheOneAsked: boolean;
}

/** What every node of the project in `projectFolder` did in `asked`, the tick read before it until it is read; `null` before the first. */
export function useProjectTick(connection: TatoAppViewConnection, projectFolder: string, { tick, beat_epoch }: ProjectTickAsked): ProjectTickShown | null {
  const [answered, setAnswered] = useState<{ tick: number; beat_epoch: number; reading: ProjectTickReading } | null>(null);
  useEffect(() => {
    let isStillAsked = true;
    void connection.readAProjectTick(projectFolder, { tick, beat_epoch }).then((reading) => isStillAsked && setAnswered({ tick, beat_epoch, reading }));
    return () => {
      isStillAsked = false;
    };
  }, [connection, projectFolder, tick, beat_epoch]);
  return answered === null ? null : { tick: answered.tick, reading: answered.reading, isBeforeTheOneAsked: answered.tick !== tick || answered.beat_epoch !== beat_epoch };
}
