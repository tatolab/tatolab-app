import { cn } from "cn";
import type { ControlDataAttributes } from "./support/control_data_attributes";
import { FULL_STRENGTH_FOCUS_RING_CLASS_NAMES } from "./support/full_strength_focus_ring";

/** The keys that move a scrub bar's place. */
const MOVING_KEYS: ReadonlySet<string> = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"]);

/**
 * A bar over a length of time with a mark at the place it is at, which a drag, a press or the arrow keys move: `onScrubbed` says each
 * place it moves to, and `onScrubEnded` that the pointer or the key let go. One that can't be moved only follows `at`.
 */
export function ScrubBar({
  label,
  words,
  at,
  length,
  step,
  isMovable = true,
  onScrubbed,
  onScrubEnded,
  ...controlDataAttributes
}: {
  /** The bar's accessible name. */
  label: string;
  /** The place it is at, in words. */
  words: string;
  at: number;
  length: number;
  /** How far an arrow key moves it. */
  step: number;
  isMovable?: boolean;
  onScrubbed: (at: number) => void;
  onScrubEnded: () => void;
} & ControlDataAttributes) {
  const share = `${((length > 0 ? at / length : 0) * 100).toFixed(2)}%`;
  return (
    <input
      type="range"
      aria-label={label}
      aria-valuetext={words}
      min={0}
      max={length}
      step={step}
      value={at}
      disabled={!isMovable}
      onChange={(event) => onScrubbed(event.currentTarget.valueAsNumber)}
      onPointerUp={onScrubEnded}
      onPointerCancel={onScrubEnded}
      onKeyUp={(event) => {
        if (MOVING_KEYS.has(event.key)) onScrubEnded();
      }}
      onBlur={onScrubEnded}
      className={cn(
        "h-1 w-full min-w-0 cursor-pointer appearance-none rounded-sm disabled:cursor-default disabled:opacity-60",
        "[&::-webkit-slider-thumb]:size-3 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-md [&::-webkit-slider-thumb]:bg-brand",
        FULL_STRENGTH_FOCUS_RING_CLASS_NAMES,
      )}
      style={{ background: `linear-gradient(to right, var(--brand) ${share}, var(--line-strong) ${share})` }}
      {...controlDataAttributes}
    />
  );
}
