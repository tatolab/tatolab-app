import { ToggleIconButton } from "@tatolab/tato-app-view-sdk/design_system/toggle_icon_button";
import type { InputValues } from "@tatolab/tato-app-view-sdk/pin_services/input_values";
import { WandSparkles } from "lucide-react";
import { useCallback, useSyncExternalStore } from "react";
import { isTheFinishOff, watchTheFinishInputs, type FinishInput } from "./picture_finish";

/** The toolbar's switch of the project's picture finish: pressed, every finish input reads the value that turns its part off, live; let go, each reads its saved value again. */
export function PictureFinishToggle({ inputValues, finishInputs, onSwitched }: { inputValues: InputValues; finishInputs: readonly FinishInput[]; onSwitched: (isOff: boolean) => void }) {
  const isOff = useSyncExternalStore(
    useCallback((listener: () => void) => watchTheFinishInputs(inputValues, finishInputs, listener), [inputValues, finishInputs]),
    () => isTheFinishOff(inputValues, finishInputs),
  );
  return (
    <ToggleIconButton
      icon={WandSparkles}
      label="Without the finish"
      tooltipWhileOff="Show the picture without its finish"
      tooltipWhileOn="Put the finish back"
      isOn={isOff}
      onToggled={onSwitched}
      data-perform-finish-toggle=""
    />
  );
}
