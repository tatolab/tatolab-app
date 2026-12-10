import { useViewReading, useViewReadingSoFar } from "@tatolab/tato-app-view-sdk/design_system/view_readings";
import { graphAddressOfTheStreamsOwnLevel } from "@tatolab/tato-app-view-sdk/pin_model/node_inputs";
import { InputControlBinderContext, useInputControlsOfTheFrame, useInputValuesOfTheStream } from "@tatolab/tato-app-view-sdk/design_system/input_control_mount";
import { WaitingState } from "@tatolab/tato-app-view-sdk/design_system/waiting_state";
import type { InputValues } from "@tatolab/tato-app-view-sdk/pin_services/input_values";
import type { StopWatching, TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import type { StreamGraphReading, StreamTabAddress } from "@tatolab/tato-app-view-sdk/studio_readings";
import { useCallback, useMemo } from "react";
import { CoreViewFrame } from "../shared/core_view_page";
import { RefusalOfTheLatestAskBar, useRefusalOfTheLatestAsk } from "../shared/refusal_of_the_latest_ask";
import { GraphInputControl } from "./graph_input_control";
import { graphInputsOfTheStream } from "./graph_inputs_of_the_stream";
import { finishInputsOfTheStream, switchTheFinish } from "./picture_finish";
import { PictureFinishToggle } from "./picture_finish_toggle";

const PERFORM_TOOLBAR_LABEL = "Perform tools";

/** Perform on the stream `streamTab` is open on: its inputs, each with its control, and its finish switch where its nodes mark one, their values fed into the frame's store from the stream while the project in `projectFolder` is open. */
function PerformOfTheTab({ connection, inputValues, streamTab, projectFolder }: { connection: TatoAppViewConnection; inputValues: InputValues; streamTab: StreamTabAddress; projectFolder: string | null }) {
  const graphReading = useViewReading(
    useCallback((listener: (reading: StreamGraphReading) => void): StopWatching => connection.watchStreamGraph(streamTab.stream, listener), [connection, streamTab.stream]),
  );
  useInputValuesOfTheStream(connection, inputValues, streamTab.stream, projectFolder);
  const [finishRefusal, showTheRefusalOf] = useRefusalOfTheLatestAsk();
  const ofTheGraph = useMemo(() => {
    if (graphReading?.kind !== "read") return null;
    const valuesAt = graphAddressOfTheStreamsOwnLevel(projectFolder, graphReading.graph.asset ?? null);
    return { graphInputs: graphInputsOfTheStream(graphReading.graph, valuesAt), finishInputs: finishInputsOfTheStream(graphReading.graph, valuesAt) };
  }, [graphReading, projectFolder]);
  const finishInputs = ofTheGraph?.finishInputs ?? [];
  const finishToggle =
    projectFolder === null || finishInputs.length === 0 ? null : (
      <PictureFinishToggle
        inputValues={inputValues}
        finishInputs={finishInputs}
        onSwitched={(isOff) => showTheRefusalOf(isOff ? "Didn't take the finish off:" : "Didn't put the finish back:", switchTheFinish(connection, projectFolder, finishInputs, isOff))}
      />
    );
  return (
    <CoreViewFrame connection={connection} toolbarLabel={PERFORM_TOOLBAR_LABEL} toolbarTools={finishToggle}>
      <RefusalOfTheLatestAskBar refusal={finishRefusal} />
      <InputsOfTheTab graphReading={graphReading} graphInputs={ofTheGraph?.graphInputs ?? null} streamTab={streamTab} />
    </CoreViewFrame>
  );
}

/** The inputs of the stream `streamTab` is open on, each with its control, from `graphReading`. */
function InputsOfTheTab({ graphReading, graphInputs, streamTab }: { graphReading: StreamGraphReading | null; graphInputs: ReturnType<typeof graphInputsOfTheStream> | null; streamTab: StreamTabAddress }) {
  if (graphReading === null) return null;
  if (graphReading.kind === "not_read") return <WaitingState isFailure title={`${streamTab.display_name}'s graph can't be read`} explanation={graphReading.because} />;
  if (graphInputs === null || graphInputs.length === 0) {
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

/** Perform: the active stream's inputs, each with the control its Graph Input node draws, and a switch of its picture's finish, every move live and none recorded. */
export function ControlsView({ connection }: { connection: TatoAppViewConnection }) {
  const activeStreamTab = useViewReadingSoFar(connection.watchActiveStreamTab);
  const openProject = useViewReading(connection.watchOpenProject);
  const projectFolder = openProject?.kind === "read" ? openProject.open_project.project.folder : null;
  const { inputValues, inputControls } = useInputControlsOfTheFrame(connection);
  if (activeStreamTab.kind === "not_read_yet" || activeStreamTab.reading === null) {
    return (
      <CoreViewFrame connection={connection} toolbarLabel={PERFORM_TOOLBAR_LABEL}>
        {activeStreamTab.kind === "not_read_yet" ? null : (
          <WaitingState title="No stream is open" explanation="Double-click a stream in the outliner to perform its inputs here." data-controls-state="no_tab" />
        )}
      </CoreViewFrame>
    );
  }
  return (
    <InputControlBinderContext value={inputControls}>
      <PerformOfTheTab key={activeStreamTab.reading.stream} connection={connection} inputValues={inputValues} streamTab={activeStreamTab.reading} projectFolder={projectFolder} />
    </InputControlBinderContext>
  );
}
