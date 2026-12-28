import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { IconButton } from "@tatolab/tato-app-view-sdk/design_system/icon_button";
import { useRefusalOfTheInput, useShownValueOfTheInput } from "@tatolab/tato-app-view-sdk/design_system/input_control_mount";
import { FieldMenu, MenuItem } from "@tatolab/tato-app-view-sdk/design_system/menus";
import { PropertySection } from "@tatolab/tato-app-view-sdk/design_system/property_fields";
import { RefusalLine } from "@tatolab/tato-app-view-sdk/design_system/refusal_line";
import { ScrubBar } from "@tatolab/tato-app-view-sdk/design_system/scrub_bar";
import { ToggleIconButton } from "@tatolab/tato-app-view-sdk/design_system/toggle_icon_button";
import type { InputValueGesture, InputValues } from "@tatolab/tato-app-view-sdk/pin_services/input_values";
import type { GraphAddress, InputAddress } from "@tatolab/tato-app-view-sdk/pin_model/node_inputs";
import type { CompGraph, CompGraphNode, JsonValue } from "@tatolab/tato-app-view-sdk/studio_readings";
import { Pause, Play, Repeat } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { nodeTitle } from "../shared/node_words";
import { linkedEndsOfThePort } from "./properties_graph_edits";
import { useLatestNumberSentBy } from "./value_the_wire_carries";

/** The inputs of a node that plays its file's animation, and the outputs it says how far along it is and how long it is on. */
const ANIMATION_INPUTS = { play: "play", speed: "speed", loop: "loop", time: "time" } as const;
const ANIMATION_OUTPUTS = { time: "animation_time", length: "animation_length" } as const;
/** The speeds the menu offers; Speed's own row takes any other. */
const SPEEDS_OFFERED: readonly number[] = [-1, 0.25, 0.5, 1, 2, 4];
/** How far an arrow key moves the scrub bar, in seconds. */
const SCRUB_STEP_SECONDS = 0.01;
/** How long the place a scrub ends at stays sent, so the node has drawn it before its own time goes on from there. */
export const SCRUB_HELD_MS = 250;

/** Whether `node` plays its file's animation, known by the ports it does it through, as a Scene and a Model do. */
export function playsAnAnimation(node: CompGraphNode): boolean {
  const inputs = new Set(node.ports.inputs.map((port) => port.name));
  const outputs = new Set(node.ports.outputs.map((port) => port.name));
  return Object.values(ANIMATION_INPUTS).every((name) => inputs.has(name)) && Object.values(ANIMATION_OUTPUTS).every((name) => outputs.has(name));
}

/** `seconds` on the animation's own time line in words, as "1.25 s". */
function secondsWords(seconds: number): string {
  return `${seconds.toFixed(2)} s`;
}

/** What drives `node`'s input `input`, in words: "Driven by beat › phase"; `null` while no wire does. */
function driverWords(graph: CompGraph, node: CompGraphNode, input: string): string | null {
  const driver = linkedEndsOfThePort(graph, node, "input", input)[0];
  return driver === undefined ? null : `Driven by ${nodeTitle(driver.node.name, driver.node.type)} › ${driver.port}`;
}

type AnimationSectionProps = {
  connection: TatoAppViewConnection;
  comp: string;
  graph: CompGraph;
  node: CompGraphNode;
  /** The graph the node's values are addressed in. */
  valuesAt: GraphAddress;
  inputValues: InputValues;
};

/**
 * The animation of the selected node's file: play and pause, a scrub bar with how far along it is and how long, whether it loops, and
 * how fast it plays. Nothing for a node that plays none, or whose file has none.
 */
export function AnimationSection(props: AnimationSectionProps) {
  return playsAnAnimation(props.node) ? <AnimationOfTheNode {...props} /> : null;
}

function AnimationOfTheNode({ connection, comp: compId, graph, node, valuesAt, inputValues }: AnimationSectionProps) {
  const time = useLatestNumberSentBy(connection, { comp: compId, node_id: node.id, port: ANIMATION_OUTPUTS.time });
  const length = useLatestNumberSentBy(connection, { comp: compId, node_id: node.id, port: ANIMATION_OUTPUTS.length });
  const addressOf = (input: string): InputAddress => ({ graph: valuesAt, node_id: node.id, input, member: null });
  const timeAddress = addressOf(ANIMATION_INPUTS.time);
  const isPlaying = useShownValueOfTheInput(addressOf(ANIMATION_INPUTS.play)).value === true;
  const loops = useShownValueOfTheInput(addressOf(ANIMATION_INPUTS.loop)).value !== false;
  const speedShown = useShownValueOfTheInput(addressOf(ANIMATION_INPUTS.speed)).value;
  const refusal = useRefusalOfTheInput(timeAddress);
  const scrub = useScrubbing(inputValues, timeAddress);
  if (length === null || length <= 0) return null;

  const speed = typeof speedShown === "number" ? speedShown : 1;
  const at = Math.min(scrub.at ?? time ?? 0, length);
  const timeDrivenBy = driverWords(graph, node, ANIMATION_INPUTS.time);
  const playDrivenBy = driverWords(graph, node, ANIMATION_INPUTS.play);
  const loopDrivenBy = driverWords(graph, node, ANIMATION_INPUTS.loop);
  const speedDrivenBy = driverWords(graph, node, ANIMATION_INPUTS.speed);
  const commit = (input: string, value: JsonValue) => inputValues.beginGesture(addressOf(input), "commit").release(value);
  return (
    <PropertySection title="Animation" aside={secondsWords(length)} data-properties-section="animation">
      <div className="flex min-w-0 flex-col gap-1 pr-2 pb-1">
        <div className="flex min-w-0 items-center gap-2">
          <IconButton
            icon={isPlaying ? Pause : Play}
            label={isPlaying ? "Pause" : "Play"}
            disabledReason={playDrivenBy ?? (timeDrivenBy === null ? null : `${timeDrivenBy}, which sets the time`)}
            onPressed={() => commit(ANIMATION_INPUTS.play, !isPlaying)}
            data-properties-animation-play={isPlaying ? "playing" : "paused"}
          />
          <ScrubBar
            label="Time in the animation"
            words={secondsWords(at)}
            at={at}
            length={length}
            step={SCRUB_STEP_SECONDS}
            isMovable={timeDrivenBy === null && valuesAt.level.length === 0}
            onScrubbed={scrub.moveTo}
            onScrubEnded={scrub.end}
            data-properties-animation-scrub=""
          />
          {loopDrivenBy === null && <ToggleIconButton icon={Repeat} label="Loop" isOn={loops} onToggled={(isOn) => commit(ANIMATION_INPUTS.loop, isOn)} data-properties-animation-loop="" />}
        </div>
        <div className="flex min-w-0 items-center justify-between gap-2 pl-1 text-xs">
          <span className="font-mono whitespace-nowrap tabular-nums" data-properties-animation-time="">
            {secondsWords(at)} <span className="text-fg-3">/ {secondsWords(length)}</span>
          </span>
          {speedDrivenBy === null ? (
            <FieldMenu label={`Speed: ${speed}×`} words={`${speed}×`} size="compact" menuAlignment="end" data-properties-animation-speed={speed}>
              {SPEEDS_OFFERED.map((offered) => (
                <MenuItem key={offered} onChosen={() => commit(ANIMATION_INPUTS.speed, offered)} data-properties-animation-speed-offered={offered}>
                  {offered === -1 ? "-1× · backward" : `${offered}×`}
                </MenuItem>
              ))}
            </FieldMenu>
          ) : (
            <span className="truncate text-fg-3">{`${speedDrivenBy} (speed)`}</span>
          )}
        </div>
        {timeDrivenBy !== null && (
          <p className="truncate pl-1 text-xs text-fg-3" title={timeDrivenBy} data-properties-animation-driven-by="">
            {timeDrivenBy}
          </p>
        )}
      </div>
      {refusal !== null && <RefusalLine lead="The time wasn't set:" words={refusal} layout="bar" data-properties-animation-refusal="" />}
    </PropertySection>
  );
}

/**
 * Scrubbing the Time input at `address`: `moveTo` sends a place live, so the scene follows the bar, and `end` lets it go. The animation
 * then plays on, or rests, from there, and nothing is recorded; a Time the node has saved is saved again at the place let go at, since it would hold.
 */
function useScrubbing(inputValues: InputValues, address: InputAddress): { at: number | null; moveTo: (at: number) => void; end: () => void } {
  const saved = useShownValueOfTheInput(address);
  const [at, setAt] = useState<number | null>(null);
  const open = useRef<{ gesture: InputValueGesture; at: number; holdsASavedTime: boolean; letGo: ReturnType<typeof setTimeout> | null } | null>(null);
  const finish = () => {
    const scrub = open.current;
    if (scrub === null) return;
    open.current = null;
    if (scrub.letGo !== null) clearTimeout(scrub.letGo);
    if (scrub.holdsASavedTime) scrub.gesture.release(scrub.at);
    else scrub.gesture.cancel();
  };
  const finishOnClose = useRef(finish);
  finishOnClose.current = finish;
  useEffect(() => () => finishOnClose.current(), []);
  return {
    at,
    moveTo: (next) => {
      const holdsASavedTime = open.current?.holdsASavedTime ?? (saved.comes_from === "saved" && saved.value !== null);
      const scrub = open.current ?? { gesture: inputValues.beginGesture(address, holdsASavedTime ? "commit" : "live"), at: next, holdsASavedTime, letGo: null };
      if (scrub.letGo !== null) clearTimeout(scrub.letGo);
      open.current = { ...scrub, at: next, letGo: null };
      scrub.gesture.move(next);
      setAt(next);
    },
    end: () => {
      const scrub = open.current;
      if (scrub === null || scrub.letGo !== null) return;
      scrub.letGo = setTimeout(() => {
        finish();
        setAt(null);
      }, SCRUB_HELD_MS);
    },
  };
}
