import { IconButton } from "@tatolab/tato-app-view-sdk/design_system/icon_button";
import { PropertyChoiceField, PropertyTextField } from "@tatolab/tato-app-view-sdk/design_system/property_fields";
import { RefusalLine } from "@tatolab/tato-app-view-sdk/design_system/refusal_line";
import { SettingsRow } from "@tatolab/tato-app-view-sdk/design_system/settings_rows";
import { StatusChip } from "@tatolab/tato-app-view-sdk/design_system/status_chip";
import { ToggleSwitch } from "@tatolab/tato-app-view-sdk/design_system/toggle_switch";
import { jsonTextOf, type CompGraphNode, type ExternalControlBehavior, type ExternalControlBindingAsked, type ExternalControlBindingListed, type JsonValue, type ListExternalControlsToolResult } from "@tatolab/tato-app-view-sdk/studio_readings";
import { Trash2 } from "lucide-react";
import { useEffect } from "react";
import type { ExternalControlsOfTheProject } from "./external_controls_of_the_project";
import { RemoteEventsRows } from "./remote_events_rows";
import { BEHAVIOR_WORDS, bindingAskedAsItIs, controlWords, targetWords } from "./learnable_inputs";

/** How long after each listing the controls are listed again while the panel is shown, so a controller plugged in or out shows by itself. */
const LISTED_AGAIN_AFTER_MILLISECONDS = 2_000;
const BEHAVIORS_OF_A_VALUE: readonly ExternalControlBehavior[] = ["follow", "toggle", "hold"];

/** A low or high value a person typed: a number, `true`, `false` or other JSON as what it is, anything else as the words; absent for none. */
function valueTyped(words: string): { value: JsonValue } | null {
  const typed = words.trim();
  if (typed === "") return null;
  try {
    const value: JsonValue = JSON.parse(typed);
    return { value };
  } catch {
    return { value: typed };
  }
}

function valueWordsOf(value: unknown): string {
  return value === undefined || value === null ? "" : typeof value === "string" ? value : jsonTextOf(value);
}

/** One binding: its control, what it moves, what it does, its low and high, and why it does nothing now, if so. */
function BindingRow({ listed, nodes, change }: { listed: ExternalControlBindingListed; nodes: readonly CompGraphNode[]; change: ExternalControlsOfTheProject["change"] }) {
  const { control, where } = controlWords(listed.control);
  const target = targetWords(listed.target, nodes);
  const saveItWith = (changed: Partial<ExternalControlBindingAsked>, without: "low" | "high" | null = null) => {
    const binding = { ...bindingAskedAsItIs(listed), ...changed };
    if (without !== null) delete binding[without];
    change("Didn't change the control:", { kind: "set_binding", binding });
  };
  const endField = (end: "low" | "high", label: string) => (
    <label className="flex min-w-0 flex-1 items-center gap-1.5 text-2xs text-fg-3">
      {label}
      <PropertyTextField
        fieldId={`${listed.binding}-${end}`}
        label={`${label} value of ${target}`}
        words={valueWordsOf(listed[end])}
        placeholder="Auto"
        onCommitted={(words) => {
          const typed = valueTyped(words);
          if (typed === null) saveItWith({}, end);
          else saveItWith({ [end]: typed.value });
        }}
      />
    </label>
  );
  return (
    <li className="flex flex-col gap-2 rounded-lg border border-line px-3.5 py-3" data-control-binding={listed.binding}>
      <div className="flex min-w-0 items-center gap-2 text-xs">
        <span className="shrink-0 font-mono text-fg">{control}</span>
        <span className="min-w-0 truncate text-2xs text-fg-3">{where}</span>
        {!listed.control_is_heard && (
          <StatusChip tone="caution" data-control-not-heard="">
            {listed.control.kind === "osc" ? "OSC is off" : "Not connected"}
          </StatusChip>
        )}
        <span className="ml-auto shrink-0">
          <IconButton icon={Trash2} label={`Remove ${control} from ${target}`} tooltip="Remove" size="compact" onPressed={() => change("Didn't remove the control:", { kind: "remove_binding", binding: listed.binding })} data-remove-the-control={listed.binding} />
        </span>
      </div>
      <p className="truncate text-xs text-fg-2">{target}</p>
      {listed.behavior === "fire" ? (
        <p className="text-2xs text-fg-3">{BEHAVIOR_WORDS.fire.meaning}</p>
      ) : (
        <div className="flex min-w-0 items-center gap-2">
          <div className="w-24 shrink-0">
            <PropertyChoiceField
              fieldId={`${listed.binding}-behavior`}
              label={`What ${control} does to ${target}`}
              words={BEHAVIOR_WORDS[listed.behavior].words}
              choices={BEHAVIORS_OF_A_VALUE.map((behavior) => ({ words: BEHAVIOR_WORDS[behavior].words, tooltip: BEHAVIOR_WORDS[behavior].meaning, onChosen: () => saveItWith({ behavior }) }))}
            />
          </div>
          {endField("low", "Low")}
          {endField("high", "High")}
        </div>
      )}
      {(listed.input_does_not_follow_because ?? null) !== null && <RefusalLine lead="The input doesn't follow:" layout="under_field" words={listed.input_does_not_follow_because ?? ""} data-input-does-not-follow="" />}
    </li>
  );
}

/** Whether the runtime listens for OSC messages, on which port, and from where. */
function OscRows({ osc, change }: { osc: ListExternalControlsToolResult["osc"]; change: ExternalControlsOfTheProject["change"] }) {
  const listenWith = (changed: Partial<Pick<typeof osc, "listening" | "port" | "from_other_machines">>) => {
    const { listening, port, from_other_machines: fromOtherMachines } = { ...osc, ...changed };
    change("Didn't change OSC:", { kind: "set_osc_listening", listening, port, from_other_machines: fromOtherMachines });
  };
  const notListeningBecause = osc.not_listening_because ?? null;
  return (
    <div className="divide-y divide-line rounded-lg border border-line text-xs">
      <SettingsRow
        label="Listen for OSC"
        description={`Messages on UDP port ${osc.port} move the inputs bound to them`}
        control={({ labelId, descriptionId }) => <ToggleSwitch isOn={osc.listening} onSwitched={(listening) => listenWith({ listening })} labeledBy={labelId} describedBy={descriptionId} data-osc-listening="" />}
        refusal={notListeningBecause === null ? null : { lead: "OSC isn't heard:", words: notListeningBecause }}
      />
      <SettingsRow
        label="Port"
        control={() => (
          <div className="w-20">
            <PropertyTextField
              fieldId="osc-port"
              label="OSC port"
              words={String(osc.port)}
              onCommitted={(words) => {
                const port = Number(words);
                if (Number.isInteger(port)) listenWith({ port });
              }}
            />
          </div>
        )}
      />
      {osc.listening && (
        <SettingsRow
          label="From other computers"
          description="Anyone on your network can then move these inputs"
          control={({ labelId, descriptionId }) => <ToggleSwitch isOn={osc.from_other_machines} onSwitched={(fromOtherMachines) => listenWith({ from_other_machines: fromOtherMachines })} labeledBy={labelId} describedBy={descriptionId} data-osc-from-other-computers="" />}
        />
      )}
    </div>
  );
}

/** The project's controls in one place: the MIDI devices connected, whether OSC is listened for, whether other programs' events are taken, and each control with what it moves, changed or removed here. */
export function ControlsPanel({ controls, nodes }: { controls: ExternalControlsOfTheProject; nodes: readonly CompGraphNode[] }) {
  const { reading, change, listAgain } = controls;
  useEffect(listAgain, [listAgain]);
  useEffect(() => {
    const next = setTimeout(listAgain, LISTED_AGAIN_AFTER_MILLISECONDS);
    return () => clearTimeout(next);
  }, [listAgain, reading]);
  if (reading === null) return null;
  if (reading.kind === "not_listed") return <RefusalLine lead="The controls can't be listed:" layout="bar" words={reading.because} />;
  const { midi_devices: midiDevices, midi_unavailable_because: midiUnavailableBecause, osc, remote_events: remoteEvents, bindings } = reading.listing;
  const devicesHeard = midiDevices.filter((device) => device.sends);
  return (
    <section className="scrollbar-thin flex max-h-[70%] shrink-0 flex-col gap-2 overflow-auto border-b border-line p-2.5" aria-label="Controls" data-controls-panel="">
      <p className="text-2xs text-fg-3" data-midi-devices="">
        {devicesHeard.length > 0 ? `MIDI: ${devicesHeard.map((device) => device.name).join(", ")}` : (midiUnavailableBecause ?? "No MIDI controller is connected.")}
      </p>
      <OscRows osc={osc} change={change} />
      {remoteEvents !== undefined && remoteEvents !== null && <RemoteEventsRows remoteEvents={remoteEvents} setRemoteEvents={controls.setRemoteEvents} />}
      {bindings.length === 0 ? (
        <p className="text-2xs text-fg-3">Right-click an input and choose Learn a control, then press a key or move a control.</p>
      ) : (
        <ul className="flex flex-col gap-2" aria-label="Controls and what they move">
          {bindings.map((listed) => (
            <BindingRow key={listed.binding} listed={listed} nodes={nodes} change={change} />
          ))}
        </ul>
      )}
    </section>
  );
}
