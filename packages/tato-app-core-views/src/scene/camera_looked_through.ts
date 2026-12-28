// The Scene view looking through a camera of the scene: seen from where the camera stands, and orbiting, panning and
// zooming move the camera itself, live as they go and as one commit when they end, so one gesture is one undo step. A
// camera a wire places can't be moved, so moving the view leaves it, and the view goes on from where it stood.

import type { GraphTransactionSending, ViewAskDone } from "@tatolab/tato-app-view-sdk";
import { newGestureIdempotencyKey } from "@tatolab/tato-app-view-sdk";
import type { CompGraphAction } from "@tatolab/tato-app-view-sdk/studio_readings";
import { useCallback, useEffect, useRef, useState } from "react";
import { HELD_AFTER_THE_COMMIT_MS } from "../properties/prim_property_value_source";
import type { CameraSeen } from "./editor_view_report";
import { orbitCameraAt, placementMovedAsTheView, type CameraPlacement, type OrbitCamera } from "./orbit_camera";
import { sendingOfAGesture, type GestureSending, type PlacementEdited } from "./placement_edited";

/** How long after the wheel last moved the camera its gesture ends and is committed. */
export const WHEEL_ENDS_AFTER_MS = 400;

/** Moving the camera looked through, under way: where it stands now, what is edited, and the edits on their way. */
interface GestureUnderWay {
  placement: CameraPlacement;
  readonly edited: PlacementEdited;
  readonly sending: GestureSending;
}

export interface CameraLookedThrough {
  /** Where the camera looked through stands, as a gesture has it; `null` while the view looks through none. */
  readonly placement: CameraPlacement | null;
  /** Moves the camera looked through as `moved` moves the view, or leaves it where it can't be moved. */
  move(moved: (before: OrbitCamera) => OrbitCamera): void;
  /** Moves it as a turn of the wheel, which is over once the wheel rests. */
  moveByTheWheel(moved: (before: OrbitCamera) => OrbitCamera): void;
  /** Ends the gesture, committing where it left the camera. */
  release(): void;
  /** Ends the gesture with the camera back where it began. */
  cancel(): void;
}

/**
 * The view looking through `camera`, or through none for `null`, orbiting about how far ahead of it `target` is. `editedOf` says what
 * moving it edits, `null` where nothing does; `leaveTo` is told where to look from once the view leaves it.
 */
export function useTheCameraLookedThrough({
  camera,
  target,
  editedOf,
  send,
  leaveTo,
  showTheRefusalOf,
}: {
  camera: CameraSeen | null;
  target: OrbitCamera["target"];
  editedOf: (camera: CameraSeen) => PlacementEdited | null;
  send: (edit: CompGraphAction, sending: GraphTransactionSending) => Promise<ViewAskDone>;
  leaveTo: (seenFrom: OrbitCamera) => void;
  showTheRefusalOf: (lead: string, asked: Promise<ViewAskDone>) => void;
}): CameraLookedThrough {
  const [held, setHeld] = useState<{ readonly path: string; readonly placement: CameraPlacement } | null>(null);
  const gesture = useRef<GestureUnderWay | null>(null);
  const wheelRests = useRef<ReturnType<typeof setTimeout> | null>(null);
  const placement = camera === null ? null : held?.path === camera.path ? held.placement : { pivot: camera.pivot, axes: camera.axes };

  const endTheGesture = useCallback(() => {
    if (wheelRests.current !== null) clearTimeout(wheelRests.current);
    wheelRests.current = null;
    const ended = gesture.current;
    gesture.current = null;
    return ended;
  }, []);
  const release = useCallback(() => {
    const ended = endTheGesture();
    if (ended === null) return;
    const committing = ended.sending.commit(ended.edited.wholeValueAt(ended.placement));
    showTheRefusalOf("Didn't move the camera:", committing);
    const letGo = () => setHeld((latest) => (latest?.placement === ended.placement ? null : latest));
    // The nodes report the camera where it was left a moment after the commit is applied.
    void committing.then((answer) => (answer.kind === "refused" ? letGo() : setTimeout(letGo, HELD_AFTER_THE_COMMIT_MS)));
  }, [endTheGesture, showTheRefusalOf]);
  const path = camera?.path ?? null;
  // A turn of the wheel still waiting to rest is committed as the view leaves the camera or closes.
  useEffect(() => release, [release, path]);

  const move = (moved: (before: OrbitCamera) => OrbitCamera) => {
    if (camera === null || placement === null) return;
    if (gesture.current === null) {
      const edited = editedOf(camera);
      if (edited === null || edited.drivenBy("move") !== null || edited.drivenBy("rotate") !== null) {
        leaveTo(moved(orbitCameraAt(placement, target)));
        return;
      }
      gesture.current = { placement, edited, sending: sendingOfAGesture((value) => edited.editOfTheWhole(value), newGestureIdempotencyKey(), send) };
    }
    const underWay = gesture.current;
    underWay.placement = placementMovedAsTheView(underWay.placement, target, moved);
    setHeld({ path: camera.path, placement: underWay.placement });
    underWay.sending.live(underWay.edited.wholeValueAt(underWay.placement));
  };
  return {
    placement,
    move,
    moveByTheWheel: (moved) => {
      move(moved);
      if (wheelRests.current !== null) clearTimeout(wheelRests.current);
      wheelRests.current = setTimeout(release, WHEEL_ENDS_AFTER_MS);
    },
    release,
    cancel: () => {
      const ended = endTheGesture();
      if (ended === null) return;
      ended.sending.cancel(ended.edited.wholeValueAt());
      setHeld(null);
    },
  };
}
