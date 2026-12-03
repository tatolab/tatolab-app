import { cn } from "cn";
import { ChevronDown, EllipsisVertical } from "lucide-react";
import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { ViewHeaderRow } from "../studio_readings";
import { Button } from "./ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./ui/dropdown-menu";
import type { ControlDataAttributeName, ControlDataAttributes } from "./support/control_data_attributes";
import { MenuGroup, MenuSeparator, MenuSingleChoiceGroup, type MenuSingleChoice } from "./menus";
import { Toolbar } from "./toolbar";
import { PageTopUnderStudioContext } from "./control_tooltip";
import { FULL_STRENGTH_FOCUS_RING_CLASS_NAMES } from "./support/full_strength_focus_ring";
import { studioIconNamed, type StudioIconName } from "./support/studio_icons";

/** What an area header's menu shows its view by: an icon Studio holds, by name, or the image a view's manifest names, drawn in the menu's text colour. */
export type StudioAreaHeaderMenuIcon = StudioIconName | { image_url: string };

/** A view's icon as an area header's menu and its choices draw it. */
export function StudioViewIconMark({ icon }: { icon: StudioAreaHeaderMenuIcon }) {
  if (typeof icon !== "string") {
    const maskOfTheImage = `url(${JSON.stringify(icon.image_url)}) center / contain no-repeat`;
    return <span aria-hidden className="size-3.5 shrink-0 bg-fg-2" style={{ mask: maskOfTheImage, WebkitMask: maskOfTheImage }} data-area-header-menu-icon-image={icon.image_url} />;
  }
  const HeaderIcon = studioIconNamed(icon);
  return <HeaderIcon className="size-3.5 shrink-0 text-fg-2" strokeWidth={1.5} aria-hidden />;
}

/** Whether an area is the one the person works in, which its name tab marks, and what it does when the keyboard or the pointer goes into it. */
export interface StudioAreaFocus {
  isFocused: boolean;
  onFocusedWithin: () => void;
}

/** The data attribute and handlers that mark `focus`'s area and tell it when the keyboard or the pointer goes into it, a view's frame included. */
function attributesOfTheAreaFocus(focus: StudioAreaFocus | undefined) {
  if (focus === undefined) return {};
  return { "data-studio-area-focused": focus.isFocused ? "" : undefined, onFocusCapture: focus.onFocusedWithin, onPointerDownCapture: focus.onFocusedWithin };
}

/** An area header's bar, darker than the view. */
const STUDIO_AREA_HEADER_BAR_SURFACE_CLASS_NAMES = "shrink-0 bg-studio-area-header-bar";

/** An area header: its bar, holding only the area's name tab. */
const STUDIO_AREA_HEADER_BAR_CLASS_NAMES = cn("flex h-(--studio-area-header-height) items-stretch", STUDIO_AREA_HEADER_BAR_SURFACE_CLASS_NAMES);

/** One area of the studio: a rounded pane on the window's frame, its header, holding only `nameTab`, over the view it shows. */
export function StudioAreaFrame({ label, nameTab, focus, children, ...controlDataAttributes }: { label: string; nameTab: ReactNode; focus?: StudioAreaFocus; children: ReactNode } & ControlDataAttributes) {
  return (
    <section aria-label={label} className="group/area flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-lg border border-studio-area-outline bg-studio-area" {...attributesOfTheAreaFocus(focus)} {...controlDataAttributes}>
      <div className={STUDIO_AREA_HEADER_BAR_CLASS_NAMES} data-studio-area-header="">
        {nameTab}
      </div>
      <div className="relative flex min-h-0 flex-1 flex-col">{children}</div>
    </section>
  );
}


/** An area whose view draws its own header row in its frame: the view across the whole area, the area's name tab laid over the row's start, its width told to `onHeaderRowMeasured`; expanded, it covers the layout it sits in, staying in place in the tree so its view keeps running. */
export function StudioAreaOverAViewsOwnFrame({
  label,
  nameTab,
  onHeaderRowMeasured,
  isExpanded = false,
  focus,
  children,
  ...controlDataAttributes
}: {
  label: string;
  nameTab: ReactNode;
  onHeaderRowMeasured: (headerRow: ViewHeaderRow) => void;
  isExpanded?: boolean;
  focus?: StudioAreaFocus;
  children: ReactNode;
} & ControlDataAttributes) {
  const viewTypeMenuRowRef = useRef<HTMLDivElement>(null);
  const onHeaderRowMeasuredRef = useRef(onHeaderRowMeasured);
  onHeaderRowMeasuredRef.current = onHeaderRowMeasured;
  useLayoutEffect(() => {
    const viewTypeMenuRow = viewTypeMenuRowRef.current;
    if (viewTypeMenuRow === null) return;
    const tellTheHeaderRow = () => {
      const { width, height } = viewTypeMenuRow.getBoundingClientRect();
      if (height > 0) onHeaderRowMeasuredRef.current({ leading_inset_px: Math.ceil(width), height_px: height });
    };
    tellTheHeaderRow();
    if (typeof ResizeObserver === "undefined") return;
    const resizeObserver = new ResizeObserver(tellTheHeaderRow);
    resizeObserver.observe(viewTypeMenuRow);
    return () => resizeObserver.disconnect();
  }, []);
  return (
    <section
      aria-label={label}
      className={cn(
        "group/area flex min-h-0 min-w-0 flex-col overflow-hidden rounded-lg border border-studio-area-outline bg-studio-area",
        isExpanded ? "absolute inset-(--studio-area-gap) z-20" : "relative h-full",
      )}
      {...attributesOfTheAreaFocus(focus)}
      {...controlDataAttributes}
    >
      <div ref={viewTypeMenuRowRef} className="absolute top-0 left-0 z-10 flex h-(--studio-area-header-height) items-stretch" data-studio-area-header="">
        {nameTab}
      </div>
      <div className="relative flex min-h-0 flex-1 flex-col">{children}</div>
    </section>
  );
}

/** A view's own header row, drawn in its frame: an area header's bar, which holds only Studio's name tab, laid over it; an area header's height until Studio has said where the row lies, and none where Studio says the row is `0` tall. A view's tools go in a toolbar row under it. */
export function StudioAreaHeaderRowInAFrame({ headerRow }: { headerRow: ViewHeaderRow | null }) {
  if (headerRow?.height_px === 0) return null;
  return <div className={cn(STUDIO_AREA_HEADER_BAR_SURFACE_CLASS_NAMES, headerRow === null && "h-(--studio-area-header-height)")} style={headerRow === null ? undefined : { height: headerRow.height_px }} />;
}

/** The toolbar row of the view frame a component is drawn in, `null` until it is drawn; the context itself is `null` outside a view frame. */
const StudioViewToolbarRowContext = createContext<{ toolbarRowElement: HTMLElement | null } | null>(null);

/** How tall an area's header row is until Studio says, as `--studio-area-header-height`. */
const AREA_HEADER_HEIGHT_BEFORE_STUDIO_SAYS_PX = 30;

/**
 * A view's whole frame: its header row, holding only Studio's name tab, then its toolbar row named `toolbarLabel`, holding
 * `toolbarTools` and whatever the view puts there through `StudioViewToolbarTools`, then the view. Its tooltips keep below the
 * header row, which Studio's menu lies over.
 */
export function StudioViewFrame({ headerRow, toolbarLabel, toolbarTools, children }: { headerRow: ViewHeaderRow | null; toolbarLabel: string; toolbarTools?: ReactNode; children: ReactNode }) {
  const [toolbarRowElement, setToolbarRowElement] = useState<HTMLDivElement | null>(null);
  return (
    <PageTopUnderStudioContext value={headerRow?.height_px ?? AREA_HEADER_HEIGHT_BEFORE_STUDIO_SAYS_PX}>
      <div className="flex h-screen min-h-0 flex-col bg-studio-area text-fg">
        <StudioAreaHeaderRowInAFrame headerRow={headerRow} />
        <Toolbar label={toolbarLabel} look="view_ribbon" ref={setToolbarRowElement}>
          {toolbarTools}
        </Toolbar>
        <StudioViewToolbarRowContext value={{ toolbarRowElement }}>
          <div className="relative flex min-h-0 flex-1 flex-col">{children}</div>
        </StudioViewToolbarRowContext>
      </div>
    </PageTopUnderStudioContext>
  );
}

/** `children` placed in the toolbar row of the view frame around them, from however deep in the view; outside a view frame, a toolbar row of their own named `label`. */
export function StudioViewToolbarTools({ label, children }: { label: string; children: ReactNode }) {
  const viewFrame = useContext(StudioViewToolbarRowContext);
  if (viewFrame === null) {
    return (
      <Toolbar label={label} look="view_ribbon">
        {children}
      </Toolbar>
    );
  }
  return viewFrame.toolbarRowElement === null ? null : createPortal(children, viewFrame.toolbarRowElement);
}

/** The header row a view's frame would draw, drawn by Studio while the area waits for the view, so the name tab sits on an area header as ever. */
export function StudioAreaHeaderRowOfAWaitingView() {
  return <div className={cn("h-(--studio-area-header-height)", STUDIO_AREA_HEADER_BAR_SURFACE_CLASS_NAMES)} />;
}

const STUDIO_AREA_HEADER_MENU_BUTTON_CLASS_NAMES = cn(
  "h-[22px] gap-1.5 rounded-sm bg-studio-control px-1.5 text-studio font-normal text-fg hover:bg-studio-control-open data-popup-open:bg-studio-control-open",
  FULL_STRENGTH_FOCUS_RING_CLASS_NAMES,
);

/** An area's name tab, at its header's start in the view's own colour: the view's name and a ⋮ that opens the area's menu, which changes what the area shows. The focused area's tab has a brand line along its top. */
export function StudioAreaNameTab({
  words,
  label,
  children,
  ...controlDataAttributes
}: {
  words: string;
  /** The button's accessible name, saying what choosing does. */
  label: string;
  children: ReactNode;
} & ControlDataAttributes) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            className={cn(
              "relative flex h-full max-w-60 shrink-0 cursor-default items-center gap-1 rounded-tr-md bg-studio-area pr-1 pl-3 text-studio font-medium text-fg-2 outline-none",
              "before:absolute before:inset-x-0 before:top-0 before:h-0.5 before:bg-brand before:opacity-0 group-data-studio-area-focused/area:text-fg group-data-studio-area-focused/area:before:opacity-100",
              "hover:text-fg data-popup-open:text-fg",
              FULL_STRENGTH_FOCUS_RING_CLASS_NAMES,
              "focus-visible:ring-inset",
            )}
          />
        }
        aria-label={label}
        data-studio-area-name-tab=""
        {...controlDataAttributes}
      >
        <span className="truncate">{words}</span>
        <span className="flex size-5 shrink-0 items-center justify-center rounded-sm text-fg-3">
          <EllipsisVertical className="size-3.5" strokeWidth={1.75} aria-hidden />
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-[300px]">
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** A quiet line along the bottom of an area, under the view it shows, saying what that view shows; the view above keeps all its room for its own tools. */
export function StudioAreaShowsLine({ children, ...controlDataAttributes }: { children: ReactNode } & ControlDataAttributes) {
  return (
    <p className={cn("truncate border-t border-studio-area-outline px-3 py-0.5 text-xs text-fg-2", STUDIO_AREA_HEADER_BAR_SURFACE_CLASS_NAMES)} {...controlDataAttributes}>
      {children}
    </p>
  );
}

/**
 * What an area shows, at the top of its menu: `words` naming it, a menu row the keyboard and a screen reader reach though it
 * cannot be chosen, then a choice among `choices` when there are several and `onChosen` is given, and a separator under them.
 */
export function StudioAreaMenuShows<Choice extends string>({
  words,
  choices,
  chosen,
  onChosen,
  dataAttributeOfEachChoice,
  ...controlDataAttributes
}: {
  words: ReactNode;
  choices: readonly MenuSingleChoice<Choice>[];
  chosen: Choice;
  onChosen: ((choice: Choice) => void) | undefined;
  dataAttributeOfEachChoice: ControlDataAttributeName;
} & ControlDataAttributes) {
  return (
    <>
      <MenuGroup label="Shows">
        <DropdownMenuItem disabled className="px-2" {...controlDataAttributes}>
          {words}
        </DropdownMenuItem>
        {choices.length > 1 && onChosen !== undefined && <MenuSingleChoiceGroup closesTheMenuOnChoice choices={choices} chosen={chosen} onChosen={onChosen} dataAttributeOfEachChoice={dataAttributeOfEachChoice} />}
      </MenuGroup>
      <MenuSeparator />
    </>
  );
}

/** A choice in a view's toolbar row, as "Show [Assets ▾]": a quiet word naming what it chooses, then a header menu of the choices. */
export function StudioAreaHeaderChoiceMenu({
  leadingWord,
  words,
  label,
  children,
  ...controlDataAttributes
}: {
  leadingWord: string;
  words: string;
  /** The button's accessible name, saying what is chosen now, as "Show: Assets". */
  label: string;
  children: ReactNode;
} & ControlDataAttributes) {
  return (
    <span className="flex shrink-0 items-center gap-1.5">
      <span className="text-2xs text-fg-3">{leadingWord}</span>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" className={STUDIO_AREA_HEADER_MENU_BUTTON_CLASS_NAMES} />} aria-label={label} {...controlDataAttributes}>
          {words}
          <ChevronDown className="size-3 text-fg-3" strokeWidth={1.75} aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-auto min-w-44">
          {children}
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  );
}
