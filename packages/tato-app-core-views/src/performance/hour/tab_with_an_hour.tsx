// A tab of live nodes or wires that can show the past hour of those picked in place of its list of the last minute.

import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { EmptyState } from "@tatolab/tato-app-view-sdk/design_system/empty_state";
import { useMemo, type ReactNode } from "react";
import { nodeNamesTheFeedGives } from "../../history/history_rows_of_the_feed";
import type { NodeNamesById } from "../../history/what_an_edit_changed";
import { ShowTheLast } from "./how_long_is_shown";
import type { HourPicks, SubjectOfTheHour } from "./hour_picks";
import { PastHourPage } from "./past_hour_page";
import { usePastHour } from "./past_hour_shown";
import { WhatIsDrawn } from "./what_is_drawn";

/** `subjects`, the same array for as long as nothing of them changes. */
function useTheSameSubjects(subjects: readonly SubjectOfTheHour[]): readonly SubjectOfTheHour[] {
  const written = JSON.stringify(subjects);
  return useMemo(() => {
    const same: readonly SubjectOfTheHour[] = JSON.parse(written);
    return same;
  }, [written]);
}

const NONE: readonly string[] = [];

/** `children` under `controls`, or the hour of what is drawn of the `listed` nodes or wires under their names; the choice between the two stands beside either, whether or not the project plays. */
export function TabWithAnHour<Picks extends { readonly isAnHourShown: boolean; readonly hour: HourPicks }>({
  connection,
  projectFolder,
  isPaused,
  kind,
  listed,
  drawnAtFirst,
  nodeNames,
  picks,
  onPicked,
  controls,
  children,
}: {
  connection: TatoAppViewConnection;
  projectFolder: string;
  isPaused: boolean;
  kind: "node" | "wire";
  /** Those of the project as it plays, `null` while it does not. */
  listed: readonly SubjectOfTheHour[] | null;
  /** What the hour begins with. */
  drawnAtFirst: () => readonly SubjectOfTheHour[];
  /** The names the nodes have now. */
  nodeNames: NodeNamesById;
  picks: Picks;
  onPicked: (picks: Picks) => void;
  controls: ReactNode;
  children: ReactNode;
}) {
  const { isAnHourShown, hour } = picks;
  // A wire's link has another id each time the project loads, so what was drawn is asked for as it is listed now.
  const drawn = useTheSameSubjects(hour.drawn.map((subject) => listed?.find(({ id }) => id === subject.id) ?? subject));
  const asked = isAnHourShown ? drawn.map(({ askedAs }) => askedAs) : NONE;
  const shown = usePastHour(connection, projectFolder, kind === "node" ? asked : NONE, kind === "wire" ? asked : NONE, isPaused);
  const feed = shown?.lastRead?.read.edits;
  const offered = useMemo(() => {
    if (kind === "wire") return listed;
    const asANode = (id: string, name: string, comp: string): SubjectOfTheHour => ({ id, askedAs: id, name, comp });
    const now = listed ?? [...nodeNames].map(([id, name]) => asANode(id, name, ""));
    const isThereNow = new Set([...now.map(({ id }) => id), ...nodeNames.keys()]);
    return [...now, ...[...nodeNamesTheFeedGives(feed ?? [])].filter(([id]) => !isThereNow.has(id)).map(([id, name]) => asANode(id, name, "Removed"))];
  }, [kind, listed, nodeNames, feed]);
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-studio-area-header-line px-2 py-1.5">
        {isAnHourShown ? <WhatIsDrawn kind={kind} offered={offered} drawn={drawn} onDrawn={(nowDrawn) => onPicked({ ...picks, hour: { ...hour, drawn: nowDrawn } })} /> : controls}
        <ShowTheLast lasts={isAnHourShown ? "hour" : "minute"} onChosen={(lasts) => onPicked({ ...picks, isAnHourShown: lasts === "hour", hour: { ...hour, drawn: hour.drawn.length > 0 ? hour.drawn : drawnAtFirst() } })} />
      </div>
      {!isAnHourShown ? (
        children
      ) : drawn.length === 0 ? (
        <EmptyState title={`Add a ${kind} to draw`} explanation="Its past hour shows here." data-performance-state="nothing_drawn" />
      ) : (
        <PastHourPage shown={shown} onlyPictures={false} nodeNames={nodeNames} picks={{ ...hour, drawn }} onPicked={(hourPicked) => onPicked({ ...picks, hour: hourPicked })} />
      )}
    </div>
  );
}
