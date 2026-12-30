import { ChevronDown, ChevronUp, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { cn } from "cn";
import { IconButton } from "./icon_button";
import { SearchField } from "./search_field";
import type { ControlDataAttributes } from "./support/control_data_attributes";
import { GRAPH_SHORTCUT_KEY_CAPS } from "./support/shortcut_key_caps";

const COUNT = new Intl.NumberFormat("en-US");

/** The match a step of `step` moves to from `currentIndex` among `matchCount` matches, wrapping at either end. */
export function findIndexAfterAStep(currentIndex: number, matchCount: number, step: 1 | -1): number {
  if (matchCount === 0) return 0;
  return (currentIndex + step + matchCount) % matchCount;
}

/** How far through the matches the find is, as "1 of 3", or "No results". */
export function findProgressWords(currentIndex: number, matchCount: number): string {
  return matchCount === 0 ? "No results" : `${COUNT.format(currentIndex + 1)} of ${COUNT.format(matchCount)}`;
}

/**
 * A find bar: the words, how far through the matches it is, the previous and next match, and ×. ↵ and ⇧↵ or the arrows
 * in the words move between matches, and Esc closes it.
 */
export function FindBar({
  label,
  findWords,
  onFindWordsChanged,
  progressWords,
  hasMatches,
  onStepped,
  onClosed,
  timesOpened = 1,
  className,
  ...controlDataAttributes
}: {
  /** What is found, as "Find nodes". */
  label: string;
  findWords: string;
  onFindWordsChanged: (findWords: string) => void;
  /** How far through the matches the find is; empty while nothing has been searched for. */
  progressWords: string;
  hasMatches: boolean;
  onStepped: (step: 1 | -1) => void;
  onClosed: () => void;
  /** How many times it was asked for: each takes the keyboard to the words, open or not. */
  timesOpened?: number;
  /** Classes that place it. */
  className?: string;
} & ControlDataAttributes) {
  const findField = useRef<HTMLInputElement>(null);
  useEffect(() => {
    findField.current?.focus();
    findField.current?.select();
  }, [timesOpened]);
  const whyNoStep = hasMatches ? null : "Nothing matches";
  return (
    <div
      role="search"
      aria-label={label}
      className={cn("flex items-center gap-1 rounded-md border border-line bg-studio-graph-tools p-1", className)}
      onKeyDownCapture={(keyboardEvent) => {
        if (keyboardEvent.key === "Escape") {
          keyboardEvent.preventDefault();
          keyboardEvent.stopPropagation();
          onClosed();
        } else if (keyboardEvent.target !== findField.current) return;
        else if (keyboardEvent.key === "Enter" || keyboardEvent.key === "ArrowDown" || keyboardEvent.key === "ArrowUp") {
          keyboardEvent.preventDefault();
          keyboardEvent.stopPropagation();
          onStepped(keyboardEvent.key === "ArrowUp" || (keyboardEvent.key === "Enter" && keyboardEvent.shiftKey) ? -1 : 1);
        }
      }}
      {...controlDataAttributes}
    >
      <SearchField label={label} placeholder={label} text={findWords} onTextChanged={onFindWordsChanged} inputRef={findField} data-find-words="" />
      <span role="status" className="min-w-16 px-1 text-center text-xs whitespace-nowrap text-fg-3" data-find-progress="">
        {progressWords}
      </span>
      <IconButton icon={ChevronUp} label="Previous match" tooltip={`Previous match (${GRAPH_SHORTCUT_KEY_CAPS.previousMatch})`} size="compact" disabledReason={whyNoStep} onPressed={() => onStepped(-1)} data-find-step="previous" />
      <IconButton icon={ChevronDown} label="Next match" tooltip="Next match (↵)" size="compact" disabledReason={whyNoStep} onPressed={() => onStepped(1)} data-find-step="next" />
      <IconButton icon={X} label="Close find" tooltip="Close (Esc)" size="compact" onPressed={onClosed} data-find-close="" />
    </div>
  );
}
