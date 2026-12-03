import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip";
import { createContext, useContext, type ReactElement, type ReactNode } from "react";
import { cn } from "cn";
import { Tooltip, TooltipProvider, TooltipTrigger } from "./ui/tooltip";

/** How long the pointer rests on a control before its tooltip shows; one tooltip shown, the next shows at once. */
const TOOLTIP_OPEN_DELAY_MILLISECONDS = 300;

/** How far a tooltip keeps from the edges of the page it opens in. */
const TOOLTIP_EDGE_ROOM_PX = 4;

/**
 * How much of the top of the page a view's frame draws in lies under Studio's own window: the header row, where Studio's
 * view-type menu lies over the frame. A tooltip keeps below it, turning to the other side or sliding along where it would
 * open under it. `0` outside a view frame.
 */
export const PageTopUnderStudioContext = createContext(0);

/** The room a tooltip keeps from each edge of its page, the top's below what lies under Studio's window. */
function useTooltipCollisionPadding(): { top: number; right: number; bottom: number; left: number } {
  const pageTopUnderStudio = useContext(PageTopUnderStudioContext);
  return { top: pageTopUnderStudio + TOOLTIP_EDGE_ROOM_PX, right: TOOLTIP_EDGE_ROOM_PX, bottom: TOOLTIP_EDGE_ROOM_PX, left: TOOLTIP_EDGE_ROOM_PX };
}

/**
 * A tooltip's look, shadcn's `TooltipContent`'s, drawn from base-ui's parts here because that component takes no
 * `collisionPadding`, which keeps it below what lies under Studio's window.
 */
const CONTROL_TOOLTIP_CLASS_NAMES =
  "z-50 inline-flex w-fit origin-(--transform-origin) items-center gap-1.5 rounded-md bg-foreground px-3 py-1.5 text-xs text-background data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95";

/** The arrow of a control's tooltip, pointing at the control from whichever side the tooltip opened on. */
const CONTROL_TOOLTIP_ARROW_CLASS_NAMES =
  "z-50 size-2.5 translate-y-[calc(-50%-2px)] rotate-45 rounded-[2px] bg-foreground fill-foreground data-[side=bottom]:top-1 data-[side=left]:top-1/2! data-[side=left]:-right-1 data-[side=left]:-translate-y-1/2 data-[side=right]:top-1/2! data-[side=right]:-left-1 data-[side=right]:-translate-y-1/2 data-[side=top]:-bottom-2.5";

/** Shares one open delay across every tooltip in the window; mounted once at its root. */
export function ControlTooltipProvider({ children }: { children: ReactNode }) {
  return <TooltipProvider delay={TOOLTIP_OPEN_DELAY_MILLISECONDS}>{children}</TooltipProvider>;
}

/** `control` with `tooltip` beside it while the pointer rests on it, or while it holds keyboard focus when it can take it; `control` alone without one. */
export function WithControlTooltip({ tooltip, control, isWide = false }: { tooltip: ReactNode | undefined; control: ReactElement; isWide?: boolean }) {
  const collisionPadding = useTooltipCollisionPadding();
  if (tooltip === undefined) return control;
  return (
    <Tooltip>
      <TooltipTrigger render={control} />
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Positioner side="top" sideOffset={4} collisionPadding={collisionPadding} className="isolate z-50">
          <TooltipPrimitive.Popup data-slot="tooltip-content" className={cn(CONTROL_TOOLTIP_CLASS_NAMES, isWide ? "max-w-64" : "max-w-xs")}>
            {tooltip}
            <TooltipPrimitive.Arrow className={CONTROL_TOOLTIP_ARROW_CLASS_NAMES} />
          </TooltipPrimitive.Popup>
        </TooltipPrimitive.Positioner>
      </TooltipPrimitive.Portal>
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
  align = "center",
  sideOffset,
  isShut = false,
}: {
  card: ReactNode;
  control: ReactElement;
  side: "left" | "right" | "top" | "bottom";
  /** Which part of `control` the card lines up with along `side`. */
  align?: "start" | "center" | "end";
  sideOffset: number;
  isShut?: boolean;
}) {
  const collisionPadding = useTooltipCollisionPadding();
  return (
    <Tooltip disabled={isShut}>
      <TooltipTrigger render={control} />
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Positioner side={side} align={align} sideOffset={sideOffset} collisionPadding={collisionPadding} className="isolate z-50">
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
