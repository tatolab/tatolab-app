// The MIDI and OSC controls of the open project as a view shows and changes them: listed by the
// runtime, listed again as a binding is saved, undone or removed, and the one learn under way.

import type { TatoAppViewConnection, ViewAskDone } from "@tatolab/tato-app-view-sdk";
import type { InputAddress } from "@tatolab/tato-app-view-sdk/pin_model/node_inputs";
import { watchARuntimeListing, watchTransactionsHolding } from "@tatolab/tato-app-view-sdk/pin_services/runtime_listing_watched";
import type { PinType } from "@tatolab/tato-app-view-sdk/pin_type_readings";
import type { ExternalControlsChange, ExternalControlsReading } from "@tatolab/tato-app-view-sdk/studio_readings";
import { createContext, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRefusalOfTheLatestAsk, type RefusalOfTheLatestAsk } from "../shared/refusal_of_the_latest_ask";
import { behaviorOfALearnedControl, bindingAskedAsItIs, bindingOf, targetOfTheInput, type LearnablePart } from "./learnable_inputs";

/** The input that waits for a person to move a control. */
export interface InputLearning {
  readonly address: InputAddress;
  readonly part: LearnablePart;
  /** The input in words, as its row names it. */
  readonly input_words: string;
}

/** The project's controls, and what a person does with them. */
export interface ExternalControlsOfTheProject {
  /** `null` until the runtime first answers. */
  readonly reading: ExternalControlsReading | null;
  readonly learning: InputLearning | null;
  /** Why the latest learn or change did nothing. */
  readonly refusal: RefusalOfTheLatestAsk | null;
  /** Bind the next control a person moves to `input`, of `pinType`. */
  readonly learn: (input: InputLearning, pinType: PinType) => void;
  readonly stopLearning: () => void;
  /** Ask for `change`, its refusal said after `lead`. */
  readonly change: (lead: string, change: ExternalControlsChange) => void;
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
  const [learning, setLearning] = useState<InputLearning | null>(null);
  const [refusal, showTheRefusalOf] = useRefusalOfTheLatestAsk();
  const learnsAsked = useRef(0);
  const listThemNow = useRef<(() => void) | null>(null);
  const listAgain = useCallback(() => listThemNow.current?.(), []);

  const stopLearning = useCallback(() => {
    learnsAsked.current += 1;
    setLearning(null);
  }, []);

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
    (input: InputLearning, pinType: PinType) => {
      if (projectFolder === null) return;
      learnsAsked.current += 1;
      const learnAsked = learnsAsked.current;
      const refuse = (because: string): void => showTheRefusalOf(DID_NOT_LEARN, Promise.resolve({ kind: "refused", because }));
      showTheRefusalOf(DID_NOT_LEARN, NOTHING_REFUSED);
      setLearning(input);
      void connection.learnAnExternalControl().then(async (answer) => {
        const listedNow = await connection.listExternalControlsInTheProject(projectFolder);
        if (learnAsked !== learnsAsked.current) return;
        setLearning(null);
        if (answer.kind === "not_learned") return refuse(answer.because);
        const { control, acted_as_a_button: actedAsAButton } = answer.learned;
        if (control === undefined || control === null) return refuse("no control was moved within half a minute.");
        const target = targetOfTheInput(input.address, input.part.component);
        const alreadyBound = listedNow.kind === "listed" ? bindingOf(listedNow.listing.bindings, control, target) : null;
        const isHeldAsBefore = actedAsAButton && alreadyBound?.behavior === "hold";
        const behavior = isHeldAsBefore ? alreadyBound.behavior : behaviorOfALearnedControl(pinType, actedAsAButton);
        change(DID_NOT_LEARN, { kind: "set_binding", binding: alreadyBound === null ? { control, target, behavior } : { ...bindingAskedAsItIs(alreadyBound), behavior } });
      });
    },
    [connection, projectFolder, change, showTheRefusalOf],
  );

  const reading = listed !== null && listed.projectFolder === projectFolder ? listed.reading : null;
  return useMemo(() => (projectFolder === null ? null : { reading, learning, refusal, learn, stopLearning, change, listAgain }), [projectFolder, reading, learning, refusal, learn, stopLearning, change, listAgain]);
}
