import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip";
import type { ReactElement, ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./ui/tooltip";

/** How long the pointer rests on a control before its tooltip shows; one tooltip shown, the next shows at once. */
const TOOLTIP_OPEN_DELAY_MILLISECONDS = 300;

/** Shares one open delay across every tooltip in the window; mounted once at its root. */
export function ControlTooltipProvider({ children }: { children: ReactNode }) {
  return <TooltipProvider delay={TOOLTIP_OPEN_DELAY_MILLISECONDS}>{children}</TooltipProvider>;
}

/** `control` with `tooltip` beside it while the pointer rests on it, or while it holds keyboard focus when it can take it; `control` alone without one. */
export function WithControlTooltip({ tooltip, control, isWide = false }: { tooltip: ReactNode | undefined; control: ReactElement; isWide?: boolean }) {
  if (tooltip === undefined) return control;
  return (
    <Tooltip>
      <TooltipTrigger render={control} />
      <TooltipContent className={isWide ? "max-w-64" : undefined}>{tooltip}</TooltipContent>
    </Tooltip>
  );
}

/**
 * `control` with `card` beside it while the pointer rests on it: a tooltip that reads as a small card, raised on the popover
 * colour with a border and no arrow, for a tooltip that holds several lines of facts rather than a word or two. None while
 * `isShut`, which also closes one already open.
 */
export function WithCardTooltip({
  card,
  control,
  side,
  sideOffset,
  isShut = false,
}: {
  card: ReactNode;
  control: ReactElement;
  side: "left" | "right" | "top" | "bottom";
  sideOffset: number;
  isShut?: boolean;
}) {
  return (
    <Tooltip disabled={isShut}>
      <TooltipTrigger render={control} />
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Positioner side={side} sideOffset={sideOffset} className="isolate z-50">
          <TooltipPrimitive.Popup
            data-slot="tooltip-content"
            data-card-tooltip
            className="z-50 flex w-64 origin-(--transform-origin) flex-col rounded-md border border-line-strong bg-popover px-3 py-2.5 text-xs text-fg shadow-pop data-closed:animate-out data-closed:fade-out-0 data-open:animate-in data-open:fade-in-0"
          >
            {card}
          </TooltipPrimitive.Popup>
        </TooltipPrimitive.Positioner>
      </TooltipPrimitive.Portal>
    </Tooltip>
  );
}
