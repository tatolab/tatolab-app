import type { ReactNode } from "react";
import type { ControlDataAttributes } from "./support/control_data_attributes";

/** What a port's preview shows while nothing live reaches it, on the viewer's flat colour as a monitor shows no signal: what it previews, when it will show live, and, folded under Details, words such as the runtime's own. */
export function PortPlaceholder({
  title,
  explanation,
  details,
  action,
  ...controlDataAttributes
}: {
  title: string;
  explanation: string;
  details?: ReactNode;
  /** The control that recovers what the placeholder stands in for, under its explanation. */
  action?: ReactNode;
} & ControlDataAttributes) {
  return (
    <div className="port-placeholder" {...controlDataAttributes}>
      <div className="flex max-w-md flex-col items-center gap-1 text-center">
        <div className="text-sm text-fg-2">{title}</div>
        <div className="text-2xs text-fg-3">{explanation}</div>
        {action !== undefined && <div className="mt-2">{action}</div>}
        {details !== undefined && (
          <details className="mt-1 text-2xs text-fg-3" data-port-placeholder-details="">
            <summary className="cursor-pointer select-none hover:text-fg-2">Details</summary>
            <div className="mt-1 break-words select-text">{details}</div>
          </details>
        )}
      </div>
    </div>
  );
}
