import { cn } from "cn";
import type { ReactNode } from "react";
import type { ControlDataAttributes } from "./support/control_data_attributes";

/**
 * A line of words over a picture, or about one, as a viewer captions what it shows: light words on a dark, see-through
 * chip that reads over any picture, bright or dark, and over the canvas in either theme. It is one line, cut short at
 * the width it is given. `className` places it, as `absolute top-2 left-2 max-w-[45%]`; it lets the pointer through
 * unless `meaning` is given, whose words a pointer resting on it reads and a screen reader reads after it.
 */
export function PictureCaption({
  meaning = null,
  className,
  children,
  ...controlDataAttributes
}: {
  /** What the caption means, beyond its words, shown where the pointer rests on it; `null` for a caption that says it all. */
  meaning?: string | null;
  className?: string;
  children: ReactNode;
} & ControlDataAttributes) {
  return (
    <span
      className={cn("truncate rounded bg-black/60 px-1.5 py-0.5 text-2xs text-white/85", meaning === null ? "pointer-events-none" : "pointer-events-auto", className)}
      title={meaning ?? undefined}
      {...controlDataAttributes}
    >
      {children}
      {meaning !== null && <span className="sr-only">. {meaning}</span>}
    </span>
  );
}
