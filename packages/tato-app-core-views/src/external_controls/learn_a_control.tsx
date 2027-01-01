import { ActionButton } from "@tatolab/tato-app-view-sdk/design_system/action_button";
import { RightClickMenu, RightClickMenuItem, RightClickMenuItemThatCannotBeChosen, RightClickMenuSeparator } from "@tatolab/tato-app-view-sdk/design_system/menus";
import type { InputAddress } from "@tatolab/tato-app-view-sdk/pin_model/node_inputs";
import type { PinType } from "@tatolab/tato-app-view-sdk/pin_type_readings";
import type { ExternalControlTarget } from "@tatolab/tato-app-view-sdk/studio_readings";
import { SlidersVertical, Unlink } from "lucide-react";
import { Fragment, useContext, useEffect, useRef, type ReactElement, type RefObject } from "react";
import { RefusalOfTheLatestAskBar } from "../shared/refusal_of_the_latest_ask";
import { ExternalControlsContext, type ExternalControlsOfTheProject, type TargetLearning } from "./external_controls_of_the_project";
import { behaviorOfAControlLearnedForAnAction, behaviorOfALearnedControl, controlWords, isATargetOnTheInput, learnablePartsOf, targetOfTheInput } from "./learnable_inputs";

/** Why no control can be learned now, in words that say what to do; `null` where one can. */
function whyNoControlIsLearned({ reading }: ExternalControlsOfTheProject): string | null {
  if (reading === null) return "The runtime has not listed this computer's controls yet.";
  return reading.kind === "not_listed" ? reading.because : null;
}

/** One thing a row's menu learns a control for. */
interface LearnableTarget {
  readonly key: string;
  readonly choiceWords: string;
  readonly learning: TargetLearning;
}

/** Each part of the input at `address` a control moves by itself. */
function learnablePartsOfTheInput(address: InputAddress, pinType: PinType, inputWords: string): readonly LearnableTarget[] {
  return learnablePartsOf(pinType).map(({ component, words }) => ({
    key: component ?? "",
    choiceWords: words === null ? "Learn a control" : `Learn a control for ${words}`,
    learning: {
      target: targetOfTheInput(address, component),
      words: words === null ? inputWords : `${inputWords} › ${words}`,
      behaviorOf: (actedAsAButton) => behaviorOfALearnedControl(pinType, actedAsAButton),
    },
  }));
}

function learnableAction(action: string): LearnableTarget {
  return { key: action, choiceWords: `Learn a control for ${action}`, learning: { target: { kind: "action", action }, words: action, behaviorOf: behaviorOfAControlLearnedForAnAction } };
}

/** The choices on a row's controls: learn one for each of `learnable`, and remove each control that moves what `isOfTheRow` tells. */
function ControlChoicesOfTheRow({ controls, wasALearnChosen, learnable, isOfTheRow }: { controls: ExternalControlsOfTheProject; wasALearnChosen: RefObject<boolean>; learnable: readonly LearnableTarget[]; isOfTheRow: (target: ExternalControlTarget) => boolean }) {
  const { listAgain } = controls;
  useEffect(listAgain, [listAgain]);
  useEffect(() => {
    wasALearnChosen.current = false;
  }, [wasALearnChosen]);
  const learn = (learning: TargetLearning): void => {
    wasALearnChosen.current = true;
    controls.learn(learning);
  };
  const whyNot = whyNoControlIsLearned(controls);
  const bindings = controls.reading?.kind === "listed" ? controls.reading.listing.bindings.filter(({ target }) => isOfTheRow(target)) : [];
  return (
    <>
      {learnable.map(({ key, choiceWords, learning }) =>
        whyNot === null ? (
          <RightClickMenuItem key={key} icon={SlidersVertical} onChosen={() => learn(learning)} data-learn-a-control={key}>
            {choiceWords}
          </RightClickMenuItem>
        ) : (
          <RightClickMenuItemThatCannotBeChosen key={key} icon={SlidersVertical} whyItCannotBeChosen={whyNot} data-learn-a-control={key}>
            {choiceWords}
          </RightClickMenuItemThatCannotBeChosen>
        ),
      )}
      {bindings.map(({ binding, control }, index) => (
        <Fragment key={binding}>
          {index === 0 && <RightClickMenuSeparator />}
          <RightClickMenuItem icon={Unlink} onChosen={() => controls.change("Didn't remove the control:", { kind: "remove_binding", binding })} data-remove-the-control={binding}>
            Stop following {controlWords(control).control}
          </RightClickMenuItem>
        </Fragment>
      ))}
    </>
  );
}

/**
 * `children`, the row of the input at `address`, with a right-click menu that learns a control for it, or for `action` where the
 * input names one; the row alone for an input no control moves.
 */
export function InputThatLearnsAControl({ address, pinType, inputWords, action = null, children }: { address: InputAddress | null; pinType: PinType | null; inputWords: string; action?: string | null; children: ReactElement }) {
  const controls = useContext(ExternalControlsContext);
  const wasALearnChosen = useRef(false);
  if (controls === null || address === null || pinType === null) return children;
  const learnable = action === null ? learnablePartsOfTheInput(address, pinType, inputWords) : [learnableAction(action)];
  if (learnable.length === 0) return children;
  const isOfTheRow = (target: ExternalControlTarget): boolean => (action === null ? isATargetOnTheInput(target, address) : target.kind === "action" && target.action === action);
  return (
    // Once a learn is chosen the row takes no focus back, so the key pressed next is learned rather than typed into its field.
    <RightClickMenu label={`${inputWords} controls`} returnsFocusToTheRowOnClosing={() => !wasALearnChosen.current} choices={<ControlChoicesOfTheRow controls={controls} wasALearnChosen={wasALearnChosen} learnable={learnable} isOfTheRow={isOfTheRow} />}>
      {children}
    </RightClickMenu>
  );
}

/** The bar across the top of a view while it waits for a person to move a control, with a way out, and why the latest learn or change did nothing. */
export function LearningBar({ controls }: { controls: ExternalControlsOfTheProject | null }) {
  const isLearning = controls !== null && controls.learning !== null;
  const stopLearning = controls?.stopLearning;
  useEffect(() => {
    if (!isLearning || stopLearning === undefined) return undefined;
    const stopOnEscape = (event: KeyboardEvent): void => {
      if (event.key === "Escape") stopLearning();
    };
    document.addEventListener("keydown", stopOnEscape);
    return () => document.removeEventListener("keydown", stopOnEscape);
  }, [isLearning, stopLearning]);
  if (controls === null) return null;
  const { learning, refusal } = controls;
  return (
    <>
      <div role="status">
        {learning !== null && (
          <div className="flex items-center gap-3 border-b border-line bg-well px-3.5 py-2 text-xs text-fg" data-learning-a-control={learning.words}>
            <span className="min-w-0 flex-1">
              Press a key, turn a knob, press a pad, or send an OSC message or an event for {learning.words}.
            </span>
            <ActionButton appearance="quiet" size="small" onPressed={controls.stopLearning} data-stop-learning="">
              Cancel
            </ActionButton>
          </div>
        )}
      </div>
      <RefusalOfTheLatestAskBar refusal={refusal} />
    </>
  );
}
