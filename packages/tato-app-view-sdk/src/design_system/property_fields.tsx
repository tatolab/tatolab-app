import { cn } from "cn";
import { ChevronDown, ChevronRight, Ellipsis, FolderOpen, Link2, Plus, RotateCcw, Unlink, X } from "lucide-react";
import { Fragment, useId, useState, type ComponentPropsWithRef, type ReactNode } from "react";
import type { ControlDataAttributes } from "./support/control_data_attributes";
import { useWordsEditedInPlace } from "./support/words_edited_in_place";
import { WithCardTooltip, WithControlTooltip } from "./control_tooltip";
import { RefusalLine } from "./refusal_line";
import { IconButton } from "./icon_button";
import { IconButtonMenu, MenuGroup, MenuItem, MenuNote, MenuSeparator, RightClickMenu, RightClickMenuItem } from "./menus";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "./ui/dropdown-menu";
import { MatchedWords } from "./matched_words";
import type { PinType } from "../pin_type_readings";
import { pinTypeKeyOfTheType } from "../pin_model/pin_type_words";

/** A property row's columns, as Unreal's Details panel lays them: its name, its value, its reset, and its link mark, each as wide on every row so they line up down the panel. */
const PROPERTY_COLUMNS_CLASS_NAMES = "grid-cols-[minmax(0,2fr)_minmax(0,3fr)_1.5rem_1.5rem] gap-x-3";

/** The faint lines between a section's columns, each in the middle of the gap between two, so none touches a row's name, field or button. */
function PropertyColumnRules() {
  return (
    <div className={cn("pointer-events-none absolute inset-y-0 right-3 left-7 grid", PROPERTY_COLUMNS_CLASS_NAMES)} aria-hidden data-property-column-rules="">
      {[0, 1, 2].map((column) => (
        <span key={column} className="relative after:absolute after:inset-y-0 after:-right-1.5 after:w-px after:bg-[color-mix(in_oklab,var(--fg)_6%,transparent)]" />
      ))}
    </div>
  );
}

/**
 * A titled group of a details panel that folds away, open at first: its title in sentence case on the panel's own
 * margin with its count beside it, as Figma's and Linear's side panels title theirs, and the chevron that folds it at
 * the far end, shown while the pointer rests on the title or while it is folded. Its rows sit a step in from its title,
 * and a section of rows in columns draws a faint line between each column.
 */
export function PropertySection({
  title,
  aside,
  hasColumnRules = false,
  children,
  ...controlDataAttributes
}: {
  title: string;
  aside?: ReactNode;
  /** Whether its rows are `PropertyRow`s and `PropertyPortRow`s, whose columns it draws lines between. */
  hasColumnRules?: boolean;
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
          <span className="ml-auto flex size-6 shrink-0 items-center justify-center text-fg-3 group-hover/section-title:text-fg-2">
            <ChevronIcon className="size-3.5" strokeWidth={1.75} aria-hidden />
          </span>
        </button>
      </h3>
      {isOpen && (
        <div id={contentsId} className="relative flex min-w-0 flex-col gap-1 pr-3 pb-3 pl-7">
          {hasColumnRules && <PropertyColumnRules />}
          {children}
        </div>
      )}
    </section>
  );
}

/**
 * The chevron that folds a group of rows, in the narrow column left of the names that every row keeps for it, so a name that
 * folds lines up with the names that don't.
 */
function FoldChevron({ isOpen }: { isOpen: boolean }) {
  const ChevronIcon = isOpen ? ChevronDown : ChevronRight;
  return (
    <span className="-ml-4 flex w-4 shrink-0 justify-center" data-property-fold-chevron="">
      <ChevronIcon className="size-3 text-fg-3" strokeWidth={2} aria-hidden />
    </span>
  );
}

/**
 * An array of a node's ports, as Unreal's Details panel draws one: a row in the panel's columns at the level of the ports
 * around it, its name read as any pin's name, how many elements it holds in the value column, and the button that adds an
 * element always shown in the reset column. It folds by the chevron left of its name once it holds an element; its elements
 * sit a step in under it.
 */
export function PropertyArray({
  name,
  words = name,
  countWords,
  holdsElements,
  addition,
  searchWords = "",
  children,
  ...controlDataAttributes
}: {
  name: string;
  /** What its title reads, as a person reads the group's name: "Video in" for `video_in`; its name when absent. */
  words?: string;
  /** How many elements it holds, in words, as "4 items". */
  countWords: string;
  /** Whether it holds an element, which it folds away; one that holds none has nothing to fold. */
  holdsElements: boolean;
  /** Adds an element after its last; absent where it can't take one. */
  addition?: { label: string; onAdded: () => void };
  searchWords?: string;
  children: ReactNode;
} & ControlDataAttributes) {
  const [isOpen, setIsOpen] = useState(true);
  const elementsId = useId();
  const title = (
    <span className="min-w-0 truncate text-xs text-fg-2">
      <MatchedWords words={words} searchWords={searchWords} />
    </span>
  );
  return (
    <div className="flex min-w-0 flex-col gap-1" data-property-array={name} {...controlDataAttributes}>
      <div className={cn("-mx-1.5 grid min-w-0 items-center rounded-[4px] px-1.5 hover:bg-hover", PROPERTY_COLUMNS_CLASS_NAMES)} data-property-array-row>
        {holdsElements ? (
          <button
            type="button"
            className="flex h-[26px] min-w-0 items-center rounded-[3px] text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-expanded={isOpen}
            aria-controls={elementsId}
            onClick={() => setIsOpen(!isOpen)}
            data-property-array-fold={name}
          >
            <FoldChevron isOpen={isOpen} />
            {title}
          </button>
        ) : (
          <span className="flex h-[26px] min-w-0 items-center">{title}</span>
        )}
        {/* The count sits on a plain fill, as a wired field without its stripes, its words where every field's words start. */}
        <span className="flex min-h-[26px] min-w-0 items-center rounded-[3px] bg-(--studio-control) px-2" aria-readonly="true" data-property-array-count-field>
          <span className="min-w-0 truncate text-xs text-fg-3" data-property-array-count={name}>
            {countWords}
          </span>
        </span>
        {addition === undefined ? <span /> : <IconButton icon={Plus} label={addition.label} size="compact" onPressed={addition.onAdded} data-property-array-add={name} />}
        <span />
      </div>
      {holdsElements && isOpen && (
        <div id={elementsId} className="flex min-w-0 flex-col gap-1 [--property-name-indent:16px]" data-property-array-elements={name}>
          {children}
        </div>
      )}
    </div>
  );
}

/**
 * One element of a `PropertyArray` holding several ports, folding away under its title a step in, with a menu of what can
 * be done to it in the reset column, and its rows a step in under its title. Folded, it shows only its title. An element of
 * one port is that port's row titled as the element, with the menu beside it, so it has nothing of its own to fold.
 */
export function PropertyArrayElement({
  title,
  menuLabel,
  menuItems,
  children,
  ...controlDataAttributes
}: {
  title: string;
  /** The accessible name of its menu, as "More for Item 2". */
  menuLabel: string;
  /** The items of its menu; absent where nothing can be done to it. */
  menuItems?: ReactNode;
  children: ReactNode;
} & ControlDataAttributes) {
  const [isOpen, setIsOpen] = useState(true);
  const rowsId = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1" data-property-array-element={title} {...controlDataAttributes}>
      <div className={cn("-mx-1.5 grid min-w-0 items-center rounded-[4px] px-1.5 hover:bg-hover", PROPERTY_COLUMNS_CLASS_NAMES)} data-property-array-element-row>
        <button
          type="button"
          className="flex h-[26px] min-w-0 items-center pl-(--property-name-indent,0px) rounded-[3px] text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-expanded={isOpen}
          aria-controls={rowsId}
          onClick={() => setIsOpen(!isOpen)}
          data-property-array-element-fold={title}
        >
          <FoldChevron isOpen={isOpen} />
          <span className="min-w-0 truncate text-xs text-fg-2">{title}</span>
        </button>
        <span />
        <PropertyArrayElementMenu label={menuLabel} title={title} menuItems={menuItems} />
        <span />
      </div>
      {isOpen && (
        <div id={rowsId} className="flex min-w-0 flex-col gap-1 [--property-name-indent:32px]">
          {children}
        </div>
      )}
    </div>
  );
}

/** The menu of what can be done to an element of an array, in the reset column; an empty cell where nothing can. */
export function PropertyArrayElementMenu({ label, title, menuItems }: { label: string; title: string; menuItems?: ReactNode }) {
  if (menuItems === undefined) return <span />;
  return (
    <IconButtonMenu icon={Ellipsis} label={label} size="compact" data-property-array-element-menu={title}>
      {menuItems}
    </IconButtonMenu>
  );
}

/**
 * One property: its name in words in its column, what it means while the pointer rests on the name, its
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
      <div className={cn("grid min-w-0 items-center", PROPERTY_COLUMNS_CLASS_NAMES)}>
        <WithControlTooltip
          tooltip={meaning}
          isWide
          control={
            <label htmlFor={fieldId} className="truncate text-xs text-fg-2">
              <MatchedWords words={label} searchWords={searchWords} />
            </label>
          }
        />
        <div className="min-w-0">{children(fieldId)}</div>
        {reset === undefined ? <span /> : <IconButton icon={RotateCcw} label={reset.label} size="compact" onPressed={reset.onReset} data-property-reset />}
        <span />
      </div>
      {refusal !== null && (
        <div className={cn("grid", PROPERTY_COLUMNS_CLASS_NAMES)} data-property-refusal>
          <div className="col-span-3 col-start-2 min-w-0">
            <RefusalLine words={refusal} layout="under_field" />
          </div>
        </div>
      )}
    </div>
  );
}

/** A field's look; inside an input's pill it is a smaller well, since the pill draws the ground. */
const PROPERTY_FIELD_CLASS_NAMES =
  "h-6 w-full min-w-0 rounded-[3px] border-0 bg-well px-2 text-[11.5px] shadow-[inset_0_0_0_1px_var(--studio-graph-card-line)] outline-none hover:shadow-[inset_0_0_0_1px_var(--fg-4)] focus-visible:shadow-[inset_0_0_0_1px_var(--ring)] in-data-[node-graph-card]:h-5 in-data-[node-graph-card]:rounded-[2px] in-data-[property-pill]:h-5 in-data-[property-pill]:bg-transparent in-data-[property-pill]:shadow-none";

/** A property field's look on a box holding its input, ringed while the input inside holds the keyboard's focus. */
const PROPERTY_FIELD_HOLDING_AN_INPUT_CLASS_NAMES =
  "h-6 w-full min-w-0 rounded-[3px] bg-well px-2 text-[11.5px] shadow-[inset_0_0_0_1px_var(--studio-graph-card-line)] has-[:focus-visible]:shadow-[inset_0_0_0_1px_var(--ring)] in-data-[node-graph-card]:h-5 in-data-[node-graph-card]:rounded-[2px] in-data-[property-pill]:h-5 in-data-[property-pill]:bg-transparent in-data-[property-pill]:shadow-none";

/**
 * A field that is its input's whole pill in Properties: as tall as the pill and starting where its words do, with no ring of its
 * own, since the pill rings itself while the field holds the keyboard. Outside a pill it changes nothing.
 */
const PROPERTY_FIELD_FILLING_THE_PILL_CLASS_NAMES =
  "in-data-[property-pill]:h-auto in-data-[property-pill]:flex-1 in-data-[property-pill]:pl-(--property-pill-name-room,8px) in-data-[property-pill]:focus-visible:shadow-none in-data-[property-pill]:has-[:focus-visible]:shadow-none";

/** How a value that is not the node's own reads: its type's default, dimmed. */
function valueToneClassName(isTheTypesDefault: boolean): string {
  return isTheTypesDefault ? "text-fg-3" : "text-fg";
}

/** Words in a field: a machine word, as a path or an id, in Geist Mono; typed, they commit on Enter or on leaving it. */
export function PropertyTextField({
  fieldId,
  words,
  isMachineWord = true,
  isTheTypesDefault = false,
  label,
  placeholder,
  onCommitted,
}: {
  fieldId: string;
  words: string;
  /** What stands in the field while it holds no words, as what is taken then. */
  placeholder?: string;
  /** The field's accessible name where no label points at it, as "Value of brightness". */
  label?: string;
  isMachineWord?: boolean;
  isTheTypesDefault?: boolean;
  /** Absent for words that are only shown. */
  onCommitted?: (words: string) => void;
}) {
  const editing = useWordsEditedInPlace(words, onCommitted);
  return <input id={fieldId} aria-label={label} placeholder={placeholder} {...editing} className={cn(PROPERTY_FIELD_CLASS_NAMES, "placeholder:text-fg-3", isMachineWord && "font-mono", valueToneClassName(isTheTypesDefault))} />;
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

/** The socket color of the pin type `pinType` as a mark before its words, as a choice of a type shows each it offers. */
function PinTypeMark({ pinType }: { pinType: PinType }) {
  return <span aria-hidden className="node-graph-pin-mark shrink-0" data-pin-type={pinTypeKeyOfTheType(pinType)} data-property-pin-type-mark="" />;
}

/** One of a fixed set of values, drawn as the menu it chooses from; read only without `choices`. A choice of a pin type marks the type held and each type offered with its socket's color. */
export function PropertyChoiceField({
  fieldId,
  words,
  pinType,
  label,
  isTheTypesDefault = false,
  choices,
  whyItOffersNoChoice,
  fillsThePill = false,
}: {
  fieldId: string;
  words: string;
  /** The pin type the field holds, when it chooses one, whose socket color marks its words. */
  pinType?: PinType;
  /** The field's accessible name where no label points at it, as "Value of blend". */
  label?: string;
  isTheTypesDefault?: boolean;
  /** Each value the menu offers, in words, with the pin type it is when it is one, what its tooltip says of it, the group it is listed under, and what choosing it does; choices of one group are listed together under its label, in the order the first of each comes. */
  choices?: PropertyChoice[];
  /** What the menu says while `choices` is empty. */
  whyItOffersNoChoice?: string;
  /** Whether, as a row's whole value in Properties, it is its input's whole pill, as a number field is, the pill drawing its border and focus ring. */
  fillsThePill?: boolean;
}) {
  const fillClassNames = fillsThePill ? PROPERTY_FIELD_FILLING_THE_PILL_CLASS_NAMES : undefined;
  const chevron = <ChevronDown aria-hidden className="pointer-events-none absolute top-1/2 right-1.5 size-3.5 -translate-y-1/2 text-fg-3" strokeWidth={1.75} />;
  if (choices === undefined) {
    return (
      <div className={cn(PROPERTY_FIELD_HOLDING_AN_INPUT_CLASS_NAMES, "relative flex items-center gap-1.5 pr-6", fillClassNames)} data-fills-the-pill={fillsThePill || undefined}>
        {pinType !== undefined && <PinTypeMark pinType={pinType} />}
        <input id={fieldId} aria-label={label} readOnly value={words} className={cn("min-w-0 flex-1 bg-transparent font-mono outline-none", valueToneClassName(isTheTypesDefault))} />
        {chevron}
      </div>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger id={fieldId} aria-label={label} className={cn(PROPERTY_FIELD_CLASS_NAMES, "relative flex items-center gap-1.5 pr-6 text-left font-mono", valueToneClassName(isTheTypesDefault), fillClassNames)} data-fills-the-pill={fillsThePill || undefined}>
        {pinType !== undefined && <PinTypeMark pinType={pinType} />}
        <span className="truncate">{words}</span>
        {chevron}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-auto min-w-40">
        {choices.length === 0 && whyItOffersNoChoice !== undefined && <MenuNote>{whyItOffersNoChoice}</MenuNote>}
        {choicesInTheirGroups(choices).map(({ group, choicesOfTheGroup }, groupIndex) => {
          const items = choicesOfTheGroup.map((choice, index) => (
            <MenuItem key={`${index}-${choice.words}`} tooltip={choice.tooltip} onChosen={choice.onChosen} leading={choice.pinType === undefined ? undefined : <PinTypeMark pinType={choice.pinType} />}>
              <span className="font-mono text-xs">{choice.words}</span>
            </MenuItem>
          ));
          return (
            <Fragment key={`${groupIndex}-${group ?? ""}`}>
              {groupIndex > 0 && <MenuSeparator />}
              {group === undefined ? items : <MenuGroup label={group}>{items}</MenuGroup>}
            </Fragment>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** One value a choice field's menu offers. */
export interface PropertyChoice {
  /** The value, in words. */
  words: string;
  /** The pin type it is, when it is one, whose socket color marks it. */
  pinType?: PinType;
  /** What its tooltip says of it. */
  tooltip?: string;
  /** The group the menu lists it under, by its label; ungrouped choices are listed together, with no label. */
  group?: string;
  /** What choosing it does. */
  onChosen: () => void;
}

/** `choices` gathered by their group, each group where its first choice comes, the choices of each in their order. */
function choicesInTheirGroups(choices: readonly PropertyChoice[]): { group: string | undefined; choicesOfTheGroup: PropertyChoice[] }[] {
  const groups: { group: string | undefined; choicesOfTheGroup: PropertyChoice[] }[] = [];
  for (const choice of choices) {
    const groupOfTheChoice = groups.find(({ group }) => group === choice.group);
    if (groupOfTheChoice === undefined) groups.push({ group: choice.group, choicesOfTheGroup: [choice] });
    else groupOfTheChoice.choicesOfTheGroup.push(choice);
  }
  return groups;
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
 * The link mark in a linked port's button column: a chain link, naming each `Node › port` at the wire's other end in its
 * tooltip, so the row spends no room on them. A click goes to the node at the other end when there is one; a right-click
 * opens a menu with a way to each node and a way to take each link out, never a button on the row, so a click meant for the
 * row can't take a link out.
 */
function PropertyPortLinkMark({ portName, linkedEnds }: { portName: string; linkedEnds: readonly PropertyPortLinkedEnd[] }) {
  const endWords = (linkedEnd: PropertyPortLinkedEnd) => `${linkedEnd.nodeTitle} › ${linkedEnd.port}`;
  const onlyJump = linkedEnds.length === 1 ? linkedEnds[0]?.jump : undefined;
  const mark = (
    <WithControlTooltip
      tooltip={
        <span className="flex flex-col gap-0.5">
          {linkedEnds.map((linkedEnd) => (
            <span key={linkedEnd.linkKey}>
              <span className="font-medium">{linkedEnd.nodeTitle}</span>
              <span className="text-fg-3"> › {linkedEnd.port}</span>
            </span>
          ))}
        </span>
      }
      control={
        <button
          type="button"
          aria-label={onlyJump?.label ?? `${portName} is linked to ${linkedEnds.map(endWords).join(", ")}`}
          className="flex size-6 items-center justify-center rounded-[4px] text-fg-3 outline-none hover:bg-hover hover:text-fg-2 focus-visible:ring-2 focus-visible:ring-ring"
          onClick={onlyJump?.onJumped}
          data-property-port-linked-mark=""
          data-property-port-linked-end-jump={onlyJump === undefined ? undefined : ""}
        >
          <Link2 className="size-3.5" strokeWidth={1.75} aria-hidden />
          <span className="sr-only">
            {linkedEnds.map((linkedEnd) => (
              <span key={linkedEnd.linkKey} data-property-port-linked-end={endWords(linkedEnd)}>
                {endWords(linkedEnd)}
              </span>
            ))}
          </span>
        </button>
      }
    />
  );
  const choices = linkedEnds.flatMap((linkedEnd) => [
    ...(linkedEnd.jump === undefined
      ? []
      : [
          <RightClickMenuItem key={`${linkedEnd.linkKey}:jump`} onChosen={linkedEnd.jump.onJumped}>
            {linkedEnd.jump.label}
          </RightClickMenuItem>,
        ]),
    ...(linkedEnd.disconnection === undefined
      ? []
      : [
          <RightClickMenuItem key={`${linkedEnd.linkKey}:disconnect`} icon={Unlink} isDestructive onChosen={linkedEnd.disconnection.onDisconnected} data-property-port-linked-end-disconnect>
            {linkedEnd.disconnection.label}
          </RightClickMenuItem>,
        ]),
  ]);
  if (choices.length === 0) return mark;
  return (
    <RightClickMenu label={`Links of ${portName}`} choices={choices}>
      <span className="flex">{mark}</span>
    </RightClickMenu>
  );
}

/** Where the value an unwired input shows comes from: its type's default, the value saved with the project, or a live value Perform holds over it. */
export type PropertyValueComesFrom = "default" | "saved" | "live";

/** How a pill reads its value in each state: quiet at its default, brighter and heavier once saved or held live, with an edge of the warning color while held live. */
const PILL_VALUE_CLASS_NAMES: Record<PropertyValueComesFrom, string> = {
  default: "[--property-value-color:var(--fg-2)] [--property-value-weight:400]",
  saved: "[--property-value-color:var(--fg)] [--property-value-weight:500]",
  live: "[--property-value-color:var(--fg)] [--property-value-weight:500]",
};

/** How far under a port's name its pin's card opens. */
const PROPERTY_PIN_CARD_OFFSET_PX = 4;

/**
 * A port of the node as one row of the panel's columns, as Unreal's Details panel lays a property: its name in the first
 * column, which opens its pin's card, as the graph's, while the pointer rests on it; its value's control in a pill
 * in the second; its reset in the third whenever the input holds a value of its own, saved or live, so it stays while a wheel
 * turn or a pull moves the value; and in the fourth its link mark while it is linked. A control that is one number field
 * fills the whole pill, its ▲ and ▼ at the pill's end. A value made of
 * several parts, a list or lines of text fill the pill's width. As in Unreal or Houdini, a row carries no color of its pin
 * type, which the graph's sockets show; the pointer resting on it lights the row as a node card lights a pin's. A linked port, input or
 * output, reads one way, as TouchDesigner and Houdini show a driven parameter: its pill keeps its place, read-only on a faint
 * stripe, with what its wire carries live in its value's place, and its link mark names each `Node › port` at the wire's
 * other end while the pointer rests on it; an unlinked output's pill steps back to an outline.
 */
export function PropertyPortRow({
  direction,
  portName,
  shownName = portName,
  typeWords,
  pinTypeKey,
  pinCard,
  linkedEnds,
  description,
  valueComesFrom,
  unlinkedValue,
  wireCarries,
  wireReading,
  reset,
  besideTheReset,
  linking,
  refusal = null,
  searchWords = "",
  ...asAMenusTrigger
}: {
  direction: "input" | "output";
  portName: string;
  /** The words its row is labeled with, the pin's label, its author's or else its name in words, as `Ink lift` for `dot_boost`. */
  shownName?: string;
  /** What a search field over the properties holds: the part of the port's name it matches is marked. */
  searchWords?: string;
  /** Its type and flow in words, for a screen reader. */
  typeWords: string;
  /** Its pin type's key, which its pill carries for what reads its type; absent for a port with no exact type. */
  pinTypeKey?: string;
  /**
   * The pin's card, as the graph opens it beside a node card's row, opened under the row's name while the pointer rests on it,
   * since a panel as narrow as Properties has no room beside it; over the name where there is no room under it. Absent where
   * there is none.
   */
  pinCard?: ReactNode;
  linkedEnds: readonly PropertyPortLinkedEnd[];
  /** What its node type says it means, for a screen reader; absent where it says nothing. */
  description?: string;
  /** Where the value an unwired input shows comes from; absent where it reads none. */
  valueComesFrom?: PropertyValueComesFrom;
  /** The field of the value an unjoined input holds; absent where it takes none. */
  unlinkedValue?: ReactNode;
  /** What a linked port's wire carries, read live, in the pill's value place; absent where the row shows only where the wire runs. */
  wireCarries?: ReactNode;
  /** The control that shows what the wire carries into an input holding no value of its own, under its pill, its row hidden while the table has none for it; absent where none may draw it. */
  wireReading?: ReactNode;
  /** Takes the input's own value off, so it reads its default; absent while it holds none or can't be edited. */
  reset?: { label: string; onReset: () => void };
  /** What takes the reset column while the row shows no reset, as the menu of the array element the row stands for. */
  besideTheReset?: ReactNode;
  /** What takes the link mark's column while nothing is linked, as the menu that wires a picture into the row; absent where its links are made on the canvas alone. */
  linking?: ReactNode;
  refusal?: string | null;
} & Omit<ComponentPropsWithRef<"div">, "children" | "className">) {
  const isLinked = linkedEnds.length > 0;
  const nameColumn = (
    <span className="flex h-[26px] min-w-0 items-center self-start pl-(--property-name-indent,0px)" data-property-port-name-column>
      <span className="min-w-0 truncate text-xs text-fg-2 group-hover/property-port:text-fg" data-properties-port-name>
        <MatchedWords words={shownName} searchWords={searchWords} />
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
  );
  const name = pinCard === undefined ? nameColumn : <WithCardTooltip card={pinCard} control={nameColumn} side="bottom" align="start" sideOffset={PROPERTY_PIN_CARD_OFFSET_PX} />;
  return (
    <div {...asAMenusTrigger} className="flex min-w-0 flex-col gap-0.5" data-properties-port={portName} data-properties-port-direction={direction}>
      <div className={cn("group/property-port -mx-1.5 grid min-w-0 items-start rounded-[4px] px-1.5 hover:bg-hover", PROPERTY_COLUMNS_CLASS_NAMES)} data-properties-port-row>
        {name}
        <div
          className={cn(
            "relative flex min-h-[26px] min-w-0 flex-wrap items-center rounded-[3px] px-2 [--property-pill-name-room:8px] has-[[data-stacks-under-its-name]]:py-1",
            isLinked
              ? "bg-[repeating-linear-gradient(135deg,var(--studio-control)_0_6px,color-mix(in_oklab,var(--studio-control)_78%,var(--well))_6px_12px)]"
              : unlinkedValue === undefined
                ? "shadow-[inset_0_0_0_1px_var(--line-strong)]"
                : "bg-well shadow-[inset_0_0_0_1px_var(--property-pill-border)] [--property-pill-border:var(--studio-graph-card-line)] hover:[--property-pill-border:var(--fg-4)] focus-within:[--property-pill-border:var(--ring)]",
            !isLinked && valueComesFrom !== undefined && PILL_VALUE_CLASS_NAMES[valueComesFrom],
          )}
          data-pin-type={pinTypeKey}
          data-property-value-comes-from={isLinked ? undefined : valueComesFrom}
          data-property-pill-wired={isLinked ? "" : undefined}
          data-property-pill
        >
          <div
            className={cn(
              "flex min-w-0 flex-1 items-center",
              isLinked || unlinkedValue === undefined ? "justify-start" : "justify-end",
              "has-[[data-fills-the-pill]]:absolute has-[[data-fills-the-pill]]:inset-0",
              "has-[[data-stacks-under-its-name]]:basis-full has-[[data-stacks-under-its-name]]:justify-stretch",
            )}
            data-property-pill-value
          >
            {isLinked ? wireCarries : (unlinkedValue ?? <span className="text-xs text-fg-3">Not connected</span>)}
          </div>
        </div>
        <span className="flex h-[26px] items-center justify-center" data-property-reset-column>
          {reset !== undefined ? <IconButton icon={RotateCcw} label={reset.label} size="compact" onPressed={reset.onReset} data-properties-input-reset /> : besideTheReset}
        </span>
        <span className="flex h-[26px] items-center justify-center" data-property-link-column>
          {isLinked ? <PropertyPortLinkMark portName={portName} linkedEnds={linkedEnds} /> : linking}
        </span>
      </div>
      {/* The row hides while its control's slot shows `no_control`, matched by its start since an underscore in a class names a space. */}
      {wireReading !== undefined && (
        <div className={cn("grid min-w-0 has-[[data-input-control-shows^=no]]:hidden", PROPERTY_COLUMNS_CLASS_NAMES)} data-properties-input-wire-reading>
          <div className="col-start-2 min-w-0">{wireReading}</div>
        </div>
      )}
      {refusal !== null && (
        <div className={cn("grid min-w-0", PROPERTY_COLUMNS_CLASS_NAMES)} data-property-refusal>
          <div className="col-span-3 col-start-2 min-w-0">
            <RefusalLine words={refusal} layout="under_field" />
          </div>
        </div>
      )}
    </div>
  );
}
