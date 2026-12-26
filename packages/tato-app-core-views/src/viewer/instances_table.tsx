import type { PortViewerEvent, TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { ActionButton } from "@tatolab/tato-app-view-sdk/design_system/action_button";
import { PortPlaceholder } from "@tatolab/tato-app-view-sdk/design_system/port_placeholder";
import { RecordTable, type RecordTableColumn } from "@tatolab/tato-app-view-sdk/design_system/record_table";
import { SegmentedChoiceControl } from "@tatolab/tato-app-view-sdk/design_system/segmented_choice_control";
import { readableName } from "@tatolab/tato-app-view-sdk/pin_model/node_pins";
import type { CompGraph, CompGraphNode } from "@tatolab/tato-app-view-sdk/studio_readings";
import { useEffect, useMemo, useState } from "react";
import { copyPickedOfTheNode } from "../scene/copy_picked";
import { countWords, INSTANCES_INPUTS } from "../shared/instances_node";
import { nodeTitle } from "../shared/node_words";
import { InstancesDots } from "./instances_dots";
import { instanceCellWords, instancesColumnOf, instancesCountOf, type InstancesColumnRead } from "./instances_rows";
import type { NodeVisualizerInstancesWire } from "./node_visualizer_subject";

/** How many rows show before "Show all", and the most that show after it, so a table of thousands stays live. */
const FIRST_ROWS = 14;
const MOST_ROWS = 1_000;
/** How often the table is drawn again at most: often enough to follow, and seldom enough to read. */
const REDRAWN_EVERY_MS = 100;
/** The column of each instance's number, counted from 1. */
const NUMBER_COLUMN: RecordTableColumn = { column_id: "number", heading: "#", isMachineWords: true };

type InstancesShown = "list" | "dots";
const INSTANCES_SHOWN_CHOICES: readonly { choice: InstancesShown; label: string }[] = [
  { choice: "list", label: "List" },
  { choice: "dots", label: "Dots" },
];

/** What each wire last sent, by the input it feeds, and how many messages the first to send has, counted since the table opened. */
interface WiresRead {
  readonly columns: ReadonlyMap<string, InstancesColumnRead>;
  readonly frames_read: number;
  readonly ended_because: string | null;
}
const NOTHING_READ: WiresRead = { columns: new Map(), frames_read: 0, ended_because: null };

/** The latest message of each of `wires`, drawn again every `REDRAWN_EVERY_MS` at most. */
function useTheWiresRead(connection: TatoAppViewConnection, comp: string, wires: readonly NodeVisualizerInstancesWire[]): WiresRead {
  const [read, setRead] = useState(NOTHING_READ);
  // The graph is read anew as nodes report, which makes the same wires new objects.
  const wiresKey = JSON.stringify(wires.map(({ input, source }) => [input, source.node_id, source.port]));
  useEffect(() => {
    const columns = new Map<string, InstancesColumnRead>();
    const framesRead = new Map<string, number>();
    let endedBecause: string | null = null;
    let redrawing: ReturnType<typeof setTimeout> | null = null;
    const redrawSoon = () => {
      redrawing ??= setTimeout(() => {
        redrawing = null;
        setRead({ columns: new Map(columns), frames_read: Math.max(0, ...framesRead.values()), ended_because: endedBecause });
      }, REDRAWN_EVERY_MS);
    };
    const wiresWatched: [string, string, string][] = JSON.parse(wiresKey);
    const stopWatchingEach = wiresWatched.map(([input, nodeId, port]) => {
      const end = (because: string) => {
        columns.delete(input);
        endedBecause = because;
        redrawSoon();
      };
      return connection.watchPortViewer(
        { comp, node_id: nodeId, port },
        (event: PortViewerEvent) => {
          if (event.kind === "image_frame") event.video_frame.close();
          if (event.kind === "reopening" || event.kind === "ended") return end(event.because);
          if (event.kind !== "message") return;
          endedBecause = null;
          columns.set(input, instancesColumnOf(event.reading));
          framesRead.set(input, (framesRead.get(input) ?? 0) + 1 + event.skipped_since_last_read);
          redrawSoon();
        },
        end,
      );
    });
    return () => {
      for (const stopWatching of stopWatchingEach) stopWatching();
      if (redrawing !== null) clearTimeout(redrawing);
    };
  }, [connection, comp, wiresKey]);
  return read;
}

/**
 * The wires carrying something of every instance `instancesNode` draws, side by side as they arrive: one instance a row and one wire a
 * column, the first rows and the one selected until "Show all", or each instance as a dot where it stands. A row or a dot clicked selects that instance, which
 * the Scene view then points out, and the one picked there is the row lit here.
 */
export function InstancesTable({
  connection,
  comp,
  graph,
  instancesNode,
  wires,
  instanceSelected,
}: {
  connection: TatoAppViewConnection;
  comp: string;
  graph: CompGraph;
  instancesNode: CompGraphNode;
  wires: readonly NodeVisualizerInstancesWire[];
  instanceSelected: number | null;
}) {
  const [shown, setShown] = useState<InstancesShown>("list");
  const [isAllShown, setIsAllShown] = useState(false);
  const { columns: columnsRead, frames_read: framesRead, ended_because: endedBecause } = useTheWiresRead(connection, comp, wires);
  const title = nodeTitle(instancesNode.name, instancesNode.type);
  const count = useMemo(() => instancesCountOf([...columnsRead.values()]), [columnsRead]);
  const positions = columnsRead.get(INSTANCES_INPUTS.positions);
  const picked = copyPickedOfTheNode(graph, instancesNode);
  const selectedRow = picked === null ? instanceSelected : picked === "left" ? null : picked.index;
  const selectTheInstance = (instance: number) => void connection.select({ kind: "node", comp, node: instancesNode.name, instance });

  if (columnsRead.size === 0) {
    return <PortPlaceholder title={title} explanation="Waiting for the first instances." details={endedBecause ?? undefined} data-viewer-waiting="" />;
  }
  const rowsShown = Math.min(count, isAllShown ? MOST_ROWS : FIRST_ROWS);
  const columns = [NUMBER_COLUMN, ...wires.map(({ input }) => ({ column_id: input, heading: readableName(input), isMachineWords: input !== "labels" }))];
  // The instance selected shows under the first ones where it isn't among them.
  const isSelectedBelow = selectedRow !== null && selectedRow >= rowsShown && selectedRow < count;
  const rows = [...Array(rowsShown).keys(), ...(isSelectedBelow ? [selectedRow] : [])].map((row) => ({
    row_id: String(row),
    cells: [
      String(row + 1),
      ...wires.map(({ input }) => {
        const column = columnsRead.get(input);
        return column === undefined ? "" : instanceCellWords(column, row);
      }),
    ],
  }));
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-viewer-instances={instancesNode.name}>
      <div className="flex min-w-0 items-center gap-2 border-b border-line px-3 py-1.5 text-xs">
        <span className="min-w-0 truncate text-fg-2">{title}</span>
        <span className="min-w-0 flex-1 truncate text-fg-3 tabular-nums" data-viewer-instances-count={count}>
          {`${countWords(count)} ${count === 1 ? "instance" : "instances"} · frame ${countWords(framesRead)}`}
        </span>
        {positions !== undefined && <SegmentedChoiceControl label="Show instances as" choices={INSTANCES_SHOWN_CHOICES} chosen={shown} onChosen={setShown} />}
      </div>
      {shown === "dots" && positions !== undefined ? (
        <InstancesDots positions={positions} colors={columnsRead.get("colors") ?? null} count={count} selectedInstance={selectedRow} onInstanceSelected={selectTheInstance} />
      ) : (
        <div className="min-h-0 flex-1 overflow-auto">
          <RecordTable label={`Instances of ${title}`} columns={columns} rows={rows} selectedRowId={selectedRow === null ? null : String(selectedRow)} onRowSelected={(rowId) => selectTheInstance(Number(rowId))} />
          {count > FIRST_ROWS && (
            <div className="flex items-center gap-2 px-2.5 py-1.5 text-xs text-fg-3">
              <span className="tabular-nums" data-viewer-instances-rows-shown={rowsShown}>{`${countWords(rowsShown)} of ${countWords(count)} shown`}</span>
              <ActionButton size="small" onPressed={() => setIsAllShown((isAll) => !isAll)} data-viewer-instances-show-all="">
                {isAllShown ? "Show fewer" : count > MOST_ROWS ? `Show the first ${countWords(MOST_ROWS)}` : "Show all"}
              </ActionButton>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
