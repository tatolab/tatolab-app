import { useViewReading, useViewReadingSoFar } from "@tatolab/tato-app-view-sdk/design_system/view_readings";
import { graphAddressOfTheStreamsOwnLevel } from "@tatolab/tato-app-view-sdk/pin_model/node_inputs";
import { InputControlBinderContext, useInputControlsOfTheFrame, useInputValuesOfTheStream } from "@tatolab/tato-app-view-sdk/design_system/input_control_mount";
import { WaitingState } from "@tatolab/tato-app-view-sdk/design_system/waiting_state";
import type { StopWatching, TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import type { StreamGraphReading, StreamTabAddress } from "@tatolab/tato-app-view-sdk/studio_readings";
import { useCallback, useMemo, useState } from "react";
import { CoreViewFrame } from "../shared/core_view_page";
import { RefusalOfTheLatestAskBar, useRefusalOfTheLatestAsk } from "../shared/refusal_of_the_latest_ask";
import { GraphInputControl } from "./graph_input_control";
import { graphInputsOfTheStream, type GraphInputOfTheStream } from "./graph_inputs_of_the_stream";
import { finishInputsOfTheStream, switchTheFinish, type FinishInput } from "./picture_finish";
import { PictureFinishToggle } from "./picture_finish_toggle";

const NO_FINISH_INPUTS: readonly FinishInput[] = [];

/** The inputs of the stream `streamTab` is open on, each with its control, from `graphReading`. */
function InputsOfTheTab({ graphReading, graphInputs, streamTab }: { graphReading: StreamGraphReading | null; graphInputs: readonly GraphInputOfTheStream[]; streamTab: StreamTabAddress }) {
  if (graphReading === null) return null;
  if (graphReading.kind === "not_read") return <WaitingState isFailure title={`${streamTab.display_name}'s graph can't be read`} explanation={graphReading.because} />;
  if (graphInputs.length === 0) {
    return <WaitingState title={`${streamTab.display_name} has no inputs`} explanation="Add a Graph Input node to the stream, and it shows here with its control." data-controls-state="no_graph_inputs" />;
  }
  return (
    <div className="scrollbar-thin flex min-h-0 flex-1 flex-col gap-2 overflow-auto p-2.5">
      <ul className="flex flex-col gap-2" aria-label={`${streamTab.display_name}'s inputs`}>
        {graphInputs.map((graphInput) => (
          <GraphInputControl key={`${graphInput.node_id}:${graphInput.port_name}`} graphInput={graphInput} />
        ))}
      </ul>
    </div>
  );
}

/**
 * Perform: the active stream's inputs, each with the control its Graph Input node draws, and a switch of its picture's finish where its
 * nodes mark one, every move live and none recorded. Their values are fed into the frame's store from the stream while its project is open.
 */
export function ControlsView({ connection }: { connection: TatoAppViewConnection }) {
  const activeStreamTab = useViewReadingSoFar(connection.watchActiveStreamTab);
  const openProject = useViewReading(connection.watchOpenProject);
  const projectFolder = openProject?.kind === "read" ? openProject.open_project.project.folder : null;
  const { inputValues, inputControls } = useInputControlsOfTheFrame(connection);
  const streamTab = activeStreamTab.kind === "read" ? activeStreamTab.reading : null;
  const stream = streamTab?.stream ?? null;
  const graphReading = useViewReading(
    useCallback((listener: (reading: StreamGraphReading) => void): StopWatching => (stream === null ? () => undefined : connection.watchStreamGraph(stream, listener)), [connection, stream]),
  );
  useInputValuesOfTheStream(connection, inputValues, stream ?? "", stream === null ? null : projectFolder);
  const performedInputs = useMemo(() => {
    if (graphReading?.kind !== "read") return null;
    const valuesAt = graphAddressOfTheStreamsOwnLevel(projectFolder, graphReading.graph.asset ?? null);
    return { graphInputs: graphInputsOfTheStream(graphReading.graph, valuesAt), finishInputs: finishInputsOfTheStream(graphReading.graph, valuesAt) };
  }, [graphReading, projectFolder]);
  const [finishRefusal, showTheRefusalOf] = useRefusalOfTheLatestAsk();
  const [streamTheFinishWasSwitchedOn, setStreamTheFinishWasSwitchedOn] = useState<string | null>(null);
  const finishInputs = performedInputs?.finishInputs ?? NO_FINISH_INPUTS;
  const finishToggle =
    stream === null || projectFolder === null || finishInputs.length === 0 ? null : (
      <PictureFinishToggle
        inputValues={inputValues}
        finishInputs={finishInputs}
        onSwitched={(isOff) => {
          setStreamTheFinishWasSwitchedOn(stream);
          showTheRefusalOf(isOff ? "Didn't take the finish off:" : "Didn't put the finish back:", switchTheFinish(connection, projectFolder, finishInputs, isOff));
        }}
      />
    );
  return (
    <CoreViewFrame connection={connection} toolbarLabel="Perform tools" toolbarTools={finishToggle}>
      {streamTab === null ? (
        activeStreamTab.kind === "not_read_yet" ? null : (
          <WaitingState title="No stream is open" explanation="Double-click a stream in the outliner to perform its inputs here." data-controls-state="no_tab" />
        )
      ) : (
        <InputControlBinderContext value={inputControls}>
          <RefusalOfTheLatestAskBar refusal={streamTheFinishWasSwitchedOn === streamTab.stream ? finishRefusal : null} />
          <InputsOfTheTab key={streamTab.stream} graphReading={graphReading} graphInputs={performedInputs?.graphInputs ?? []} streamTab={streamTab} />
        </InputControlBinderContext>
      )}
    </CoreViewFrame>
  );
}
