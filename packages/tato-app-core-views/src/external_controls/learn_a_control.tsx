import { ActionButton } from "@tatolab/tato-app-view-sdk/design_system/action_button";
import { RightClickMenu, RightClickMenuItem, RightClickMenuItemThatCannotBeChosen, RightClickMenuSeparator } from "@tatolab/tato-app-view-sdk/design_system/menus";
import type { InputAddress } from "@tatolab/tato-app-view-sdk/pin_model/node_inputs";
import type { PinType } from "@tatolab/tato-app-view-sdk/pin_type_readings";
import { SlidersVertical, Unlink } from "lucide-react";
import { Fragment, useContext, useEffect, type ReactElement } from "react";
import { RefusalOfTheLatestAskBar } from "../shared/refusal_of_the_latest_ask";
import { ExternalControlsContext, type ExternalControlsOfTheProject } from "./external_controls_of_the_project";
import { controlWords, isATargetOnTheInput, learnablePartsOf } from "./learnable_inputs";

/** Why no control could be heard now, in words that say what to do; `null` where one can. */
function whyNoControlIsHeard({ reading }: ExternalControlsOfTheProject): string | null {
  if (reading === null) return "The runtime has not listed this computer's controls yet.";
  if (reading.kind === "not_listed") return reading.because;
  const { midi_devices: midiDevices, osc } = reading.listing;
  const isOscHeard = osc.listening && (osc.not_listening_because ?? null) === null;
  return isOscHeard || midiDevices.some((device) => device.sends) ? null : "Connect a MIDI controller, or turn on OSC in Perform's Controls.";
}

/** The choices on an input's controls: learn one for each part of its value, and remove each it follows. */
function ControlChoicesOfTheInput({ controls, address, pinType, inputWords }: { controls: ExternalControlsOfTheProject; address: InputAddress; pinType: PinType; inputWords: string }) {
  const { listAgain } = controls;
  useEffect(listAgain, [listAgain]);
  const whyNot = whyNoControlIsHeard(controls);
  const bindings = controls.reading?.kind === "listed" ? controls.reading.listing.bindings.filter(({ target }) => isATargetOnTheInput(target, address)) : [];
  return (
    <>
      {learnablePartsOf(pinType).map((part) => {
        const words = part.words === null ? "Learn a control" : `Learn a control for ${part.words}`;
        const component = part.component ?? "";
        return whyNot === null ? (
          <RightClickMenuItem key={component} icon={SlidersVertical} onChosen={() => controls.learn({ address, part, input_words: inputWords }, pinType)} data-learn-a-control={component}>
            {words}
          </RightClickMenuItem>
        ) : (
          <RightClickMenuItemThatCannotBeChosen key={component} icon={SlidersVertical} whyItCannotBeChosen={whyNot} data-learn-a-control={component}>
            {words}
          </RightClickMenuItemThatCannotBeChosen>
        );
      })}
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

/** `children`, the row of the input at `address`, with a right-click menu that learns a control for it; the row alone for an input no control moves. */
export function InputThatLearnsAControl({ address, pinType, inputWords, children }: { address: InputAddress | null; pinType: PinType | null; inputWords: string; children: ReactElement }) {
  const controls = useContext(ExternalControlsContext);
  if (controls === null || address === null || pinType === null || learnablePartsOf(pinType).length === 0) return children;
  return (
    <RightClickMenu label={`${inputWords} controls`} choices={<ControlChoicesOfTheInput controls={controls} address={address} pinType={pinType} inputWords={inputWords} />}>
      {children}
    </RightClickMenu>
  );
}

/** The bar across the top of a view while it waits for a person to move a control, with a way out, and why the latest learn or change did nothing. */
export function LearningBar({ controls }: { controls: ExternalControlsOfTheProject | null }) {
  if (controls === null) return null;
  const { learning, refusal, stopLearning } = controls;
  return (
    <>
      <div role="status">
        {learning !== null && (
          <div className="flex items-center gap-3 border-b border-line bg-well px-3.5 py-2 text-xs text-fg" data-learning-a-control={learning.address.input}>
            <span className="min-w-0 flex-1">
              Turn a knob, press a pad or send an OSC message for {learning.part.words === null ? learning.input_words : `${learning.input_words} › ${learning.part.words}`}.
            </span>
            <ActionButton appearance="quiet" size="small" onPressed={stopLearning} data-stop-learning="">
              Cancel
            </ActionButton>
          </div>
        )}
      </div>
      <RefusalOfTheLatestAskBar refusal={refusal} />
    </>
  );
}
