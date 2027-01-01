// The MIDI and OSC controls of the open project as a view shows and changes them: listed by the
// runtime, listed again as a binding is saved, undone or removed, and the one learn under way.

import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import type { InputAddress } from "@tatolab/tato-app-view-sdk/pin_model/node_inputs";
import { watchARuntimeListing } from "@tatolab/tato-app-view-sdk/pin_services/runtime_listing_watched";
import type { PinType } from "@tatolab/tato-app-view-sdk/pin_type_readings";
import { transactionsHolding, type ExternalControlsChange, type ExternalControlsReading } from "@tatolab/tato-app-view-sdk/studio_readings";
import { createContext, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RefusalOfTheLatestAsk } from "../shared/refusal_of_the_latest_ask";
import { behaviorOfALearnedControl, targetOfTheInput, type LearnablePart } from "./learnable_inputs";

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
}

/** The controls of the frame's project, which each input's right-click menu reads; `null` while no project is open. */
export const ExternalControlsContext = createContext<ExternalControlsOfTheProject | null>(null);

const DID_NOT_LEARN = "Didn't learn a control:";

/** The controls of the project at `projectFolder`, kept for the frame; `null` for none open. */
export function useExternalControlsOfTheProject(connection: TatoAppViewConnection, projectFolder: string | null): ExternalControlsOfTheProject | null {
  const [listed, setListed] = useState<{ readonly projectFolder: string; readonly reading: ExternalControlsReading } | null>(null);
  const [learning, setLearning] = useState<InputLearning | null>(null);
  const [refusal, setRefusal] = useState<RefusalOfTheLatestAsk | null>(null);
  const learnsAsked = useRef(0);
  const listAgain = useRef<(() => void) | null>(null);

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
        listAgain.current = listIt;
        let changesSoFar: string | null = null;
        return connection.watchProjectTransactions(projectFolder, (reading) => {
          const changesNow = transactionsHolding(reading, "change_external_control_binding");
          if (changesSoFar !== null && changesNow !== changesSoFar) listIt();
          changesSoFar = changesNow;
        });
      },
    );
    return () => {
      stopWatching();
      listAgain.current = null;
      stopLearning();
      setRefusal(null);
    };
  }, [connection, projectFolder, stopLearning]);

  const change = useCallback(
    (lead: string, asked: ExternalControlsChange) => {
      if (projectFolder === null) return;
      void connection.changeTheExternalControlsOfTheProject(projectFolder, asked).then((answer) => {
        setRefusal(answer.kind === "refused" ? { lead, because: answer.because } : null);
        listAgain.current?.();
      });
    },
    [connection, projectFolder],
  );

  const learn = useCallback(
    (input: InputLearning, pinType: PinType) => {
      learnsAsked.current += 1;
      const learnAsked = learnsAsked.current;
      setRefusal(null);
      setLearning(input);
      void connection.learnAnExternalControl().then((answer) => {
        if (learnAsked !== learnsAsked.current) return;
        setLearning(null);
        if (answer.kind === "not_learned") return setRefusal({ lead: DID_NOT_LEARN, because: answer.because });
        const { control, acted_as_a_button: actedAsAButton } = answer.learned;
        if (control === undefined || control === null) return setRefusal({ lead: DID_NOT_LEARN, because: "no control was moved within half a minute." });
        change(DID_NOT_LEARN, { kind: "set_binding", binding: { control, target: targetOfTheInput(input.address, input.part.component), behavior: behaviorOfALearnedControl(pinType, actedAsAButton) } });
      });
    },
    [connection, change],
  );

  const reading = listed !== null && listed.projectFolder === projectFolder ? listed.reading : null;
  return useMemo(() => (projectFolder === null ? null : { reading, learning, refusal, learn, stopLearning, change }), [projectFolder, reading, learning, refusal, learn, stopLearning, change]);
}
