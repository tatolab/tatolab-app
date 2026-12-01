import { cn } from "cn";
import { ArrowRight, ChevronDown, ChevronRight, FolderOpen, Link2, LogIn, RotateCcw, Unlink, X } from "lucide-react";
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { ControlDataAttributes } from "./support/control_data_attributes";
import { WithControlTooltip } from "./control_tooltip";
import { RefusalLine } from "./refusal_line";
import { IconButton } from "./icon_button";
import { MenuItem, MenuNote, RightClickMenu, RightClickMenuItem } from "./menus";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "./ui/dropdown-menu";
import { MatchedWords } from "./matched_words";
import type { PinType } from "../pin_type_readings";
import { pinTypeKeyOfTheType } from "../pin_model/pin_type_words";

/**
 * A titled group of a details panel that folds away, open at first: its title in sentence case on the panel's own
 * margin with its count beside it, as Figma's and Linear's side panels title theirs, and the chevron that folds it at
 * the far end, shown while the pointer rests on the title or while it is folded.
 */
export function PropertySection({
  title,
  aside,
  children,
  ...controlDataAttributes
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
} & ControlDataAttributes) {
  const [isOpen, setIsOpen] = useState(true);
  const contentsId = useId();
  const ChevronIcon = isOpen ? ChevronDown : ChevronRight;
  return (
    <section className="flex min-w-0 flex-col border-b last:border-b-0" {...controlDataAttributes}>
      <h3 className="m-0">
        <button
          type="button"
          className="group/section-title flex h-8 w-full items-center gap-1.5 pr-3 pl-4 text-left text-xs font-semibold text-fg-2 outline-none hover:text-fg focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          aria-expanded={isOpen}
          aria-controls={contentsId}
          onClick={() => setIsOpen(!isOpen)}
        >
          <span className="truncate">{title}</span>
          {aside !== undefined && <span className="shrink-0 font-normal text-fg-3" data-property-section-aside="">{aside}</span>}
          <span className={cn("ml-auto flex size-6 shrink-0 items-center justify-center text-fg-3", isOpen && "opacity-0 group-hover/section-title:opacity-100 group-focus-visible/section-title:opacity-100")}>
            <ChevronIcon className="size-3.5" strokeWidth={1.75} aria-hidden />
          </span>
        </button>
      </h3>
      {isOpen && (
        <div id={contentsId} className="flex min-w-0 flex-col gap-1 pr-3 pb-3 pl-4">
          {children}
        </div>
      )}
    </section>
  );
}

/** A property row's columns: its name, its field, and room for its reset. */
const PROPERTY_ROW_GRID_CLASS_NAMES = "grid-cols-[minmax(0,2fr)_minmax(0,3fr)_1.5rem]";

/**
 * One property: its name in words in a right-aligned column, what it means while the pointer rests on the name, its
 * value's field, a reset beside it while the value is the node's own, and the runtime's refusal of an edit under it.
 */
export function PropertyRow({
  label,
  meaning,
  reset,
  refusal = null,
  searchWords = "",
  children,
  ...controlDataAttributes
}: {
  label: string;
  meaning?: string;
  /** What a search field over the properties holds: the part of the name it matches is marked. */
  searchWords?: string;
  /** Puts the type's default back; absent while the value is already its type's. */
  reset?: { label: string; onReset: () => void };
  /** Why the runtime refused the last edit of this property, in its own words. */
  refusal?: string | null;
  children: (fieldId: string) => ReactNode;
} & ControlDataAttributes) {
  const fieldId = useId();
  return (
    <div className="flex min-w-0 flex-col" {...controlDataAttributes}>
      <div className={cn("grid min-w-0 items-center gap-2", PROPERTY_ROW_GRID_CLASS_NAMES)}>
        <WithControlTooltip
          tooltip={meaning}
          isWide
          control={
            <label htmlFor={fieldId} className="truncate text-right text-xs text-fg-2">
              <MatchedWords words={label} searchWords={searchWords} />
            </label>
          }
        />
        <div className="min-w-0">{children(fieldId)}</div>
        {reset === undefined ? <span /> : <IconButton icon={RotateCcw} label={reset.label} size="compact" onPressed={reset.onReset} data-property-reset />}
      </div>
      {refusal !== null && (
        <div className={cn("grid gap-2", PROPERTY_ROW_GRID_CLASS_NAMES)} data-property-refusal>
          <div className="col-span-2 col-start-2 min-w-0">
            <RefusalLine words={refusal} layout="under_field" />
          </div>
        </div>
      )}
    </div>
  );
}

/** A field's look; inside an input's pill it is a smaller well, since the pill draws the ground. */
const PROPERTY_FIELD_CLASS_NAMES = "h-6 w-full min-w-0 rounded-[4px] border-0 bg-studio-control px-2 text-[11.5px] outline-none focus-visible:ring-2 focus-visible:ring-ring in-data-[property-pill]:h-5 in-data-[property-pill]:bg-well";

/** A property field's look on a box holding its input, ringed while the input inside holds the keyboard's focus. */
const PROPERTY_FIELD_HOLDING_AN_INPUT_CLASS_NAMES = "h-6 w-full min-w-0 rounded-[4px] bg-studio-control px-2 text-[11.5px] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring in-data-[property-pill]:h-5 in-data-[property-pill]:bg-well";

/** How a value that is not the node's own reads: its type's default, dimmed. */
function valueToneClassName(isTheTypesDefault: boolean): string {
  return isTheTypesDefault ? "text-fg-3" : "text-fg";
}

/** The words a field holds while it is edited: what it shows until it is changed, Enter or leaving it commits, Escape puts it back. */
function useWordsEditedInPlace(shownWords: string, onCommitted: ((words: string) => void) | undefined) {
  const [editedWords, setEditedWords] = useState<string | null>(null);
  const isPuttingTheWordsBack = useRef(false);
  const commit = () => {
    if (!isPuttingTheWordsBack.current && editedWords !== null && editedWords !== shownWords) onCommitted?.(editedWords);
    isPuttingTheWordsBack.current = false;
    setEditedWords(null);
  };
  return {
    value: editedWords ?? shownWords,
    readOnly: onCommitted === undefined,
    onChange: (changeEvent: { target: { value: string } }) => setEditedWords(changeEvent.target.value),
    onBlur: commit,
    onKeyDown: (keyEvent: KeyboardEvent<HTMLInputElement>) => {
      if (keyEvent.key === "Enter") keyEvent.currentTarget.blur();
      if (keyEvent.key === "Escape") {
        isPuttingTheWordsBack.current = true;
        keyEvent.currentTarget.blur();
      }
    },
  };
}

/** Words in a field: a machine word, as a path or an id, in Geist Mono; typed, they commit on Enter or on leaving it. */
export function PropertyTextField({
  fieldId,
  words,
  isMachineWord = true,
  isTheTypesDefault = false,
  label,
  onCommitted,
}: {
  fieldId: string;
  words: string;
  /** The field's accessible name where no label points at it, as "Value of brightness". */
  label?: string;
  isMachineWord?: boolean;
  isTheTypesDefault?: boolean;
  /** Absent for words that are only shown. */
  onCommitted?: (words: string) => void;
}) {
  const editing = useWordsEditedInPlace(words, onCommitted);
  return <input id={fieldId} aria-label={label} {...editing} className={cn(PROPERTY_FIELD_CLASS_NAMES, isMachineWord && "font-mono", valueToneClassName(isTheTypesDefault))} />;
}

/** A name edited in place as a heading: it reads as a title until it is focused, and commits on Enter or on leaving it; a plain heading where it can't be edited. */
export function PropertyHeadingNameField({
  label,
  name,
  onCommitted,
}: {
  /** The field's accessible name, as "Node name". */
  label: string;
  name: string;
  /** Absent for a name that is only shown. */
  onCommitted?: (name: string) => void;
}) {
  const editing = useWordsEditedInPlace(name, onCommitted);
  if (onCommitted === undefined) return <h2 className="min-w-0 truncate px-1 text-[13.5px] leading-7 font-semibold text-fg">{name}</h2>;
  return (
    <input
      aria-label={label}
      {...editing}
      className="h-7 w-full min-w-0 rounded-[4px] border-0 bg-transparent px-1 text-[13.5px] font-semibold text-fg outline-none hover:bg-hover focus:bg-studio-control focus-visible:ring-2 focus-visible:ring-ring"
      data-property-heading-name
    />
  );
}

/** The socket colour of the pin type `pinType` as a mark before its words, as a choice of a type shows each it offers. */
function PinTypeMark({ pinType }: { pinType: PinType }) {
  return <span aria-hidden className="node-graph-pin-mark shrink-0" data-pin-type={pinTypeKeyOfTheType(pinType)} data-property-pin-type-mark="" />;
}

/** One of a fixed set of values, drawn as the menu it chooses from; read only without `choices`. A choice of a pin type marks the type held and each type offered with its socket's colour. */
export function PropertyChoiceField({
  fieldId,
  words,
  pinType,
  label,
  isTheTypesDefault = false,
  choices,
  whyItOffersNoChoice,
}: {
  fieldId: string;
  words: string;
  /** The pin type the field holds, when it chooses one, whose socket colour marks its words. */
  pinType?: PinType;
  /** The field's accessible name where no label points at it, as "Value of blend". */
  label?: string;
  isTheTypesDefault?: boolean;
  /** Each value the menu offers, in words, with the pin type it is when it is one, what its tooltip says of it, and what choosing it does. */
  choices?: { words: string; pinType?: PinType; tooltip?: string; onChosen: () => void }[];
  /** What the menu says while `choices` is empty. */
  whyItOffersNoChoice?: string;
}) {
  const chevron = <ChevronDown aria-hidden className="pointer-events-none absolute top-1/2 right-1.5 size-3.5 -translate-y-1/2 text-fg-3" strokeWidth={1.75} />;
  if (choices === undefined) {
    return (
      <div className={cn(PROPERTY_FIELD_HOLDING_AN_INPUT_CLASS_NAMES, "relative flex items-center gap-1.5 pr-6")}>
        {pinType !== undefined && <PinTypeMark pinType={pinType} />}
        <input id={fieldId} aria-label={label} readOnly value={words} className={cn("min-w-0 flex-1 bg-transparent font-mono outline-none", valueToneClassName(isTheTypesDefault))} />
        {chevron}
      </div>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger id={fieldId} aria-label={label} className={cn(PROPERTY_FIELD_CLASS_NAMES, "relative flex items-center gap-1.5 pr-6 text-left font-mono", valueToneClassName(isTheTypesDefault))}>
        {pinType !== undefined && <PinTypeMark pinType={pinType} />}
        <span className="truncate">{words}</span>
        {chevron}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-auto min-w-40">
        {choices.length === 0 && whyItOffersNoChoice !== undefined && <MenuNote>{whyItOffersNoChoice}</MenuNote>}
        {choices.map((choice, index) => (
          <MenuItem key={`${index}-${choice.words}`} tooltip={choice.tooltip} onChosen={choice.onChosen} leading={choice.pinType === undefined ? undefined : <PinTypeMark pinType={choice.pinType} />}>
            <span className="font-mono text-xs">{choice.words}</span>
          </MenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Two fields that set one value, side by side and sharing the row's width, as a choice of a type and the narrowing beside it. */
export function PropertyFieldsSideBySide({ children }: { children: ReactNode }) {
  return <div className="flex min-w-0 gap-1 *:min-w-0 *:flex-1">{children}</div>;
}

/** How a field naming a project asset opens the asset picker: the button's name, why it cannot now, and what pressing it does. */
export interface PropertyAssetChoosing {
  label: string;
  disabledReason: string | null;
  onChooseAsked: () => void;
}

/** A field naming a project asset: a small picture of the asset when it has one, its words read only, and an icon button beside them that opens the asset picker, left out where `choosing` is not given, with one that names no asset where `clearing` is. */
export function PropertyAssetField({
  fieldId,
  words,
  label,
  previewPictureUrl,
  isTheTypesDefault = false,
  choosing,
  clearing,
}: {
  fieldId: string;
  words: string;
  /** The field's accessible name where no label points at it, as "Value of footage". */
  label?: string;
  /** A `data:` URL of the asset's preview picture, `null` while it has none or none is read yet. */
  previewPictureUrl: string | null;
  isTheTypesDefault?: boolean;
  choosing?: PropertyAssetChoosing;
  clearing?: { label: string; onCleared: () => void };
}) {
  return (
    <div className="flex min-w-0 items-center gap-1" data-property-asset-field="">
      <div className={cn(PROPERTY_FIELD_HOLDING_AN_INPUT_CLASS_NAMES, "flex items-center gap-1.5 pl-0.5")}>
        {previewPictureUrl !== null && (
          <img src={previewPictureUrl} alt="" draggable={false} className="h-5 w-[30px] shrink-0 rounded-[3px] bg-well object-cover" data-property-asset-picture="" />
        )}
        <input id={fieldId} aria-label={label} readOnly value={words} title={words} className={cn("min-w-0 flex-1 bg-transparent font-mono outline-none", previewPictureUrl === null && "pl-1.5", valueToneClassName(isTheTypesDefault))} />
      </div>
      {clearing !== undefined && <IconButton icon={X} label={clearing.label} size="compact" onPressed={clearing.onCleared} data-property-asset-clear="" />}
      {choosing !== undefined && <IconButton icon={FolderOpen} label={choosing.label} disabledReason={choosing.disabledReason} size="compact" onPressed={choosing.onChooseAsked} data-property-asset-choose="" />}
    </div>
  );
}

/** The node and port at a link's other end: the node's title in bold and, quieter, its port, with what can be done to the link from here. */
export interface PropertyPortLinkedEnd {
  nodeTitle: string;
  port: string;
  /** Names the link apart from the port's others, where two nodes' titles read the same. */
  linkKey: string;
  /** Selects the node at the other end; absent where the row offers no way there. */
  jump?: { label: string; onJumped: () => void };
  /** Takes the link out; absent where the graph can't be edited. */
  disconnection?: { label: string; onDisconnected: () => void };
}

/**
 * One link of a port as its value: the node and port at the other end, which selects that node where `jump` is given.
 * The link is taken out from the menu a right-click on it opens, never from a button on the row, so a click meant for the
 * row can't take it out; links are made on the canvas.
 */
function PropertyPortLinkedEndLine({ linkedEnd, direction }: { linkedEnd: PropertyPortLinkedEnd; direction: "input" | "output" }) {
  // An input's driver reads quietly under its name, `from Node › port`; each input an output feeds reads beside its name.
  const words =
    direction === "input" ? (
      <>
        <Link2 className="size-3 shrink-0 text-fg-3" strokeWidth={1.75} aria-hidden />
        <span className="min-w-0 truncate text-fg-3">
          from <span className="font-medium text-fg-2">{linkedEnd.nodeTitle}</span> › {linkedEnd.port}
        </span>
      </>
    ) : (
      <>
        <ArrowRight className="size-3 shrink-0 text-fg-3" strokeWidth={1.75} aria-hidden />
        <span className="min-w-0 truncate">
          <span className="font-medium text-fg">{linkedEnd.nodeTitle}</span>
          <span className="text-fg-3"> › {linkedEnd.port}</span>
        </span>
      </>
    );
  const linkClassName = cn("flex h-5 min-w-0 items-center gap-1.5 rounded-[4px] px-1 text-left", direction === "input" ? "-ml-1 text-2xs" : "text-xs");
  const line = (
    <div className={cn("flex min-w-0 items-center", direction === "input" ? "justify-start" : "justify-end")} title={`${linkedEnd.nodeTitle} › ${linkedEnd.port}`} data-property-port-linked-end={`${linkedEnd.nodeTitle} › ${linkedEnd.port}`}>
      {linkedEnd.jump === undefined ? (
        <span className={linkClassName}>{words}</span>
      ) : (
        <button type="button" aria-label={linkedEnd.jump.label} className={cn(linkClassName, "outline-none hover:bg-hover focus-visible:ring-2 focus-visible:ring-ring")} onClick={linkedEnd.jump.onJumped} data-property-port-linked-end-jump>
          {words}
        </button>
      )}
    </div>
  );
  const { disconnection } = linkedEnd;
  if (disconnection === undefined) return line;
  return (
    <RightClickMenu
      label={`Link to ${linkedEnd.nodeTitle} › ${linkedEnd.port}`}
      choices={
        <RightClickMenuItem icon={Unlink} isDestructive onChosen={disconnection.onDisconnected} data-property-port-linked-end-disconnect>
          {disconnection.label}
        </RightClickMenuItem>
      }
    >
      {line}
    </RightClickMenu>
  );
}

/** Where the value an unwired input shows comes from: its type's default, the value saved with the stream, or a live value Perform holds over it. */
export type PropertyValueComesFrom = "default" | "saved" | "live";

/** How a pill reads its value in each state: quiet at its default, brighter and heavier once saved or held live, with an edge of the warning colour while held live. */
const PILL_VALUE_CLASS_NAMES: Record<PropertyValueComesFrom, string> = {
  default: "[--property-value-colour:var(--fg-2)] [--property-value-weight:400]",
  saved: "[--property-value-colour:var(--fg)] [--property-value-weight:500]",
  live: "[--property-value-colour:var(--fg)] [--property-value-weight:500] shadow-[inset_2px_0_0_var(--warn)]",
};

/** A port row's columns: its pill, and a column as wide on every row at its end for its reset, the word Live or its promotion, so every pill ends at one edge. */
const PORT_ROW_GRID_CLASS_NAMES = "grid-cols-[minmax(0,1fr)_1.5rem]";

/**
 * A port of the node as one pill, as ComfyUI draws a node's widgets: its name on the left, which tells its type,
 * description and stream facts while the pointer rests on it, and its value's control on the right, in the pill's own
 * ground. A control that is one number field fills the whole pill under the name, so a drag anywhere on it moves the
 * number, and a ranged number fills as far as it lies across its range in its pin's colour. A value made of several
 * parts, a list or lines of text go under the name. A wired input's pill keeps its place, read-only on a faint stripe, with
 * what its wire carries live in its value's place and `from Node › port` under its name, as TouchDesigner and Houdini show a
 * driven parameter; an output's pill steps back to an outline and names each input it feeds. Its socket, in its pin's colour,
 * starts the pill, so every pill lines up with its section's title; its reset or the word Live while Perform holds it, and its
 * promotion, sit outside it on the right.
 */
export function PropertyPortRow({
  direction,
  portName,
  typeWords,
  pinTypeKey,
  pinMark,
  meaning,
  linkedEnds,
  description,
  valueComesFrom,
  unlinkedValue,
  wireCarries,
  wireReading,
  reset,
  promotion,
  refusal = null,
  searchWords = "",
}: {
  direction: "input" | "output";
  portName: string;
  /** What a search field over the properties holds: the part of the port's name it matches is marked. */
  searchWords?: string;
  /** Its type and flow in words, shown while the pointer rests on its name. */
  typeWords: string;
  /** Its pin type's key, whose socket colour fills a ranged number; absent for a port with no exact type. */
  pinTypeKey?: string;
  /** The mark that starts its pill, in a slot as wide on every row, so every name lines up. */
  pinMark: ReactNode;
  meaning?: string;
  linkedEnds: readonly PropertyPortLinkedEnd[];
  /** What its node type says it means, shown while the pointer rests on its name; absent where it says nothing. */
  description?: string;
  /** Where the value an unwired input shows comes from; absent where it reads none. */
  valueComesFrom?: PropertyValueComesFrom;
  /** The field of the value an unjoined input holds; absent where it takes none. */
  unlinkedValue?: ReactNode;
  /** What the wire into a wired input carries, read live, in the pill's value place; absent where the row shows only where the wire comes from. */
  wireCarries?: ReactNode;
  /** The control that shows what the wire carries into an input holding no value of its own, under its pill, its row hidden while the table has none for it; absent where none may draw it. */
  wireReading?: ReactNode;
  /** Takes the input's own value off, so it reads its default; absent while it holds none or can't be edited. */
  reset?: { label: string; onReset: () => void };
  /** Feeds the input from a new Graph Input of the stream; absent where it can't be. */
  promotion?: { label: string; onPromoted: () => void };
  refusal?: string | null;
}) {
  const nameTooltip = [description, typeWords, meaning].filter((words): words is string => words !== undefined && words !== "");
  const isLinked = linkedEnds.length > 0;
  const isAWiredInput = isLinked && direction === "input";
  const name = (
    <WithControlTooltip
      tooltip={
        nameTooltip.length === 0 ? undefined : (
          <span className="flex flex-col gap-0.5">
            {nameTooltip.map((words, index) => (
              <span key={index} className={index === 0 ? undefined : "text-fg-3"}>
                {words}
              </span>
            ))}
          </span>
        )
      }
      isWide
      control={
        <span className="relative z-10 flex max-w-[60%] min-w-0 shrink-0 items-center gap-1.5 self-start" data-property-pill-name>
          <span className="flex shrink-0">{pinMark}</span>
          <span className="flex h-[26px] min-w-0 items-center truncate text-xs text-fg-2" data-properties-port-name>
            <MatchedWords words={portName} searchWords={searchWords} />
          </span>
          <span className="sr-only" data-properties-port-type-words>
            {typeWords}
          </span>
          {description !== undefined && (
            <span className="sr-only" data-properties-input-description>
              {description}
            </span>
          )}
        </span>
      }
    />
  );
  return (
    <div className="group/port flex min-w-0 flex-col gap-0.5" data-properties-port={portName} data-properties-port-direction={direction}>
      <div className={cn("grid min-w-0 items-start gap-1", PORT_ROW_GRID_CLASS_NAMES)}>
        <div
          className={cn(
            "relative flex min-h-[26px] min-w-0 flex-wrap items-center gap-x-2 rounded-[6px] pr-1.5 pl-2 [--property-pill-name-room:60%] has-[[data-stacks-under-its-name]]:pb-1.5",
            isAWiredInput
              ? "bg-[repeating-linear-gradient(135deg,var(--studio-control)_0_6px,color-mix(in_oklab,var(--studio-control)_78%,var(--well))_6px_12px)] pb-0.5"
              : isLinked || unlinkedValue === undefined
                ? "shadow-[inset_0_0_0_1px_var(--line-strong)]"
                : "bg-studio-control hover:bg-studio-pill-hover",
            !isLinked && valueComesFrom !== undefined && PILL_VALUE_CLASS_NAMES[valueComesFrom],
            "[--property-range-fill:color-mix(in_oklab,var(--node-graph-pin-colour,var(--studio-range-fill))_26%,transparent)]",
          )}
          data-pin-type={pinTypeKey}
          data-property-value-comes-from={isLinked ? undefined : valueComesFrom}
          data-property-pill-wired={isAWiredInput ? "" : undefined}
          data-property-pill
        >
          {name}
          <div
            className={cn(
              "flex min-w-0 flex-1 items-center justify-end",
              "has-[[data-fills-the-pill]]:absolute has-[[data-fills-the-pill]]:inset-0",
              "has-[[data-stacks-under-its-name]]:basis-full has-[[data-stacks-under-its-name]]:justify-stretch",
            )}
            data-property-pill-value
          >
            {isAWiredInput ? (
              wireCarries
            ) : isLinked ? (
              <div className="flex min-w-0 flex-col">
                {linkedEnds.map((linkedEnd) => (
                  <PropertyPortLinkedEndLine key={linkedEnd.linkKey} linkedEnd={linkedEnd} direction={direction} />
                ))}
              </div>
            ) : (
              (unlinkedValue ?? <span className="text-xs text-fg-3">Not connected</span>)
            )}
          </div>
          {isAWiredInput && (
            <div className="flex min-w-0 basis-full flex-col pl-4" data-property-port-linked-ends="">
              {linkedEnds.map((linkedEnd) => (
                <PropertyPortLinkedEndLine key={linkedEnd.linkKey} linkedEnd={linkedEnd} direction={direction} />
              ))}
            </div>
          )}
        </div>
        <span className="flex h-[26px] items-center justify-center">
          {!isLinked && valueComesFrom === "live" && (
            <span className="px-0.5 text-2xs font-medium text-warn-text" data-properties-input-comes-from="live">
              Live
            </span>
          )}
          {reset !== undefined && <IconButton icon={RotateCcw} label={reset.label} size="compact" onPressed={reset.onReset} data-properties-input-reset />}
          {promotion !== undefined && (
            <span className="opacity-0 group-hover/port:opacity-100 focus-within:opacity-100">
              <IconButton icon={LogIn} label={promotion.label} size="compact" onPressed={promotion.onPromoted} data-properties-input-promote />
            </span>
          )}
        </span>
      </div>
      {/* The row hides while its control's slot shows `no_control`, matched by its start since an underscore in a class names a space. */}
      {wireReading !== undefined && (
        <div className={cn("grid min-w-0 gap-1 has-[[data-input-control-shows^=no]]:hidden", PORT_ROW_GRID_CLASS_NAMES)} data-properties-input-wire-reading>
          <div className="min-w-0">{wireReading}</div>
        </div>
      )}
      {refusal !== null && (
        <div className="min-w-0 pl-2" data-property-refusal>
          <RefusalLine words={refusal} layout="under_field" />
        </div>
      )}
    </div>
  );
}
