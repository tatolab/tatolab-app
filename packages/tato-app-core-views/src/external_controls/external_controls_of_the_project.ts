// The keys, MIDI and OSC controls and events of the open project as a view shows and changes them: listed by the
// runtime, listed again as a binding is saved, undone or removed, and the one learn under way.

import type { TatoAppViewConnection, ViewAskDone } from "@tatolab/tato-app-view-sdk";
import { watchARuntimeListing, watchTransactionsHolding } from "@tatolab/tato-app-view-sdk/pin_services/runtime_listing_watched";
import type { ExternalControlBehavior, ExternalControlsChange, ExternalControlsReading, ExternalControlTarget, RemoteEventsAsked } from "@tatolab/tato-app-view-sdk/studio_readings";
import { createContext, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRefusalOfTheLatestAsk, type RefusalOfTheLatestAsk } from "../shared/refusal_of_the_latest_ask";
import { bindingAskedAsItIs, bindingOf } from "./learnable_inputs";

/** What waits for a person to move a control: an input, one number of it, or an action. */
export interface TargetLearning {
  readonly target: ExternalControlTarget;
  /** The target in words, as its row names it. */
  readonly words: string;
  /** What a control newly learned does to it. */
  readonly behaviorOf: (actedAsAButton: boolean) => ExternalControlBehavior;
}

/** The project's controls, and what a person does with them. */
export interface ExternalControlsOfTheProject {
  /** `null` until the runtime first answers. */
  readonly reading: ExternalControlsReading | null;
  readonly learning: TargetLearning | null;
  /** Why the latest learn or change did nothing. */
  readonly refusal: RefusalOfTheLatestAsk | null;
  /** Bind the next control a person moves to `learning`'s target. */
  readonly learn: (learning: TargetLearning) => void;
  readonly stopLearning: () => void;
  /** Ask for `change`, its refusal said after `lead`. */
  readonly change: (lead: string, change: ExternalControlsChange) => void;
  /** Take or refuse the events other programs send the project as `asked`, answering the token they send with each; `null` once they are refused, or where nothing was changed. */
  readonly setRemoteEvents: (asked: RemoteEventsAsked) => Promise<string | null>;
  /** List the controls again, as for a controller plugged in since, which no change of the project tells of. */
  readonly listAgain: () => void;
}

/** The controls of the frame's project, which each input's right-click menu reads; `null` while no project is open. */
export const ExternalControlsContext = createContext<ExternalControlsOfTheProject | null>(null);

const DID_NOT_LEARN = "Didn't learn a control:";
const NOTHING_REFUSED: Promise<ViewAskDone> = Promise.resolve({ kind: "done" });

/** The controls of the project at `projectFolder`, kept for the frame; `null` for none open. */
export function useExternalControlsOfTheProject(connection: TatoAppViewConnection, projectFolder: string | null): ExternalControlsOfTheProject | null {
  const [listed, setListed] = useState<{ readonly projectFolder: string; readonly reading: ExternalControlsReading } | null>(null);
  const [learning, setLearning] = useState<TargetLearning | null>(null);
  const [refusal, showTheRefusalOf] = useRefusalOfTheLatestAsk();
  const learnsAsked = useRef(0);
  const isOneUnderWay = useRef(false);
  const listThemNow = useRef<(() => void) | null>(null);
  const listAgain = useCallback(() => listThemNow.current?.(), []);

  const stopLearning = useCallback(() => {
    learnsAsked.current += 1;
    setLearning(null);
    if (isOneUnderWay.current) connection.stopLearningAnExternalControl();
    isOneUnderWay.current = false;
  }, [connection]);

  useEffect(() => {
    if (projectFolder === null) return undefined;
    const stopWatching = watchARuntimeListing(
      connection,
      () => connection.listExternalControlsInTheProject(projectFolder),
      (reading) => setListed({ projectFolder, reading }),
      (listIt) => {
        listThemNow.current = listIt;
        return watchTransactionsHolding(connection, projectFolder, "change_external_control_binding", listIt);
      },
    );
    return () => {
      stopWatching();
      listThemNow.current = null;
      stopLearning();
      showTheRefusalOf("", NOTHING_REFUSED);
    };
  }, [connection, projectFolder, stopLearning, showTheRefusalOf]);

  const change = useCallback(
    (lead: string, asked: ExternalControlsChange) => {
      if (projectFolder === null) return;
      const changed = connection.changeTheExternalControlsOfTheProject(projectFolder, asked);
      showTheRefusalOf(lead, changed);
      void changed.then(listAgain);
    },
    [connection, projectFolder, showTheRefusalOf, listAgain],
  );

  const learn = useCallback(
    (asked: TargetLearning) => {
      if (projectFolder === null) return;
      learnsAsked.current += 1;
      const learnAsked = learnsAsked.current;
      const refuse = (because: string): void => showTheRefusalOf(DID_NOT_LEARN, Promise.resolve({ kind: "refused", because }));
      showTheRefusalOf(DID_NOT_LEARN, NOTHING_REFUSED);
      setLearning(asked);
      isOneUnderWay.current = true;
      void connection.learnAnExternalControl().then(async (answer) => {
        const listedNow = await connection.listExternalControlsInTheProject(projectFolder);
        if (learnAsked !== learnsAsked.current) return;
        setLearning(null);
        isOneUnderWay.current = false;
        if (answer.kind === "left") return;
        if (answer.kind === "not_learned") return refuse(answer.because);
        const { control, acted_as_a_button: actedAsAButton } = answer.learned;
        if (control === undefined || control === null) return refuse("no key was pressed and no control moved within half a minute.");
        const { target, behaviorOf } = asked;
        const alreadyBound = listedNow.kind === "listed" ? bindingOf(listedNow.listing.bindings, control, target) : null;
        const pressesAsBefore = actedAsAButton && alreadyBound !== null && alreadyBound.behavior !== "follow";
        const behavior = pressesAsBefore ? alreadyBound.behavior : behaviorOf(actedAsAButton);
        change(DID_NOT_LEARN, { kind: "set_binding", binding: alreadyBound === null ? { control, target, behavior } : { ...bindingAskedAsItIs(alreadyBound), behavior } });
      });
    },
    [connection, projectFolder, change, showTheRefusalOf],
  );

  const setRemoteEvents = useCallback(
    async (asked: RemoteEventsAsked): Promise<string | null> => {
      if (projectFolder === null) return null;
      const setting = await connection.setRemoteEventsOfTheProject(projectFolder, asked);
      showTheRefusalOf("Didn't change events from other programs:", Promise.resolve(setting.kind === "set" ? { kind: "done" } : { kind: "refused", because: setting.because }));
      listAgain();
      return setting.kind === "set" ? (setting.set.token ?? null) : null;
    },
    [connection, projectFolder, showTheRefusalOf, listAgain],
  );

  const reading = listed !== null && listed.projectFolder === projectFolder ? listed.reading : null;
  return useMemo(() => (projectFolder === null ? null : { reading, learning, refusal, learn, stopLearning, change, setRemoteEvents, listAgain }), [projectFolder, reading, learning, refusal, learn, stopLearning, change, setRemoteEvents, listAgain]);
}
