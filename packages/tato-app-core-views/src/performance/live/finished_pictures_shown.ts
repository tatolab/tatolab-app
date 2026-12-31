// The pictures one node finished in the last minute as a view shows them, and what ran in the tick of one of them.

import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { finishedPicturesHeldWith, NO_PICTURES_HELD, type FinishedPicturesHeld } from "@tatolab/tato-app-view-sdk/finished_pictures_held";
import type { ProjectTickAsked, ProjectTickReading } from "@tatolab/tato-app-view-sdk/studio_readings";
import { useEffect, useState } from "react";

/** The pictures a node finished in the last minute, or why they are not told. */
export type FinishedPicturesShown = { kind: "finished"; held: FinishedPicturesHeld } | { kind: "not_told"; because: string };

/** The pictures the node `nodeId` of the project in `projectFolder` finished in the last minute, more as they come; the last ones stay while `isPaused`, when nothing is followed, and carrying on begins with the last minute again. `null` before the first. */
export function useFinishedPictures(connection: TatoAppViewConnection, projectFolder: string | null, nodeId: string | null, isPaused: boolean): FinishedPicturesShown | null {
  const [shown, setShown] = useState<{ projectFolder: string; nodeId: string; pictures: FinishedPicturesShown } | null>(null);
  useEffect(() => {
    if (projectFolder === null || nodeId === null || isPaused) return;
    // Added to as each reading arrives, as one that is never drawn is still part of the minute.
    let held = NO_PICTURES_HELD;
    const show = (pictures: FinishedPicturesShown) => setShown({ projectFolder, nodeId, pictures });
    return connection.watchFinishedPictures(
      projectFolder,
      nodeId,
      (reading) => {
        if (reading.kind === "not_told") return show(reading);
        held = finishedPicturesHeldWith(held, reading.finished);
        show({ kind: "finished", held });
      },
      (because) => show({ kind: "not_told", because }),
    );
  }, [connection, projectFolder, nodeId, isPaused]);
  return shown !== null && shown.projectFolder === projectFolder && shown.nodeId === nodeId ? shown.pictures : null;
}

/** What every node of the project in `projectFolder` did in `tick`; `null` for none, and until it is read. */
export function useProjectTick(connection: TatoAppViewConnection, projectFolder: string, asked: ProjectTickAsked | null): ProjectTickReading | null {
  const [answered, setAnswered] = useState<{ tick: string; reading: ProjectTickReading } | null>(null);
  const tick = asked === null ? null : JSON.stringify([projectFolder, asked]);
  useEffect(() => {
    if (tick === null) return;
    const [folder, askedOf]: [string, ProjectTickAsked] = JSON.parse(tick);
    let isStillAsked = true;
    void connection.readAProjectTick(folder, askedOf).then((reading) => isStillAsked && setAnswered({ tick, reading }));
    return () => {
      isStillAsked = false;
    };
  }, [connection, tick]);
  return answered !== null && answered.tick === tick ? answered.reading : null;
}
