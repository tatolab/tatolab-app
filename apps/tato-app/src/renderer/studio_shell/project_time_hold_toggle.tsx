import { ToggleChip } from "@tatolab/tato-app-view-sdk/design_system/toggle_chip";
import { WithControlTooltip } from "@tatolab/tato-app-view-sdk/design_system/control_tooltip";
import { Clock } from "lucide-react";
import type { TatolabPlatform } from "../../shared/tatolab_backend_contract";
import { presentProjectTimeHold, type ProjectTimeHold } from "../presentation/project_time_hold_presentation";

/**
 * The open project's one control for its time, in the title row before the layout buttons: "Freeze time" while it carries on, pressed and reading "Time frozen" while it is held,
 * "Time frozen on some streams" while only some are, its tooltip naming what pressing it does and the shortcut; absent while no stream of the project is loaded. Every node keeps
 * running either way.
 */
export function ProjectTimeHoldToggle({ platform, timeHold, onPressed }: { platform: TatolabPlatform; timeHold: ProjectTimeHold; onPressed: () => void }) {
  if (timeHold.kind !== "can_hold") return null;
  const words = presentProjectTimeHold(timeHold.held, platform);
  return (
    <WithControlTooltip
      tooltip={words.tooltip}
      control={
        <ToggleChip
          words={words.control}
          mark={<Clock className="size-3" strokeWidth={1.75} aria-hidden />}
          isOn={words.is_pressed}
          onToggled={onPressed}
          data-studio-time-hold={timeHold.held}
        />
      }
    />
  );
}
