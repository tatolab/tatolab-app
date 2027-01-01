import { useRef, useState, type KeyboardEvent, type RefObject } from "react";

/** The row `key` moves to from the one at `place` of `count`; `null` for a key that moves to none. */
function placeTheKeyMovesTo(key: string, place: number, count: number): number | null {
  if (key === "ArrowDown") return Math.min(place + 1, count - 1);
  if (key === "ArrowUp") return Math.max(place - 1, 0);
  if (key === "Home") return 0;
  return key === "End" ? count - 1 : null;
}

/** The `count` rows of a table with one button each, of which Tab reaches one, and the up and down arrows, Home and End the others. */
export function useRowsSteppedThrough(count: number): {
  bodyRef: RefObject<HTMLTableSectionElement | null>;
  tabIndexOf: (place: number) => number;
  /** Makes the row at `place` the one Tab reaches. */
  stopAt: (place: number) => void;
  /** Answers a key pressed on the button of the row at `place`. */
  answerTheKey: (keyboardEvent: KeyboardEvent, place: number) => void;
} {
  const [tabStop, setTabStop] = useState(0);
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  return {
    bodyRef,
    tabIndexOf: (place) => (place === tabStop ? 0 : -1),
    stopAt: setTabStop,
    answerTheKey: (keyboardEvent, place) => {
      const next = placeTheKeyMovesTo(keyboardEvent.key, place, count);
      if (next === null) return;
      keyboardEvent.preventDefault();
      setTabStop(next);
      bodyRef.current?.querySelectorAll("button")[next]?.focus();
    },
  };
}
