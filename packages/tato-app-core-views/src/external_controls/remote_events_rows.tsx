import { ActionButton } from "@tatolab/tato-app-view-sdk/design_system/action_button";
import { PropertyTextField } from "@tatolab/tato-app-view-sdk/design_system/property_fields";
import { SettingsRow } from "@tatolab/tato-app-view-sdk/design_system/settings_rows";
import { writeTextToClipboard } from "@tatolab/tato-app-view-sdk/design_system/support/clipboard";
import { ToggleSwitch } from "@tatolab/tato-app-view-sdk/design_system/toggle_switch";
import type { RemoteEventsOnTheWire } from "@tatolab/tato-app-view-sdk/studio_readings";
import { useState } from "react";
import type { ExternalControlsOfTheProject } from "./external_controls_of_the_project";

/** Whether the project takes events other programs send over HTTP, on which port and from where, and the token each is sent with, copied and never shown. */
export function RemoteEventsRows({ remoteEvents, setRemoteEvents }: { remoteEvents: RemoteEventsOnTheWire; setRemoteEvents: ExternalControlsOfTheProject["setRemoteEvents"] }) {
  const { taking, port, from_other_machines: fromOtherMachines } = remoteEvents;
  const [copied, setCopied] = useState<"the_token" | "a_new_token" | null>(null);
  /** The port typed while no event is taken, asked for as they are turned on. */
  const [portAsked, setPortAsked] = useState<number | null>(null);
  const copyTheToken = async (replaced: boolean): Promise<void> => {
    const token = await setRemoteEvents({ taking: true, ...(replaced && { replace_token: true }) });
    if (token === null) return;
    await writeTextToClipboard(token);
    setCopied(replaced ? "a_new_token" : "the_token");
  };
  const notTakingBecause = remoteEvents.not_taking_because ?? null;
  return (
    <div className="divide-y divide-line rounded-lg border border-line text-xs">
      <SettingsRow
        label="Events from other programs"
        description={`A program sends one with POST http://localhost:${portAsked ?? port}/events/its-name and this project's token`}
        control={({ labelId, descriptionId }) => (
          <ToggleSwitch
            isOn={taking}
            onSwitched={(isOn) => {
              setCopied(null);
              void setRemoteEvents({ taking: isOn, ...(portAsked !== null && { port: portAsked }) }).finally(() => setPortAsked(null));
            }}
            labeledBy={labelId}
            describedBy={descriptionId}
            data-remote-events=""
          />
        )}
        refusal={notTakingBecause === null ? null : { lead: "No event is taken:", words: notTakingBecause }}
      />
      <SettingsRow
        label="Port"
        control={() => (
          <div className="w-20">
            <PropertyTextField
              fieldId="remote-events-port"
              label="Port for events from other programs"
              words={String(portAsked ?? port)}
              onCommitted={(words) => {
                const asked = Number(words);
                if (!Number.isInteger(asked)) return;
                if (taking) void setRemoteEvents({ taking, port: asked });
                else setPortAsked(asked);
              }}
            />
          </div>
        )}
      />
      {taking && (
        <>
          <SettingsRow
            label="Token"
            description={copied === null ? "Sent as Authorization: Bearer, like a password" : copied === "the_token" ? "Copied" : "Replaced and copied. Programs with the old one are refused"}
            control={() => (
              <div className="flex gap-1.5">
                <ActionButton size="small" onPressed={() => void copyTheToken(false)} data-copy-the-token="">
                  Copy
                </ActionButton>
                <ActionButton size="small" appearance="quiet" onPressed={() => void copyTheToken(true)} data-replace-the-token="">
                  Replace
                </ActionButton>
              </div>
            )}
          />
          <SettingsRow
            label="From other computers"
            description="The token crosses the network unencrypted, so use this only on a network you trust"
            control={({ labelId, descriptionId }) => (
              <ToggleSwitch isOn={fromOtherMachines} onSwitched={(isOn) => void setRemoteEvents({ taking: true, from_other_machines: isOn })} labeledBy={labelId} describedBy={descriptionId} data-remote-events-from-other-computers="" />
            )}
          />
        </>
      )}
    </div>
  );
}
