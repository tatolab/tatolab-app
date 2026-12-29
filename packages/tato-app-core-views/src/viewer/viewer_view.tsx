import { compPreparingWords } from "../shared/comp_preparing_words";
import { useViewReading, useViewReadingSoFar } from "@tatolab/tato-app-view-sdk/design_system/view_readings";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { WaitingState } from "@tatolab/tato-app-view-sdk/design_system/waiting_state";
import { PortPlaceholder } from "@tatolab/tato-app-view-sdk/design_system/port_placeholder";
import { ActionButton } from "@tatolab/tato-app-view-sdk/design_system/action_button";
import {
  LatestPortViewerPictureDrawnEachAnimationFrame,
  type PortPictureThroughTheDisplayView,
  type PortViewerPicture as PictureOfAPortViewer,
  type PortViewerEvent,
  type StopWatching,
  type TatoAppViewConnection,
  type DisplayViewOfTheProject,
} from "@tatolab/tato-app-view-sdk";
import {
  type PortViewerMessageReading,
  type PortViewerPictureDescription,
  type PortViewerRecovery,
  type PortViewerTarget,
  type CompGraph,
  type CompGraphPort,
  type CompGraphReading,
  type CompTabAddress,
  mayCarryAPicture,
} from "@tatolab/tato-app-view-sdk/studio_readings";
import type { PinType } from "@tatolab/tato-app-view-sdk/pin_types";
import { CoreViewFrame } from "../shared/core_view_page";
import { RefusalOfTheLatestAskBar, useRefusalOfTheLatestAsk } from "../shared/refusal_of_the_latest_ask";
import { ToggleIconButton } from "@tatolab/tato-app-view-sdk/design_system/toggle_icon_button";
import { Maximize2, Minimize2 } from "lucide-react";
import { nodeTitle } from "../shared/node_words";
import { portStreamFactsWords } from "../shared/port_stream_facts_words";
import { projectFolderOfTheComp } from "../shared/project_folder_of_the_comp";
import { useTheDisplayViewOfTheProject, useWatchingThroughTheDisplayView } from "../shared/display_view_of_the_project";
import { InstancesTable } from "./instances_table";
import { NodeVisualizerComparison } from "./node_visualizer_comparison";
import { PictureCaptions } from "./picture_captions";
import { PortViewerMessageReadingShown, packetsUnitsSeenWith, type PacketsUnitSeen } from "./port_viewer_message_readings";
import {
  nodeVisualizerPortKey,
  nodeVisualizerSubjectOf,
  portWordsOf,
  stateKeepingThePlayedNodeFromWriting,
  type NodeVisualizerPortAddress,
  type NodeVisualizerSubject,
} from "./node_visualizer_subject";

/** What a port's visualizer shows besides its picture: waiting for the first message, the picture with what the runtime states of its color and, drawn through the display view, what the port carries, the latest message of a port carrying no picture, read by its kind, a format it cannot draw, or why it is reopening or has ended. */
type PortViewerShown =
  | { kind: "waiting" }
  | { kind: "picture"; format_wire_name: string; picture: PortViewerPictureDescription; is_copied_through_the_cpu: boolean; through_the_display_view: PortPictureThroughTheDisplayView | null }
  | { kind: "messages"; reading: PortViewerMessageReading; pin_type: PinType | null; packets_units_seen: readonly PacketsUnitSeen[]; messages_read: number }
  | { kind: "undrawable"; format_wire_name: string }
  | { kind: "reopening"; because: string }
  | { kind: "ended"; because: string; recovery: PortViewerRecovery };

const MESSAGE_READING_REDRAWN_EVERY_MS = 66;

/** What an ended port viewer says of how it recovers. */
const ENDED_EXPLANATIONS: Record<PortViewerRecovery, string> = {
  shows_once_the_node_runs: "Nothing is reaching this port right now. It shows here live once the node runs again.",
  open_the_port_again: "This port couldn't be read. Open it again to try once more.",
};

/** The picture, or the messages, the Node visualizer reads from a running node's output port. */
export function PortViewerPicture({
  connection,
  target,
  nodeName,
  portWords,
  streamFactsOfThePort,
  isTheNodeNotReady,
  onIsAPictureChanged,
  isCoveredWhole = false,
  displayView,
}: {
  connection: TatoAppViewConnection;
  target: PortViewerTarget;
  /** The project's display view, which a scene-linear or log picture is shown through; `null` while it is not listed. */
  displayView: DisplayViewOfTheProject;
  nodeName: string;
  portWords: string;
  /** What the played port states of its comp, with the pin type it carries, `null` for none. */
  streamFactsOfThePort: Pick<CompGraphPort, "stream_facts" | "values_checked"> & { pin_type: PinType | null };
  /** Marks the preview of a node the runtime reports not ready, whose frames arrive transparent, showing the checker behind the picture. */
  isTheNodeNotReady: boolean;
  /** Told each time the port starts or stops showing a picture. */
  onIsAPictureChanged?: (isAPicture: boolean) => void;
  /** Whether another picture covers this one whole, as the picture before the node does in the comparison, which then says nothing of this one. */
  isCoveredWhole?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [shown, setShown] = useState<PortViewerShown>({ kind: "waiting" });
  const [timesOpenedAgain, setTimesOpenedAgain] = useState(0);
  const { comp: compId, node_id, port } = target;
  const watchThePort = useWatchingThroughTheDisplayView(displayView);
  useEffect(() => {
    setShown({ kind: "waiting" });
    let shownKind: PortViewerShown["kind"] = "waiting";
    let messagesRead = 0;
    let messageReadingShownAtMs = Number.NEGATIVE_INFINITY;
    let packetsUnitsSeen: PacketsUnitSeen[] = [];
    const show = (nextShown: PortViewerShown) => {
      shownKind = nextShown.kind;
      setShown(nextShown);
    };
    let pictureShownKey = "";
    // A port's pictures keep one color space frame after frame, so the caption is drawn again only when what it says changes.
    const showThePicture = ({ format_wire_name: formatWireName, picture, kind }: PictureOfAPortViewer, throughTheDisplayView: PortPictureThroughTheDisplayView | null) => {
      const isCopiedThroughTheCpu = kind === "image_pixels";
      const shownKey = JSON.stringify([formatWireName, picture, isCopiedThroughTheCpu, throughTheDisplayView]);
      if (shownKind === "picture" && shownKey === pictureShownKey) return;
      pictureShownKey = shownKey;
      show({ kind: "picture", format_wire_name: formatWireName, picture, is_copied_through_the_cpu: isCopiedThroughTheCpu, through_the_display_view: throughTheDisplayView });
    };
    // The drawer draws the latest picture handed to it, so what the latest said of the display view is the drawn one's.
    let latestThroughTheDisplayView: PortPictureThroughTheDisplayView | null = null;
    const canvas = canvasRef.current;
    if (canvas === null) return;
    let pictureAspect = "";
    const pictureDrawn = new LatestPortViewerPictureDrawnEachAnimationFrame(canvas, (picture, isDrawn) => {
      const drawnAspect = canvas.height > 0 ? String(canvas.width / canvas.height) : "";
      if (isDrawn && drawnAspect !== pictureAspect) {
        pictureAspect = drawnAspect;
        canvas.style.setProperty("--port-preview-picture-aspect", drawnAspect);
      }
      if (isDrawn) showThePicture(picture, latestThroughTheDisplayView);
      else if (shownKind !== "undrawable") show({ kind: "undrawable", format_wire_name: picture.format_wire_name });
    });
    const handleTheEvent = (event: PortViewerEvent, throughTheDisplayView: PortPictureThroughTheDisplayView | null) => {
      if (event.kind === "image_frame" || event.kind === "image_pixels") {
        latestThroughTheDisplayView = throughTheDisplayView;
        pictureDrawn.drawOnTheNextAnimationFrame(event);
        return;
      }
      pictureDrawn.dropTheWaitingPicture();
      if (event.kind === "message") {
        messagesRead += 1 + event.skipped_since_last_read;
        if (event.reading.message === "packets_unit") packetsUnitsSeen = packetsUnitsSeenWith(packetsUnitsSeen, event.reading);
        const nowMs = performance.now();
        if (shownKind !== "messages" || nowMs - messageReadingShownAtMs >= MESSAGE_READING_REDRAWN_EVERY_MS) {
          messageReadingShownAtMs = nowMs;
          show({ kind: "messages", reading: event.reading, pin_type: event.pin_type, packets_units_seen: packetsUnitsSeen, messages_read: messagesRead });
        }
      } else {
        show(event);
      }
    };
    // Studio refuses only a watch it holds under the same id already, which opening again, under a new watch id, does not repeat.
    const stopWatching = watchThePort(connection, { comp: compId, node_id, port }, handleTheEvent, (because) => {
      pictureDrawn.dropTheWaitingPicture();
      show({ kind: "ended", because, recovery: "open_the_port_again" });
    });
    return () => {
      stopWatching();
      pictureDrawn.dropTheWaitingPicture();
    };
  }, [connection, watchThePort, compId, node_id, port, timesOpenedAgain]);
  const isAPicture = shown.kind === "picture";
  useEffect(() => onIsAPictureChanged?.(isAPicture), [onIsAPictureChanged, isAPicture]);
  const streamFactsWords = portStreamFactsWords(streamFactsOfThePort).join(" · ");
  return (
    <div
      className="port-preview-surface relative flex min-h-0 flex-1 flex-col"
      data-viewer-playing={`${nodeName}/${port}`}
      data-viewer-port-state={shown.kind}
      data-viewer-node-not-ready={isTheNodeNotReady || undefined}
    >
      <div className={isAPicture ? "port-preview-picture-area" : "hidden"}>
        <canvas ref={canvasRef} aria-label={`Live picture of ${portWords}`} className="port-preview-picture block" data-viewer-picture="" />
      </div>
      {shown.kind === "picture" && !isCoveredWhole && <PictureCaptions picture={shown.picture} isCopiedThroughTheCpu={shown.is_copied_through_the_cpu} throughTheDisplayView={shown.through_the_display_view} streamFactsWords={streamFactsWords} />}
      {shown.kind === "waiting" && (
        <PortPlaceholder
          title={portWords}
          explanation={mayCarryAPicture(streamFactsOfThePort.pin_type) ? "Waiting for the node's next frame." : "Waiting for the node's next message."}
          data-viewer-waiting=""
        />
      )}
      {shown.kind === "messages" && (
        <div className="flex min-h-0 flex-1 flex-col" data-viewer-messages={shown.reading.message}>
          <div className="flex min-w-0 items-baseline gap-2 border-b border-line px-3 py-1.5 text-xs">
            <span className="min-w-0 shrink-0 truncate text-fg-2">{portWords}</span>
            {streamFactsWords !== "" && (
              <span className="min-w-0 truncate text-2xs text-fg-3" data-viewer-stream-facts={streamFactsWords}>
                {streamFactsWords}
              </span>
            )}
          </div>
          <PortViewerMessageReadingShown reading={shown.reading} pinType={shown.pin_type} unitsSeen={shown.packets_units_seen} messagesRead={shown.messages_read} valuesChecked={streamFactsOfThePort.values_checked ?? null} />
        </div>
      )}
      {shown.kind === "undrawable" && (
        <WaitingState title={`${portWords} is ${shown.format_wire_name}`} explanation={`The Node visualizer does not draw ${shown.format_wire_name} frames it reads as pixels yet.`} />
      )}
      {shown.kind === "reopening" && (
        <PortPlaceholder title={portWords} explanation="Reopening this port…" details={shown.because} data-viewer-reopening="" />
      )}
      {shown.kind === "ended" && (
        <PortPlaceholder
          title={portWords}
          explanation={ENDED_EXPLANATIONS[shown.recovery]}
          details={shown.because}
          action={
            shown.recovery === "open_the_port_again" ? (
              <ActionButton size="small" hasFocusOnOpen={timesOpenedAgain > 0} onPressed={() => setTimesOpenedAgain((times) => times + 1)} data-viewer-open-again="">
                Open again
              </ActionButton>
            ) : undefined
          }
          data-viewer-ended={shown.recovery}
        />
      )}
    </div>
  );
}

/** The output port `address` names as `graph` declares it; `undefined` once the graph no longer has it. */
function declaredOutputPortOf(graph: CompGraph, address: NodeVisualizerPortAddress): CompGraphPort | undefined {
  return graph.nodes.find((node) => node.id === address.node_id)?.ports.outputs.find((outputPort) => outputPort.name === address.port);
}

function useTheGraphOfTheTab(connection: TatoAppViewConnection, comp: string): CompGraphReading | null {
  const watchTheTabsGraph = useCallback((listener: (reading: CompGraphReading) => void): StopWatching => connection.watchCompGraph(comp, listener), [connection, comp]);
  return useViewReading(watchTheTabsGraph);
}

/** Why a node in `state` shows no live preview, and when it will: failed, or else loading, since an open project runs. */
function nodeNotRunningWords(state: string): string {
  if (state === "Error") return "This node failed. It shows here live once it runs again.";
  return "Loading. It shows here live once the node runs.";
}

/** The Node visualizer of a graph it has read: the live picture of the selected node's port while that node runs, or else a placeholder saying what to do. */
function ViewerOfTheGraph({
  connection,
  compTab,
  graph,
  subject,
  instanceSelected,
  displayView,
}: {
  connection: TatoAppViewConnection;
  compTab: CompTabAddress;
  graph: CompGraph;
  subject: NodeVisualizerSubject;
  /** The one instance the selection picks of the many the selected node draws, by its place among them; `null` for none. */
  instanceSelected: number | null;
  displayView: DisplayViewOfTheProject;
}) {
  if (subject.kind === "nothing_selected") {
    return <PortPlaceholder title="Select a node to visualize it" explanation="Click a node in the comp graph and what it outputs shows here." data-viewer-state="nothing_selected" />;
  }
  if (subject.kind === "node_without_output") {
    return (
      <PortPlaceholder
        title={nodeTitle(subject.node.name, subject.node.type)}
        explanation="This node has no output to visualize."
        data-viewer-state="node_without_output"
      />
    );
  }
  if (subject.kind === "instances") {
    return (
      <InstancesTable
        key={subject.wires.map((wire) => nodeVisualizerPortKey(wire.source)).join()}
        connection={connection}
        comp={compTab.comp}
        graph={graph}
        instancesNode={subject.instances_node}
        wires={subject.wires}
        instanceSelected={instanceSelected}
      />
    );
  }
  const playedPort = subject.port;
  const portWords = portWordsOf(graph, playedPort);
  const declaredOutputPort = declaredOutputPortOf(graph, playedPort);
  const declaredPort = { stream_facts: declaredOutputPort?.stream_facts, values_checked: declaredOutputPort?.values_checked, pin_type: declaredOutputPort?.pin_type ?? null };
  const playedNode = graph.nodes.find((node) => node.id === playedPort.node_id);
  const playedNodeState = stateKeepingThePlayedNodeFromWriting(graph, playedPort);
  if (playedNodeState !== null) {
    return (
      <PortPlaceholder
        title={portWords}
        explanation={nodeNotRunningWords(playedNodeState)}
        details={playedNode?.components.failed_because ?? undefined}
        data-viewer-state="node_not_running"
        data-viewer-node-state={playedNodeState}
      />
    );
  }
  return (
    <NodeVisualizerComparison
      key={nodeVisualizerPortKey(playedPort)}
      connection={connection}
      comp={compTab.comp}
      graph={graph}
      played={playedPort}
      comparedInputs={subject.compared_inputs}
      displayView={displayView}
      renderThePlayedPicture={(onIsAPictureChanged, isCoveredWhole) => (
        <PortViewerPicture
          connection={connection}
          target={{ comp: compTab.comp, node_id: playedPort.node_id, port: playedPort.port }}
          nodeName={playedPort.node_name}
          portWords={portWords}
          streamFactsOfThePort={declaredPort}
          isTheNodeNotReady={(playedNode?.components.not_ready_because ?? null) !== null}
          onIsAPictureChanged={onIsAPictureChanged}
          isCoveredWhole={isCoveredWhole}
          displayView={displayView}
        />
      )}
    />
  );
}

/** The Node visualizer's frame: its toolbar row holding Expand, which grows its area to fill the window and, pressed again or with Esc, puts the layout back. */
function NodeVisualizerFrame({ connection, children }: { connection: TatoAppViewConnection; children: ReactNode }) {
  const isExpanded = useViewReading(connection.watchAreaExpansion) ?? false;
  const [expansionRefusal, showTheRefusalOf] = useRefusalOfTheLatestAsk();
  return (
    <CoreViewFrame
      connection={connection}
      toolbarLabel="Node visualizer tools"
      toolbarTools={
        <ToggleIconButton
          icon={Maximize2}
          iconWhileOn={Minimize2}
          label="Expand"
          tooltipWhileOff="Expand to fill the window"
          tooltipWhileOn="Put the layout back (Esc)"
          isOn={isExpanded}
          onToggled={(isOn) => showTheRefusalOf(isOn ? "Didn't expand:" : "Didn't put the layout back:", connection.expandTheArea(isOn))}
          data-viewer-expand=""
        />
      }
    >
      <RefusalOfTheLatestAskBar refusal={expansionRefusal} />
      {children}
    </CoreViewFrame>
  );
}

/** The Node visualizer's frame for the open project tab, following the selection once the tab's graph and the selection are read. */
function ViewerOfTheTab({ connection, compTab }: { connection: TatoAppViewConnection; compTab: CompTabAddress }) {
  const graphReading = useTheGraphOfTheTab(connection, compTab.comp);
  const listedComps = useViewReading(connection.watchListedComps);
  const selection = useViewReading(connection.watchSelection);
  const displayView = useTheDisplayViewOfTheProject(connection, listedComps === null ? undefined : projectFolderOfTheComp(listedComps, compTab.comp));
  if (graphReading === null) return <NodeVisualizerFrame connection={connection}>{null}</NodeVisualizerFrame>;
  if (graphReading.kind === "not_read") {
    const preparingWords = compPreparingWords(listedComps?.kind === "listed" ? listedComps.comps.find((listed) => listed.comp === compTab.comp) : undefined, compTab.display_name);
    return (
      <NodeVisualizerFrame connection={connection}>
        {preparingWords !== null ? (
          <PortPlaceholder title={preparingWords.title} explanation={preparingWords.explanation} data-viewer-state="preparing" />
        ) : (
          <PortPlaceholder
            title={`Nothing of ${compTab.display_name} to visualize yet`}
            explanation="Its nodes show here once the runtime serves the comp's graph."
            details={graphReading.because}
            data-viewer-state="not_read"
          />
        )}
      </NodeVisualizerFrame>
    );
  }
  return (
    <NodeVisualizerFrame connection={connection}>
      <ViewerOfTheGraph connection={connection} compTab={compTab} graph={graphReading.graph} subject={nodeVisualizerSubjectOf(graphReading.graph, selection)} instanceSelected={selection?.kind === "node" ? (selection.instance ?? null) : null} displayView={displayView} />
    </NodeVisualizerFrame>
  );
}

/** The Node visualizer view's whole frame: the live picture of the selected node's output, and a placeholder while nothing is selected or nothing live reaches it. */
export function ViewerView({ connection }: { connection: TatoAppViewConnection }) {
  const activeCompTab = useViewReadingSoFar(connection.watchActiveCompTab);
  if (activeCompTab.kind === "not_read_yet") return <NodeVisualizerFrame connection={connection}>{null}</NodeVisualizerFrame>;
  if (activeCompTab.reading === null) {
    return (
      <NodeVisualizerFrame connection={connection}>
        <PortPlaceholder title="No comp is open" explanation="Double-click a comp in the outliner to visualize its nodes here." data-viewer-state="no_tab" />
      </NodeVisualizerFrame>
    );
  }
  return <ViewerOfTheTab key={activeCompTab.reading.comp} connection={connection} compTab={activeCompTab.reading} />;
}
