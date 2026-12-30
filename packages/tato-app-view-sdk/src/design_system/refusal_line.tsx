import { cn } from "cn";
import { SquareX, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import type { ControlDataAttributes } from "./support/control_data_attributes";
import { FULL_STRENGTH_FOCUS_RING_CLASS_NAMES } from "./support/full_strength_focus_ring";

/** How bad what was said is: a failure (a refusal, red, announced at once), a warning (amber, announced politely) or plain news of what was done, with no icon (announced politely). */
export type RefusalTone = "failure" | "warning" | "plain";

const LEAD_CLASS_NAMES: Record<RefusalTone, string> = { failure: "text-danger-text", warning: "text-warn-text", plain: "text-fg" };

/**
 * What the runtime or the system said when it refused something, shown in its own words after an optional lead naming
 * what was refused: a line under what it is about, a smaller line under one field of a property panel, or a bar across
 * the top of a tab, which can carry the action that recovers from it at its end.
 */
export function RefusalLine({
  lead,
  words,
  tone = "failure",
  layout = "line",
  whatRecoversFromIt,
  action,
  wordsBehindDetails = false,
  ...controlDataAttributes
}: {
  /** The window's own words before the refusal's, as "Stop was refused:". */
  lead?: string;
  /** The refusal, exactly as it was given. */
  words: string;
  tone?: RefusalTone;
  layout?: "line" | "under_field" | "bar";
  /** The window's own words on what recovers from the refusal, on a line of their own under it, so the refusal's stay its own. */
  whatRecoversFromIt?: string;
  /** The control that recovers from what was refused, at the line's end. */
  action?: ReactNode;
  /** Whether the refusal's own words wait behind a Details control the person opens, the lead saying what is wrong in plain words. */
  wordsBehindDetails?: boolean;
} & ControlDataAttributes) {
  const ToneIcon = tone === "failure" ? SquareX : tone === "warning" ? TriangleAlert : null;
  const Line = wordsBehindDetails ? "div" : "p";
  return (
    <Line
      role={tone === "failure" ? "alert" : "status"}
      className={cn(
        "flex gap-1.5 text-fg-2",
        layout === "line" && "mt-1 max-w-[640px] text-xs",
        layout === "under_field" && "mt-0.5 text-2xs leading-4",
        layout === "bar" && "min-h-8 items-start border-b px-3 py-1.5 text-xs",
      )}
      {...controlDataAttributes}
    >
      {ToneIcon !== null && <ToneIcon className={cn("mt-px shrink-0", layout === "under_field" ? "size-3" : "size-3.5", tone === "failure" ? "text-danger" : "text-warn")} strokeWidth={1.75} aria-hidden />}
      <div className={cn("min-w-0 break-words select-text", layout === "bar" && "whitespace-pre-line")}>
        {lead !== undefined && <span className={LEAD_CLASS_NAMES[tone]}>{lead} </span>}
        {!wordsBehindDetails && <span className={layout === "bar" ? "text-fg" : undefined}>{words}</span>}
        {whatRecoversFromIt !== undefined && <span className="block">{whatRecoversFromIt}</span>}
        {wordsBehindDetails && (
          <details data-refusal-details="">
            <summary className={cn("w-fit cursor-default rounded-sm text-fg-2 underline decoration-dotted underline-offset-2 outline-none hover:text-fg", FULL_STRENGTH_FOCUS_RING_CLASS_NAMES)}>Details</summary>
            <span className="mt-0.5 block font-mono text-2xs leading-4 text-fg">{words}</span>
          </details>
        )}
      </div>
      {action !== undefined && <span className="ml-auto shrink-0 pl-2">{action}</span>}
    </Line>
  );
}
