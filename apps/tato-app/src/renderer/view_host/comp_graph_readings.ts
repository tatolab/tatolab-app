// Each comp's graph and input values as the host serves them to its views: one
// reading per project, however many views watch it, kept only while one does and the window is shown.
// The graph is read as a view starts watching it, and again at once on each change the runtime
// pushes, and, for a project the runtime does not list loaded, which it pushes no change of, on each
// transaction the project's feed announces; one read at a time. A read that fails is made again after a
// pause that grows, the last graph staying shown until reads have failed for a while. A change of the value an input reads is applied to the values kept and
// reads nothing. What changes as a project plays, such as its nodes' times and its wires' counts, is not read here: `watchLivePerformance` tells it.

import { describeBackendRejection, type TatolabBackend } from "../backend/tatolab_backend";
import { CompInputValuesReadings } from "./comp_input_values_readings";
import type { ListedComp } from "../../shared/tatolab_backend_contract";
import type { StopWatching, CompGraphReading, CompInputValuesReading } from "./studio_view_contract";
import { jsonTextOf, type CompGraph } from "@tatolab/tato-app-view-sdk/studio_readings";
import { graphApartFromWhatItsNodesHold } from "@tatolab/tato-app-view-sdk/contents_of_nodes_held";
import { NodeContentsReadings } from "./node_contents_readings";

/** What the host reads a comp's graph through, and is told of its graph's changes by. */
type CompGraphBackend = Pick<TatolabBackend, "describeCompGraph" | "readNodeContents" | "followCompGraphChanges" | "stopFollowingCompGraphChanges" | "onCompGraphChanged" | "onProjectTransactionsChanged">;

/** Whether the runtime holds `listed` loaded, and so pushes each change of its graph: by its condition's load, or, from a runtime that lists no condition, while it runs. */
export function doesTheRuntimePushTheChangesOf(listed: ListedComp): boolean {
  return listed.condition === null ? listed.state === "running" : listed.condition.load === "loaded";
}

/** How long after a read that failed the graph is read again: as long as its reads have failed so far, between the shortest and the longest. */
const SHORTEST_PAUSE_BEFORE_READING_AGAIN_MS = 250;
const LONGEST_PAUSE_BEFORE_READING_AGAIN_MS = 8_000;

/** How long, and how many times in a row, a graph's reads fail before the graph read last gives way to why, as when no runtime answers. A read a busy runtime leaves unanswered takes seconds to fail, so the time alone would let one pass. */
const A_GRAPH_STAYS_SHOWN_WHILE_ITS_READS_FAIL_FOR_MS = 1_000;
const READS_FAILED_IN_A_ROW_BEFORE_A_GRAPH_GIVES_WAY = 3;

/** A reading every watcher is told of once there is one, then on each change. */
class LatestReadingWatchers<Reading> {
  private latestReading: Reading | null = null;
  private latestReadingJson: string | null = null;
  private readonly listeners = new Set<(reading: Reading) => void>();

  get watcherCount(): number {
    return this.listeners.size;
  }

  get latest(): Reading | null {
    return this.latestReading;
  }

  watch(listener: (reading: Reading) => void): () => void {
    this.listeners.add(listener);
    if (this.latestReading !== null) listener(this.latestReading);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Keep `reading` and tell every watcher; a reading equal to the last as JSON text, `comparedAs` where it is given, tells none. */
  publish(reading: Reading, comparedAs: unknown = reading): void {
    const readingJson = jsonTextOf(comparedAs);
    if (readingJson === this.latestReadingJson) return;
    this.latestReading = reading;
    this.latestReadingJson = readingJson;
    for (const listener of [...this.listeners]) listener(reading);
  }
}

/** What the host reads of one project. */
class OneCompsReadings {
  readonly graph = new LatestReadingWatchers<CompGraphReading>();
  readonly inputValues = new CompInputValuesReadings();
  private readonly nodeContents: NodeContentsReadings;
  /** The graph read last, without the rows of what its nodes hold; `null` before one lands and once it gave way to why none is read. */
  private graphReadLast: CompGraph | null = null;
  private isGraphReadInFlight = false;
  private isAnotherGraphReadWanted = false;
  private isFollowingTheGraphChanges = false;
  /** When the first of the reads failing in a row failed; `null` once one answers, and while nothing watches. */
  private readsFailingSinceMs: number | null = null;
  private readsFailedInARow = 0;
  private readAgainTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly comp: string,
    private readonly backend: CompGraphBackend,
  ) {
    this.nodeContents = new NodeContentsReadings(backend, () => this.publishTheGraphReadLast());
  }

  /** Read the graph and follow its pushed changes while `isWatched`. */
  setWatched(isWatched: boolean): void {
    if (isWatched === this.isFollowingTheGraphChanges) return;
    this.isFollowingTheGraphChanges = isWatched;
    if (isWatched) {
      this.readTheGraphAgain();
      void this.backend.followCompGraphChanges(this.comp).catch((rejection: unknown) => this.graph.publish({ kind: "not_read", because: describeBackendRejection(rejection) }));
      return;
    }
    this.isAnotherGraphReadWanted = false;
    clearTimeout(this.readAgainTimer);
    this.nodeContents.stop();
    this.readsFailingSinceMs = null;
    this.readsFailedInARow = 0;
    void this.backend.stopFollowingCompGraphChanges(this.comp).catch(() => undefined);
  }

  /** Read the graph again at once, or right after the read in flight, as the runtime pushed a change to it. */
  readTheGraphAgain(): void {
    if (!this.isFollowingTheGraphChanges) return;
    if (this.isGraphReadInFlight) {
      this.isAnotherGraphReadWanted = true;
      return;
    }
    clearTimeout(this.readAgainTimer);
    this.isGraphReadInFlight = true;
    void this.readTheGraph().finally(() => {
      this.isGraphReadInFlight = false;
      if (!this.isAnotherGraphReadWanted) return;
      this.isAnotherGraphReadWanted = false;
      this.readTheGraphAgain();
    });
  }

  /** Each reading's values reach the views before the graph does, so a node drawn from it shows its values at once. */
  private async readTheGraph(): Promise<void> {
    this.inputValues.readStarting();
    try {
      const graph = await this.backend.describeCompGraph(this.comp);
      this.inputValues.readLanded(graph);
      this.readsFailingSinceMs = null;
      this.readsFailedInARow = 0;
      this.graphReadLast = graph;
      this.nodeContents.graphLanded(graph);
      this.publishTheGraphReadLast();
    } catch (rejection) {
      this.inputValues.readLanded(null);
      if (this.isFollowingTheGraphChanges) this.noticeTheReadFailed(describeBackendRejection(rejection));
    }
  }

  /** Publish the graph read last with the rows read of what its nodes hold, which are compared by their revisions: a big scene's are tens of thousands. */
  private publishTheGraphReadLast(): void {
    if (this.graphReadLast === null) return;
    const graph = this.nodeContents.graphWithWhatIsRead(this.graphReadLast);
    const apart = graphApartFromWhatItsNodesHold(graph);
    this.graph.publish({ kind: "read", graph }, [apart.graph, [...apart.contents.keys()]]);
  }

  private noticeTheReadFailed(because: string): void {
    const nowMs = performance.now();
    this.readsFailingSinceMs ??= nowMs;
    this.readsFailedInARow += 1;
    const failingForMs = nowMs - this.readsFailingSinceMs;
    this.readAgainTimer = setTimeout(() => this.readTheGraphAgain(), Math.min(Math.max(failingForMs, SHORTEST_PAUSE_BEFORE_READING_AGAIN_MS), LONGEST_PAUSE_BEFORE_READING_AGAIN_MS));
    const hasFailedLongEnough = failingForMs >= A_GRAPH_STAYS_SHOWN_WHILE_ITS_READS_FAIL_FOR_MS && this.readsFailedInARow >= READS_FAILED_IN_A_ROW_BEFORE_A_GRAPH_GIVES_WAY;
    if (this.graph.latest?.kind === "read" && !hasFailedLongEnough) return;
    this.graphReadLast = null;
    this.graph.publish({ kind: "not_read", because });
  }
}

/** Every watched project's graph and input values, read through `backend`. */
export class CompGraphReadings {
  private readonly readingsByComp = new Map<string, OneCompsReadings>();
  private readonly compsWhoseChangesThePushesCarry = new Set<string>();
  private isReadingAllowed = true;

  constructor(private readonly backend: CompGraphBackend) {
    backend.onCompGraphChanged((comp, inputValueChange) => {
      const readings = this.readingsByComp.get(comp);
      if (inputValueChange === null) readings?.readTheGraphAgain();
      else readings?.inputValues.takeTheChange(inputValueChange);
    });
    backend.onProjectTransactionsChanged(() => {
      for (const [compId, readings] of this.readingsByComp) if (!this.compsWhoseChangesThePushesCarry.has(compId)) readings.readTheGraphAgain();
    });
  }

  /**
   * Take the projects the runtime lists now, from each status the window is shown: a watched project it has loaded or unloaded
   * since the last is read again, as its graph changes from the running one to the saved one or back.
   */
  takeTheCompsListed(comps: readonly ListedComp[] | null): void {
    const pushedBefore = new Set(this.compsWhoseChangesThePushesCarry);
    this.compsWhoseChangesThePushesCarry.clear();
    for (const listed of comps ?? []) if (doesTheRuntimePushTheChangesOf(listed)) this.compsWhoseChangesThePushesCarry.add(listed.comp);
    for (const [compId, readings] of this.readingsByComp) if (pushedBefore.has(compId) !== this.compsWhoseChangesThePushesCarry.has(compId)) readings.readTheGraphAgain();
  }

  /** Read only while the window is shown. */
  setReadingAllowed(isAllowed: boolean): void {
    this.isReadingAllowed = isAllowed;
    for (const readings of this.readingsByComp.values()) this.updateWhetherItIsRead(readings);
  }

  readonly watchCompGraph = (comp: string, listener: (reading: CompGraphReading) => void): StopWatching => {
    const readings = this.readingsOf(comp);
    return this.stopWatchingOnce(readings, readings.graph.watch(listener));
  };

  readonly watchCompInputValues = (comp: string, listener: (reading: CompInputValuesReading) => void): StopWatching => {
    const readings = this.readingsOf(comp);
    return this.stopWatchingOnce(readings, readings.inputValues.watch(listener));
  };

  private readingsOf(comp: string): OneCompsReadings {
    const knownReadings = this.readingsByComp.get(comp);
    if (knownReadings !== undefined) return knownReadings;
    const readings = new OneCompsReadings(comp, this.backend);
    this.readingsByComp.set(comp, readings);
    return readings;
  }

  /** The graph is read for the values' watchers as well, so the values follow the graph. */
  private updateWhetherItIsRead(readings: OneCompsReadings): void {
    readings.setWatched(this.isReadingAllowed && readings.graph.watcherCount + readings.inputValues.watcherCount > 0);
  }

  private stopWatchingOnce(readings: OneCompsReadings, stopTheListener: () => void): StopWatching {
    this.updateWhetherItIsRead(readings);
    let hasStopped = false;
    return () => {
      if (hasStopped) return;
      hasStopped = true;
      stopTheListener();
      this.updateWhetherItIsRead(readings);
    };
  }
}
