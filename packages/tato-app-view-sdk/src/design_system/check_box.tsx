import type { ControlDataAttributes } from "./support/control_data_attributes";

/** A box a person ticks, as beside each record of a table some are chosen of; `label` is its accessible name. */
export function CheckBox({ label, isTicked, isDisabled = false, onTicked, ...controlDataAttributes }: { label: string; isTicked: boolean; isDisabled?: boolean; onTicked: (isTicked: boolean) => void } & ControlDataAttributes) {
  return (
    <input
      type="checkbox"
      aria-label={label}
      checked={isTicked}
      disabled={isDisabled}
      onChange={(changeEvent) => onTicked(changeEvent.currentTarget.checked)}
      className="block size-3.5 rounded-sm accent-primary outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
      {...controlDataAttributes}
    />
  );
}
