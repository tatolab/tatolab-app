// The place of a chart's row of places that the pointer is over, or that the keyboard stepped to.

import { useState, type FocusEvent, type KeyboardEvent, type PointerEvent } from "react";

/** What a chart hands its slider to have a place of it pointed at. */
interface PointsAtAPlace {
  onPointerMove: (pointerEvent: PointerEvent<HTMLElement>) => void;
  onPointerLeave: () => void;
  onKeyDown: (keyboardEvent: KeyboardEvent<HTMLElement>) => void;
  onBlur: (focusEvent: FocusEvent<HTMLElement>) => void;
}

/** The place of `placeCount` pointed at, `null` for none, each key of `keysGo` going so many on from it, or from `placeWithNone`. */
export function usePlacePointedAt(placeCount: number, keysGo: Readonly<Record<string, number>>, placeWithNone: number): { pointedAt: number | null; pointsAtAPlace: PointsAtAPlace } {
  const [pointedAt, setPointedAt] = useState<number | null>(null);
  const pointAt = (place: number) => setPointedAt(Math.min(placeCount - 1, Math.max(0, place)));
  const pointAtNone = () => setPointedAt(null);
  return {
    pointedAt,
    pointsAtAPlace: {
      onPointerMove: ({ currentTarget, clientX }) => {
        const box = currentTarget.getBoundingClientRect();
        pointAt(Math.floor(((clientX - box.left) / box.width) * placeCount));
      },
      onPointerLeave: pointAtNone,
      onKeyDown: (keyboardEvent) => {
        const goes = keysGo[keyboardEvent.key];
        if (goes === undefined || keyboardEvent.ctrlKey || keyboardEvent.metaKey || keyboardEvent.altKey) return;
        keyboardEvent.preventDefault();
        pointAt((pointedAt ?? placeWithNone) + goes);
      },
      onBlur: pointAtNone,
    },
  };
}
