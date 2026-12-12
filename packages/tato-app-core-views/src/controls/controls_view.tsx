import { useViewReading, useViewReadingSoFar } from "@tatolab/tato-app-view-sdk/design_system/view_readings";
import { graphAddressOfTheCompsOwnLevel } from "@tatolab/tato-app-view-sdk/pin_model/node_inputs";
import { InputControlBinderContext, useInputControlsOfTheFrame, useInputValuesOfTheComp } from "@tatolab/tato-app-view-sdk/design_system/input_control_mount";
import { WaitingState } from "@tatolab/tato-app-view-sdk/design_system/waiting_state";
import type { StopWatching, TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import type { CompGraphReading, CompTabAddress } from "@tatolab/tato-app-view-sdk/studio_readings";
import { useCallback, useMemo, useState } from "react";
import { CoreViewFrame } from "../shared/core_view_page";
import { RefusalOfTheLatestAskBar, useRefusalOfTheLatestAsk } from "../shared/refusal_of_the_latest_ask";
import { GraphInputControl } from "./graph_input_control";
import { graphInputsOfTheComp, type GraphInputOfTheComp } from "./graph_inputs_of_the_comp";
import { finishInputsOfTheComp, switchTheFinish, type FinishInput } from "./picture_finish";
import { PictureFinishToggle } from "./picture_finish_toggle";

const NO_FINISH_INPUTS: readonly FinishInput[] = [];

/** The inputs of the comp `compTab` is open on, each with its control, from `graphReading`. */
function InputsOfTheTab({ graphReading, graphInputs, compTab }: { graphReading: CompGraphReading | null; graphInputs: readonly GraphInputOfTheComp[]; compTab: CompTabAddress }) {
  if (graphReading === null) return null;
  if (graphReading.kind === "not_read") return <WaitingState isFailure title={`${compTab.display_name}'s graph can't be read`} explanation={graphReading.because} />;
  if (graphInputs.length === 0) {
    return <WaitingState title={`${compTab.display_name} has no inputs`} explanation="Add a Graph Input node to the comp, and it shows here with its control." data-controls-state="no_graph_inputs" />;
  }
  return (
    <div className="scrollbar-thin flex min-h-0 flex-1 flex-col gap-2 overflow-auto p-2.5">
      <ul className="flex flex-col gap-2" aria-label={`${compTab.display_name}'s inputs`}>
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
  const activeCompTab = useViewReadingSoFar(connection.watchActiveCompTab);
  const openProject = useViewReading(connection.watchOpenProject);
  const projectFolder = openProject?.kind === "read" ? openProject.open_project.project.folder : null;
  const { inputValues, inputControls } = useInputControlsOfTheFrame(connection);
  const compTab = activeCompTab.kind === "read" ? activeCompTab.reading : null;
  const stream = compTab?.stream ?? null;
  const graphReading = useViewReading(
    useCallback((listener: (reading: CompGraphReading) => void): StopWatching => (stream === null ? () => undefined : connection.watchCompGraph(stream, listener)), [connection, stream]),
  );
  useInputValuesOfTheComp(connection, inputValues, stream ?? "", stream === null ? null : projectFolder);
  const performedInputs = useMemo(() => {
    if (graphReading?.kind !== "read") return null;
    const valuesAt = graphAddressOfTheCompsOwnLevel(projectFolder, graphReading.graph.asset ?? null);
    return { graphInputs: graphInputsOfTheComp(graphReading.graph, valuesAt), finishInputs: finishInputsOfTheComp(graphReading.graph, valuesAt) };
  }, [graphReading, projectFolder]);
  const [finishRefusal, showTheRefusalOf] = useRefusalOfTheLatestAsk();
  const [compTheFinishWasSwitchedOn, setCompTheFinishWasSwitchedOn] = useState<string | null>(null);
  const finishInputs = performedInputs?.finishInputs ?? NO_FINISH_INPUTS;
  const finishToggle =
    stream === null || projectFolder === null || finishInputs.length === 0 ? null : (
      <PictureFinishToggle
        inputValues={inputValues}
        finishInputs={finishInputs}
        onSwitched={(isOff) => {
          setCompTheFinishWasSwitchedOn(stream);
          showTheRefusalOf(isOff ? "Didn't take the finish off:" : "Didn't put the finish back:", switchTheFinish(connection, projectFolder, finishInputs, isOff));
        }}
      />
    );
  return (
    <CoreViewFrame connection={connection} toolbarLabel="Perform tools" toolbarTools={finishToggle}>
      {compTab === null ? (
        activeCompTab.kind === "not_read_yet" ? null : (
          <WaitingState title="No stream is open" explanation="Double-click a stream in the outliner to perform its inputs here." data-controls-state="no_tab" />
        )
      ) : (
        <InputControlBinderContext value={inputControls}>
          <RefusalOfTheLatestAskBar refusal={compTheFinishWasSwitchedOn === compTab.stream ? finishRefusal : null} />
          <InputsOfTheTab key={compTab.stream} graphReading={graphReading} graphInputs={performedInputs?.graphInputs ?? []} compTab={compTab} />
        </InputControlBinderContext>
      )}
    </CoreViewFrame>
  );
}
