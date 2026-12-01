import { cn } from "cn";
import type { ReactNode } from "react";
import { Toggle } from "./ui/toggle";
import type { ControlDataAttributes } from "./support/control_data_attributes";
import { FULL_STRENGTH_FOCUS_RING_CLASS_NAMES } from "./support/full_strength_focus_ring";

/** A rounded chip that is on or off, pressed while on, as one of a row of filters a person picks any number of; `mark` leads its words, as a kind's colour. */
export function ToggleChip({ words, mark, isOn, onToggled, ...controlDataAttributes }: { words: string; mark?: ReactNode; isOn: boolean; onToggled: (isOn: boolean) => void } & ControlDataAttributes) {
  return (
    <Toggle
      pressed={isOn}
      onPressedChange={onToggled}
      className={cn(
        "h-5 min-w-0 gap-1 rounded-full bg-studio-control px-2 text-2xs font-normal text-fg-2 hover:bg-hover hover:text-fg",
        "aria-pressed:bg-brand-soft aria-pressed:text-brand-text aria-pressed:hover:bg-brand-soft aria-pressed:hover:text-brand-text",
        FULL_STRENGTH_FOCUS_RING_CLASS_NAMES,
      )}
      {...controlDataAttributes}
    >
      {mark}
      {words}
    </Toggle>
  );
}
