// The nodes or wires whose past hour is drawn, and the search that adds one.

import { ActionButton } from "@tatolab/tato-app-view-sdk/design_system/action_button";
import { SearchPopover } from "@tatolab/tato-app-view-sdk/design_system/search_popover";
import { Plus, X } from "lucide-react";
import { useRef, useState } from "react";
import type { SubjectOfTheHour } from "./hour_picks";

/** How many nodes or wires show at once, each with some ten figures every ten seconds. */
const MOST_DRAWN = 12;

/** The nodes or wires drawn, each with a way to take it off, and a search that adds another of `offered`. */
export function WhatIsDrawn({ kind, offered, drawn, onDrawn }: { kind: "node" | "wire"; offered: readonly SubjectOfTheHour[] | null; drawn: readonly SubjectOfTheHour[]; onDrawn: (drawn: readonly SubjectOfTheHour[]) => void }) {
  const groupRef = useRef<HTMLDivElement>(null);
  const [isAdding, setIsAdding] = useState(false);
  const isDrawn = new Set(drawn.map(({ id }) => id));
  const items = (offered ?? []).filter(({ id }) => !isDrawn.has(id)).map(({ id, name, comp }) => ({ item_id: id, title: name, summary: comp, origin_words: comp === "" ? null : comp, category_path: null, listed_above_the_categories: null }));
  const takeOff = (place: number) => {
    // The keyboard goes on to what stands next: another of them, or the button that adds one.
    groupRef.current?.querySelectorAll("button")[place + 1]?.focus();
    onDrawn(drawn.filter((_, at) => at !== place));
  };
  return (
    <>
      <div ref={groupRef} role="group" aria-label={`The ${kind}s drawn`} className="flex min-w-0 flex-wrap items-center gap-1.5">
        {drawn.map((subject, place) => (
          <ActionButton key={subject.id} size="small" label={`Stop drawing ${subject.name}`} onPressed={() => takeOff(place)} data-hour-drawn={subject.id}>
            <span className="max-w-56 truncate">{subject.name}</span>
            <X strokeWidth={1.75} aria-hidden />
          </ActionButton>
        ))}
        <ActionButton
          appearance="quiet"
          size="small"
          icon={Plus}
          disabledReason={offered === null ? `A ${kind} can be added while the project plays` : drawn.length >= MOST_DRAWN ? `${MOST_DRAWN} ${kind}s show at once. Take one off to add another.` : items.length === 0 ? `There is no other ${kind} to add.` : null}
          onPressed={() => setIsAdding(true)}
          data-hour-add=""
        >
          Add a {kind}
        </ActionButton>
      </div>
      {isAdding && (
        <SearchPopover
          label={`Add a ${kind}`}
          placeholder={`Find a ${kind}`}
          items={items}
          narrowedTo={{ heading: kind === "node" ? "Nodes" : "Wires", footnote: "Shift and Enter adds one and keeps this open." }}
          emptyWords={`No ${kind} matches.`}
          uncategorizedWords=""
          at={{ x: 8, y: 44 }}
          onItemChosen={(id, staysOpen) => {
            const added = offered?.find((subject) => subject.id === id);
            if (added !== undefined && drawn.length < MOST_DRAWN) onDrawn([...drawn, added]);
            if (!staysOpen) setIsAdding(false);
          }}
          onClosed={() => setIsAdding(false)}
          data-hour-adding=""
        />
      )}
    </>
  );
}
