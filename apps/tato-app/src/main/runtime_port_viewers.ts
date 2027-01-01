// The Node visualizer's reads of any output port of any running node: one runtime viewer per port and display view
// however many windows show it, and one `/control/ws` connection for every viewer of the port's frames as written,
// another for every viewer through each display view while one is open, since the runtime holds one viewer of a port
// on a connection. Opening, closing and reopening a viewer run as Effects whose failures are typed, so each one is
// recovered from as it should be and shown in the viewer with its recovery: a port whose project does not run yet, a connection the runtime
// dropped and a reload that replaced the port's node are waited out and opened again; a port the viewer
// cannot read ends with a way to open it again. What each viewer reads of its port is `RuntimePortViewerReads`'s.

import type { ListedComp } from "@tatolab/tato-app-view-sdk/studio_readings";
import { Data, Deferred, Effect, Fiber } from "effect";
import type { BeatAsAPresenterFindsIt, PortViewerEvent, PortViewerPresentation, PortViewerRecovery, PortViewerTargetThroughADisplayView, TatolabStatus } from "../shared/tatolab_backend_contract.js";
import { fromResult, resultInWordsOf } from "./result_as_effect.js";
import { describeCaughtFailure, failedWith, type Result } from "./result.js";
import { RuntimePortViewerReads, type RuntimePortViewerReadsEnded, type WindowShowingPortViewers } from "./runtime_port_viewer_reads.js";
import { PortViewerDeliveryToItsWindow } from "./port_viewer_delivery_to_its_window.js";
import type { OpenedRuntimeViewer, RuntimeViewerConnection } from "./runtime_viewer_control_connection.js";
import type { RuntimeViewerChannelReaderOfTheAddon } from "./runtime_viewer_image_frame_import.js";
import type { TatolabAppLog } from "./tatolab_app_log.js";

export type { WindowShowingPortViewers } from "./runtime_port_viewer_reads.js";

/** No connection to the runtime opened for port viewers, in the words of why. */
export class PortViewerConnectionNotOpened extends Data.TaggedError("PortViewerConnectionNotOpened")<{ readonly words: string }> {}

/** The runtime did not open a viewer of the port, in its own words; `theRuntimeRefusedIt` when it was `open_viewer`'s own refusal rather than a call that went unanswered. */
export class PortViewerOpenRefused extends Data.TaggedError("PortViewerOpenRefused")<{ readonly words: string; readonly theRuntimeRefusedIt: boolean }> {}

/** The runtime opened a viewer of the port but this app cannot read it: the addon refused its channel, or its writes cannot be followed. */
export class PortViewerPortNotRead extends Data.TaggedError("PortViewerPortNotRead")<{ readonly words: string }> {}

/** Why a runtime viewer of a port did not open. */
export type PortViewerOpenFailure = PortViewerConnectionNotOpened | PortViewerOpenRefused | PortViewerPortNotRead;

/** What the port viewers reach: the runtime, the viewer addon, and the wait before a port opens again. */
export interface RuntimePortViewersSources {
  /** A connection to the runtime the port viewers are opened over. */
  openTheViewerConnection: Effect.Effect<RuntimeViewerConnection, PortViewerConnectionNotOpened>;
  /** The addon's reader of the channel `openedViewer` names, as the iceoryx2 node `viewerNodeName`; refused in the addon's words, or because this build carries no addon. */
  openAChannelReader(openedViewer: OpenedRuntimeViewer, viewerNodeName: string): Result<RuntimeViewerChannelReaderOfTheAddon, string>;
  /** The process that imports the frames, which `open_viewer` admits on macOS: the main process. */
  viewerProcessId: number;
  /** The wait before a port opens again: `PORT_VIEWER_REOPEN_AFTER_MS`. */
  waitBeforeReopening: Effect.Effect<void>;
  /** Whether a runtime answers and has listed its projects. */
  theRuntimeHasListedItsProjects(): boolean;
  /** The state the runtime's last listing gives the comp `comp` of the project in `projectFolder`, or `null` when it lists no such comp. */
  projectStateTheRuntimeListsNow(comp: string, projectFolder: string | null): string | null;
  /** The id of the open project in `projectFolder` that runs the comp `comp` as the runtime last listed it, or `null` when it lists no such comp. */
  projectIdTheRuntimeListsNow(comp: string, projectFolder: string | null): string | null;
  /** The time now, in milliseconds of a clock that never goes back. */
  monotonicNowMs(): number;
  tatolabAppLog: TatolabAppLog;
}

/** How long a port viewer waits, after its connection to the runtime closed or did not open, or its project was not yet running, before it opens the port again. */
export const PORT_VIEWER_REOPEN_AFTER_MS = 1_000;

/** A port a viewer shows, and the folder of the project whose node it is on: two open copies of a project hold nodes of the same ids. `null` when the window that asked names no project. */
type PortViewerTargetOfAProject = PortViewerTargetThroughADisplayView & { readonly project_folder: string | null };

/** One window's port viewer. */
interface PortViewerSubscription {
  target: PortViewerTargetOfAProject;
  windowShowingPortViewers: WindowShowingPortViewers;
  /** What the port viewer's events and frames go through on their way to its window. */
  deliveryToItsWindow: PortViewerDeliveryToItsWindow;
}

/** One runtime viewer held open, shared by every port viewer of its port, and the connection it was opened on. */
interface RuntimeViewerHeldOpen {
  openedViewer: OpenedRuntimeViewer;
  channelReader: RuntimeViewerChannelReaderOfTheAddon;
  reads: RuntimePortViewerReads;
  connection: RuntimeViewerConnection;
  /** The key of `connection` among the port viewers' connections, by `viewerConnectionKey`. */
  connectionKey: string;
}

/**
 * The listed states of a project whose nodes run once its load is done, so `open_viewer`'s refusal on it is waited out. A window shows
 * a project the runtime holds closed only until it is opened, as after the runtime starts, since its window closes with it.
 */
const PROJECT_STATES_A_PORT_VIEWER_WAITS_OUT: ReadonlySet<string> = new Set(["preparing", "closed"]);

/** Why a port waits when the runtime refuses it only because its project is not open yet. */
export const THE_PROJECT_IS_NOT_OPEN_YET_WORDS = "The project is not open yet, so its nodes do not run.";

/** The listed states of a project a load or a close is working on: its nodes, and the channels a runtime viewer held open on them, are being replaced. */
const COMP_STATES_WHILE_ITS_NODES_ARE_REPLACED: ReadonlySet<string> = new Set(["preparing", "closing"]);

/** Why no port viewer opens once the app began to quit. */
const THE_APP_IS_QUITTING = "the app is quitting";

/** How a port viewer recovers once its reads ended in each way. */
const RECOVERY_ONCE_THE_READS_ENDED: Record<RuntimePortViewerReadsEnded["kind"], PortViewerRecovery> = {
  the_node_stopped_writing: "shows_once_the_node_runs",
  the_frames_cannot_reach_a_window: "open_the_port_again",
};

/** Whether the runtime lists `listedComp` with a comp action working on it, which replaces its nodes. */
function aProjectActionReplacesTheNodesOf(listedComp: ListedComp): boolean {
  return listedComp.action !== null || COMP_STATES_WHILE_ITS_NODES_ARE_REPLACED.has(listedComp.state);
}

/** What a port viewer waits for before its first open is tried again: a runtime that answers, or its project, which `open_viewer` was refused on. */
type WhatAFirstOpenWaitsFor = "a_runtime_that_answers" | "its_project";

/** A port viewer event every port viewer of one port is told, without the id each gets it under. */
type EventToEveryPortViewerOfAPort = Extract<PortViewerEvent, { kind: "reopening" | "ended" }> extends infer Event ? (Event extends unknown ? Omit<Event, "port_viewer"> : never) : never;

/**
 * `open` run once for `key` however many ask for it while it runs, in a fiber of its own: a caller interrupted while it waits
 * stops waiting, and the opening goes on for the others. `afterSettled` runs once the opening is no longer in flight.
 */
function sharedWhileInFlight<K, A, E>(inFlight: Map<K, Deferred.Deferred<A, E>>, key: K, open: Effect.Effect<A, E>, afterSettled: Effect.Effect<void> = Effect.void): Effect.Effect<A, E> {
  return Effect.suspend(() => {
    const beingOpened = inFlight.get(key);
    if (beingOpened !== undefined) return Deferred.await(beingOpened);
    const opening = Deferred.makeUnsafe<A, E>();
    inFlight.set(key, opening);
    const openedAndShared = open.pipe(
      Effect.onExit((exit) =>
        Effect.suspend(() => {
          inFlight.delete(key);
          return Deferred.done(opening, exit).pipe(Effect.andThen(afterSettled));
        }),
      ),
    );
    return Effect.forkDetach(openedAndShared).pipe(Effect.andThen(Deferred.await(opening)));
  });
}

function portViewerTargetKey(target: PortViewerTargetOfAProject): string {
  return JSON.stringify([target.project_folder, target.comp, target.node_id, target.port, viewerConnectionKey(target)]);
}

/** The key of the connection every viewer of a port's frames as written is opened on, held while the app runs. */
const AS_WRITTEN_CONNECTION_KEY = "as_written";

/** The connection a viewer of `target` is opened on: one for the port's frames as written, one for each display view. */
function viewerConnectionKey(target: PortViewerTargetOfAProject): string {
  return target.display_view === undefined ? AS_WRITTEN_CONNECTION_KEY : JSON.stringify([target.display_view.display, target.display_view.view]);
}

/** Every port viewer the app's windows hold, by the id each was opened under. */
export class RuntimePortViewers {
  private readonly subscriptionsByPortViewer = new Map<string, PortViewerSubscription>();
  private readonly runtimeViewersByTargetKey = new Map<string, RuntimeViewerHeldOpen>();
  private readonly openingsByTargetKey = new Map<string, Deferred.Deferred<RuntimeViewerHeldOpen, PortViewerOpenFailure>>();
  /** How many port viewers of each port are waiting for its runtime viewer to open, so it is not closed under them as one of its port viewers closes. */
  private readonly portViewersWaitingByTargetKey = new Map<string, number>();
  private readonly connectionOpenings = new Map<string, Deferred.Deferred<RuntimeViewerConnection, PortViewerConnectionNotOpened>>();
  private readonly reopeningsByTargetKey = new Map<string, Fiber.Fiber<void>>();
  private readonly projectsSeenWhileTheirNodesWereReplaced = new Set<string>();
  /** The keys of the ports asked for through each display view's connection, by `viewerConnectionKey`, forgotten as that connection closes. */
  private readonly targetKeysOfEachDisplayView = new Map<string, Set<string>>();
  /** The connections the runtime viewers are opened on, by `viewerConnectionKey`: the one as written held while the app runs, each display view's while a viewer through it is. */
  private readonly viewerConnections = new Map<string, RuntimeViewerConnection>();
  /** How many times each window's port viewers were closed with it, so one still opening as its window closes is let go once it opens. */
  private readonly closingsOfEachWindow = new WeakMap<WindowShowingPortViewers, number>();
  /** The windows off screen, whose port viewers are sent no picture. */
  private readonly windowsOffScreen = new WeakSet<WindowShowingPortViewers>();
  private hasQuit = false;
  private portViewersOpened = 0;

  constructor(private readonly sources: RuntimePortViewersSources) {}

  /** Open a port viewer of `target`, a node of the project in `projectFolder`, for `windowShowingPortViewers`, answering the id its events arrive under; refused in the runtime's or the addon's words. */
  openAPortViewer(target: PortViewerTargetThroughADisplayView, windowShowingPortViewers: WindowShowingPortViewers, projectFolder: string | null = null): Promise<Result<{ port_viewer: string }, string>> {
    return Effect.runPromise(resultInWordsOf(this.portViewerOpened({ ...target, project_folder: projectFolder }, windowShowingPortViewers)));
  }

  /** Close the port viewer `portViewer` that `windowShowingPortViewers` opened, and its runtime viewer once no window shows that port; one already closed, or another window's, is left as it is. */
  closeAPortViewer(portViewer: string, windowShowingPortViewers: WindowShowingPortViewers): void {
    if (this.subscriptionsByPortViewer.get(portViewer)?.windowShowingPortViewers !== windowShowingPortViewers) return;
    Effect.runFork(this.portViewerClosed(portViewer));
  }

  /** Send `windowShowingPortViewers` the picture waiting for its port viewer `portViewer`, if any, now that it has read the one before; a port viewer already closed, or another window's, is left as it is. */
  noticePicturePixelsTaken(portViewer: string, windowShowingPortViewers: WindowShowingPortViewers): void {
    const subscription = this.subscriptionsByPortViewer.get(portViewer);
    if (subscription?.windowShowingPortViewers === windowShowingPortViewers) subscription.deliveryToItsWindow.noticePicturePixelsTaken();
  }

  /** `windowShowingPortViewers` came on screen, which sends each of its port viewers the latest picture at once, or went off it, hidden or minimized, which sends them none. */
  noticeAWindowIsOnScreen(windowShowingPortViewers: WindowShowingPortViewers, isOnScreen: boolean): void {
    if (isOnScreen) this.windowsOffScreen.delete(windowShowingPortViewers);
    else this.windowsOffScreen.add(windowShowingPortViewers);
    const subscriptionsOfTheWindow = [...this.subscriptionsByPortViewer.values()].filter((subscription) => subscription.windowShowingPortViewers === windowShowingPortViewers);
    for (const subscription of subscriptionsOfTheWindow) subscription.deliveryToItsWindow.noticeTheWindowIsOnScreen(isOnScreen);
    if (!isOnScreen) return;
    for (const targetKey of new Set(subscriptionsOfTheWindow.map(({ target }) => portViewerTargetKey(target)))) this.runtimeViewersByTargetKey.get(targetKey)?.reads.noticeAWindowCameOnScreen();
  }

  /**
   * Tell the runtime the display refreshed while `windowShowingPortViewers`, whose contents Electron numbers `windowContentsId`,
   * showed the picture of its port viewer `presentation` names, answering whether such reports drive the project's beat. The window
   * is the presenter, whichever of its port viewers it reports through, as it has one clock and one count of refreshes. Refused
   * for a port viewer that window does not hold open now, and in the runtime's words.
   */
  reportAPresentation(presentation: PortViewerPresentation, windowShowingPortViewers: WindowShowingPortViewers, windowContentsId: number): Promise<Result<BeatAsAPresenterFindsIt, string>> {
    const subscription = this.subscriptionsByPortViewer.get(presentation.port_viewer);
    const heldOpen =
      subscription?.windowShowingPortViewers === windowShowingPortViewers ? this.runtimeViewersByTargetKey.get(portViewerTargetKey(subscription.target)) : undefined;
    if (heldOpen === undefined) return Promise.resolve(failedWith(`the window holds no port viewer \`${presentation.port_viewer}\` open`));
    return Effect.runPromise(
      resultInWordsOf(
        heldOpen.connection.reportPresentation({
          project_id: heldOpen.openedViewer.project_id,
          presenter: `tato-app-${this.sources.viewerProcessId}/window-${windowContentsId}`,
          sequence: presentation.sequence,
          presented_at_ns: presentation.presented_at_ns,
          sent_at_ns: presentation.sent_at_ns,
        }),
      ),
    );
  }

  /** Close every port viewer `windowShowingPortViewers` opened, as it closes. */
  closeThePortViewersOf(windowShowingPortViewers: WindowShowingPortViewers): void {
    this.closingsOfEachWindow.set(windowShowingPortViewers, (this.closingsOfEachWindow.get(windowShowingPortViewers) ?? 0) + 1);
    const portViewersOfTheWindow = [...this.subscriptionsByPortViewer].filter(([, subscription]) => subscription.windowShowingPortViewers === windowShowingPortViewers);
    Effect.runFork(Effect.forEach(portViewersOfTheWindow, ([portViewer]) => this.portViewerClosed(portViewer), { discard: true }));
  }

  /** Close the connections the port viewers share as the app quits, which closes every runtime viewer opened on them, then let go of what this app held of them; a connection still opening is closed once it opens. */
  closeEveryPortViewer(): void {
    this.hasQuit = true;
    const connections = [...this.viewerConnections.values()];
    this.viewerConnections.clear();
    for (const subscription of this.subscriptionsByPortViewer.values()) subscription.deliveryToItsWindow.letGoOfTheImageFrameWaiting();
    this.subscriptionsByPortViewer.clear();
    Effect.runFork(
      Effect.forEach(connections, (connection) => connection.close, { discard: true }).pipe(
        Effect.andThen(Effect.suspend(() => Fiber.interruptAll(this.reopeningsByTargetKey.values()))),
        Effect.andThen(Effect.forEach([...this.runtimeViewersByTargetKey.keys()], (targetKey) => this.runtimeViewerClosed(targetKey), { discard: true })),
      ),
    );
  }

  /** Open again each runtime viewer of an open project the runtime listed with an action working on it and now lists without one, unless it is now closed. A reload replaced the node it read, whose new channel the viewer held open does not carry. */
  noticeStatus(status: Pick<TatolabStatus, "projects">): void {
    for (const listedComp of status.projects ?? []) {
      if (aProjectActionReplacesTheNodesOf(listedComp)) {
        this.projectsSeenWhileTheirNodesWereReplaced.add(listedComp.project_id);
      } else if (this.projectsSeenWhileTheirNodesWereReplaced.delete(listedComp.project_id) && listedComp.state !== "closed") {
        Effect.runFork(this.everyRuntimeViewerOfTheProjectReopened(listedComp.project_id));
      }
    }
  }

  private portViewerOpened(target: PortViewerTargetOfAProject, windowShowingPortViewers: WindowShowingPortViewers): Effect.Effect<{ port_viewer: string }, PortViewerOpenFailure> {
    return Effect.suspend(() => {
      const targetKey = portViewerTargetKey(target);
      const connectionKey = viewerConnectionKey(target);
      const closingsAsItOpened = this.closingsOfEachWindow.get(windowShowingPortViewers);
      const itsWindowClosed = () => this.closingsOfEachWindow.get(windowShowingPortViewers) !== closingsAsItOpened;
      if (connectionKey !== AS_WRITTEN_CONNECTION_KEY) {
        const targetKeysAskedFor = this.targetKeysOfEachDisplayView.get(connectionKey) ?? new Set<string>();
        this.targetKeysOfEachDisplayView.set(connectionKey, targetKeysAskedFor.add(targetKey));
      }
      this.portViewersWaitingByTargetKey.set(targetKey, (this.portViewersWaitingByTargetKey.get(targetKey) ?? 0) + 1);
      return this.runtimeViewerOf(target).pipe(
        Effect.as<WhatAFirstOpenWaitsFor | null>(null),
        Effect.catchTags({
          PortViewerOpenRefused: (refusal) => (this.isTheProjectNotYetRunning(target, refusal) ? Effect.succeed<WhatAFirstOpenWaitsFor>("its_project") : Effect.fail(refusal)),
          PortViewerConnectionNotOpened: (notOpened) => (this.hasQuit ? Effect.fail(notOpened) : Effect.succeed<WhatAFirstOpenWaitsFor>("a_runtime_that_answers")),
        }),
        Effect.flatMap((waitsFor) =>
          Effect.suspend(() => {
            this.portViewersOpened += 1;
            const portViewer = `port-viewer-${this.portViewersOpened}`;
            if (itsWindowClosed()) return Effect.succeed({ port_viewer: portViewer });
            this.subscriptionsByPortViewer.set(portViewer, { target, windowShowingPortViewers, deliveryToItsWindow: new PortViewerDeliveryToItsWindow(windowShowingPortViewers, !this.windowsOffScreen.has(windowShowingPortViewers)) });
            this.runtimeViewersByTargetKey.get(targetKey)?.reads.noticeAWindowCameOnScreen();
            return (waitsFor === null ? Effect.void : this.reopenAfterAWait(targetKey, connectionKey, waitsFor)).pipe(Effect.as({ port_viewer: portViewer }));
          }),
        ),
        Effect.ensuring(
          Effect.sync(() => {
            const stillWaiting = (this.portViewersWaitingByTargetKey.get(targetKey) ?? 1) - 1;
            if (stillWaiting === 0) this.portViewersWaitingByTargetKey.delete(targetKey);
            else this.portViewersWaitingByTargetKey.set(targetKey, stillWaiting);
          }).pipe(
            Effect.andThen(Effect.suspend(() => (itsWindowClosed() && !this.isThePortShown(targetKey) ? this.runtimeViewerClosed(targetKey) : Effect.void))),
            Effect.andThen(this.idleDisplayViewConnectionClosed(connectionKey)),
          ),
        ),
      );
    });
  }

  private portViewerClosed(portViewer: string): Effect.Effect<void> {
    return Effect.suspend(() => {
      const subscription = this.subscriptionsByPortViewer.get(portViewer);
      if (subscription === undefined) return Effect.void;
      this.subscriptionsByPortViewer.delete(portViewer);
      subscription.deliveryToItsWindow.letGoOfTheImageFrameWaiting();
      const targetKey = portViewerTargetKey(subscription.target);
      if (this.isThePortShown(targetKey)) return Effect.void;
      // A port reopening holds no runtime viewer, so its display view's connection is let go here as well as when a held one closes.
      return Effect.all([this.stopReopening(targetKey), this.runtimeViewerClosed(targetKey), this.idleDisplayViewConnectionClosed(viewerConnectionKey(subscription.target))], { discard: true });
    });
  }

  private isTheProjectNotYetRunning(target: PortViewerTargetOfAProject, refusal: PortViewerOpenRefused): boolean {
    if (!refusal.theRuntimeRefusedIt) return false;
    const listedState = this.sources.projectStateTheRuntimeListsNow(target.comp, target.project_folder);
    return listedState === null ? !this.sources.theRuntimeHasListedItsProjects() : PROJECT_STATES_A_PORT_VIEWER_WAITS_OUT.has(listedState);
  }

  private whyThePortWaits(target: PortViewerTargetOfAProject, failure: PortViewerConnectionNotOpened | PortViewerOpenRefused): string {
    return failure._tag === "PortViewerOpenRefused" && this.isTheProjectNotYetRunning(target, failure) ? THE_PROJECT_IS_NOT_OPEN_YET_WORDS : failure.words;
  }

  /** Whether a port viewer shows the port `targetKey` names, or waits for its runtime viewer to open. */
  private isThePortShown(targetKey: string): boolean {
    return this.portViewersWaitingByTargetKey.has(targetKey) || this.subscriptionsOf(targetKey).length > 0;
  }

  private subscriptionsOf(targetKey: string): [string, PortViewerSubscription][] {
    return [...this.subscriptionsByPortViewer].filter(([, subscription]) => portViewerTargetKey(subscription.target) === targetKey);
  }

  private tellEveryPortViewerOf(targetKey: string, event: EventToEveryPortViewerOfAPort): void {
    for (const [portViewer, subscription] of this.subscriptionsOf(targetKey)) subscription.deliveryToItsWindow.sendTheWindowAPortViewerEvent({ port_viewer: portViewer, ...event });
  }

  /** The connection the port viewers under `connectionKey` share, opened once however many ask for it at a time. */
  private theViewerConnection(connectionKey: string): Effect.Effect<RuntimeViewerConnection, PortViewerConnectionNotOpened> {
    return Effect.suspend(() => {
      if (this.hasQuit) return Effect.fail(new PortViewerConnectionNotOpened({ words: THE_APP_IS_QUITTING }));
      const held = this.viewerConnections.get(connectionKey);
      const opened = sharedWhileInFlight(this.connectionOpenings, connectionKey, this.sources.openTheViewerConnection.pipe(Effect.tap((connection) => this.connectionHeld(connectionKey, connection))));
      return held === undefined ? opened : Effect.flatMap(held.isOpen, (isOpen) => (isOpen ? Effect.succeed(held) : opened));
    });
  }

  /** Hold `connection` for the port viewers under `connectionKey`, a connection the runtime drops reopening every viewer it held; one that opened as the app quit is closed. */
  private connectionHeld(connectionKey: string, connection: RuntimeViewerConnection): Effect.Effect<void, PortViewerConnectionNotOpened> {
    return Effect.suspend(() => {
      if (this.hasQuit) return connection.close.pipe(Effect.andThen(Effect.fail(new PortViewerConnectionNotOpened({ words: THE_APP_IS_QUITTING }))));
      this.viewerConnections.set(connectionKey, connection);
      return Effect.asVoid(Effect.forkDetach(Effect.flatMap(connection.whyItClosed, (whyItClosed) => this.everyRuntimeViewerReopenedAfter(connectionKey, connection, whyItClosed))));
    });
  }

  /** The runtime viewer of `target`'s port, held open already, being opened, or opened now; one that opened once no port viewer shows the port any more is closed again. */
  private runtimeViewerOf(target: PortViewerTargetOfAProject): Effect.Effect<RuntimeViewerHeldOpen, PortViewerOpenFailure> {
    return Effect.suspend(() => {
      const targetKey = portViewerTargetKey(target);
      const heldOpen = this.runtimeViewersByTargetKey.get(targetKey);
      if (heldOpen !== undefined) return Effect.succeed(heldOpen);
      return sharedWhileInFlight(
        this.openingsByTargetKey,
        targetKey,
        this.runtimeViewerOpened(target, targetKey).pipe(Effect.tap(() => (this.isThePortShown(targetKey) ? Effect.void : this.runtimeViewerClosed(targetKey)))),
        // Checked once the opening is no longer in flight, as the last port viewer through a display view may close while it runs.
        this.idleDisplayViewConnectionClosed(viewerConnectionKey(target)),
      );
    });
  }

  /** A runtime viewer of `target`'s port opened, its channel read and its writes followed; whatever opened before a step that failed is closed again. */
  private runtimeViewerOpened(target: PortViewerTargetOfAProject, targetKey: string): Effect.Effect<RuntimeViewerHeldOpen, PortViewerOpenFailure> {
    const { sources } = this;
    return Effect.gen({ self: this }, function* () {
      const connection = yield* this.theViewerConnection(viewerConnectionKey(target));
      const { project_folder: projectFolder, ...portShown } = target;
      const openedViewer = yield* connection
        .openViewer({ ...portShown, project_id: sources.projectIdTheRuntimeListsNow(target.comp, projectFolder) ?? target.comp, viewer_process_id: sources.viewerProcessId })
        .pipe(Effect.mapError((failure) => new PortViewerOpenRefused({ words: failure.words, theRuntimeRefusedIt: failure.theRuntimeRefusedIt })));
      const closeTheViewer = this.viewerClosedOn(connection, openedViewer.viewer);
      const runForkHere = Effect.runForkWith(yield* Effect.context<never>());
      const channelReader = yield* fromResult(sources.openAChannelReader(openedViewer, `tato-studio-viewer-${sources.viewerProcessId}`), (words) => new PortViewerPortNotRead({ words })).pipe(
        Effect.tapError(() => closeTheViewer),
      );
      const reads = new RuntimePortViewerReads({
        openedViewer,
        channelReader,
        windowsShowingThePort: () => this.subscriptionsOf(targetKey).map(([portViewer, subscription]) => [portViewer, subscription.deliveryToItsWindow] as const),
        isEveryWindowShowingThePortOffScreen: () => {
          const subscriptions = this.subscriptionsOf(targetKey);
          return subscriptions.length > 0 && subscriptions.every(([, subscription]) => this.windowsOffScreen.has(subscription.windowShowingPortViewers));
        },
        letGoOfThePicturesWaiting: () => {
          for (const [, subscription] of this.subscriptionsOf(targetKey)) subscription.deliveryToItsWindow.letGoOfThePictureWaiting();
        },
        whenTheReadsEnd: (ended) => runForkHere(this.everyPortViewerEnded(targetKey, heldOpen, ended)),
        monotonicNowMs: () => sources.monotonicNowMs(),
        tatolabAppLog: sources.tatolabAppLog,
      });
      const heldOpen: RuntimeViewerHeldOpen = { openedViewer, channelReader, reads, connection, connectionKey: viewerConnectionKey(target) };
      this.runtimeViewersByTargetKey.set(targetKey, heldOpen);
      yield* Effect.try({
        try: () => reads.followWrites(),
        catch: (followRefusal) => new PortViewerPortNotRead({ words: `the viewer could not follow the port's writes: ${describeCaughtFailure(followRefusal)}` }),
      }).pipe(Effect.tapError(() => this.runtimeViewerClosed(targetKey)));
      sources.tatolabAppLog.info("opened a runtime viewer", { viewer: openedViewer.viewer });
      return heldOpen;
    });
  }

  /** Close the viewer `viewer` on `connection` while it is open, a refusal logged: a connection that closed took its viewers with it. */
  private viewerClosedOn(connection: RuntimeViewerConnection, viewer: string): Effect.Effect<void> {
    return Effect.flatMap(connection.isOpen, (isOpen) =>
      isOpen
        ? connection.closeViewer(viewer).pipe(
            Effect.catch((refusal) => Effect.sync(() => this.sources.tatolabAppLog.debug("a runtime viewer did not close", { viewer, failure: refusal.words }))),
            Effect.asVoid,
          )
        : Effect.void,
    );
  }

  /** Stop the reads of the runtime viewer of the port `targetKey` names and close it, its channel reader at once and the viewer on its connection. */
  private runtimeViewerClosed(targetKey: string): Effect.Effect<void> {
    return Effect.suspend(() => {
      const heldOpen = this.runtimeViewersByTargetKey.get(targetKey);
      if (heldOpen === undefined) return Effect.void;
      this.runtimeViewersByTargetKey.delete(targetKey);
      heldOpen.reads.stop();
      for (const [, subscription] of this.subscriptionsOf(targetKey)) subscription.deliveryToItsWindow.letGoOfTheImageFrameWaiting();
      heldOpen.channelReader.close();
      return this.viewerClosedOn(heldOpen.connection, heldOpen.openedViewer.viewer).pipe(Effect.andThen(this.idleDisplayViewConnectionClosed(heldOpen.connectionKey)));
    });
  }

  /** Close the connection under `connectionKey` once it is a display view's that no runtime viewer is held open, opening, waited for or reopening on, as after its last viewer closed or an open on it was refused. */
  private idleDisplayViewConnectionClosed(connectionKey: string): Effect.Effect<void> {
    return Effect.suspend(() => {
      if (connectionKey === AS_WRITTEN_CONNECTION_KEY) return Effect.void;
      if ([...this.runtimeViewersByTargetKey.values()].some((heldOpen) => heldOpen.connectionKey === connectionKey)) return Effect.void;
      const targetKeysAskedFor = this.targetKeysOfEachDisplayView.get(connectionKey) ?? new Set<string>();
      const isStillAskedFor = (targetKey: string): boolean => this.openingsByTargetKey.has(targetKey) || this.portViewersWaitingByTargetKey.has(targetKey) || this.reopeningsByTargetKey.has(targetKey);
      if ([...targetKeysAskedFor].some(isStillAskedFor)) return Effect.void;
      // Nothing asks through this display view any more: its ports are forgotten whether or not its connection is still held.
      this.targetKeysOfEachDisplayView.delete(connectionKey);
      const connection = this.viewerConnections.get(connectionKey);
      if (connection === undefined) return Effect.void;
      this.viewerConnections.delete(connectionKey);
      return connection.close;
    });
  }

  /** End every port viewer of the port `targetKey` names because its reads ended, saying how it recovers. */
  private everyPortViewerEnded(targetKey: string, heldOpen: RuntimeViewerHeldOpen, ended: RuntimePortViewerReadsEnded): Effect.Effect<void> {
    return Effect.suspend(() => {
      if (this.runtimeViewersByTargetKey.get(targetKey) !== heldOpen) return Effect.void;
      this.sources.tatolabAppLog.info("a runtime viewer's reads ended", { viewer: heldOpen.openedViewer.viewer, because: ended.words });
      return this.stopReopening(targetKey).pipe(Effect.andThen(this.everyPortViewerOfThePortEnded(targetKey, ended.words, RECOVERY_ONCE_THE_READS_ENDED[ended.kind])));
    });
  }

  /** Tell every port viewer of the port `targetKey` names that it ended `because`, and how it recovers, and close its runtime viewer. */
  private everyPortViewerOfThePortEnded(targetKey: string, because: string, recovery: PortViewerRecovery): Effect.Effect<void> {
    return Effect.suspend(() => {
      this.tellEveryPortViewerOf(targetKey, { kind: "ended", because, recovery });
      for (const [portViewer] of this.subscriptionsOf(targetKey)) this.subscriptionsByPortViewer.delete(portViewer);
      return this.runtimeViewerClosed(targetKey);
    });
  }

  /** Close the runtime viewer of the port `targetKey` names, tell its port viewers it is reopening `because`, and open it again after a wait. */
  private runtimeViewerReopenedBecause(targetKey: string, connectionKey: string, because: string): Effect.Effect<void> {
    return this.runtimeViewerClosed(targetKey).pipe(
      Effect.andThen(Effect.sync(() => this.tellEveryPortViewerOf(targetKey, { kind: "reopening", because }))),
      Effect.andThen(this.reopenAfterAWait(targetKey, connectionKey)),
    );
  }

  private everyRuntimeViewerOfTheProjectReopened(projectId: string): Effect.Effect<void> {
    return Effect.suspend(() =>
      Effect.forEach(
        [...this.runtimeViewersByTargetKey].filter(([, heldOpen]) => heldOpen.openedViewer.project_id === projectId),
        ([targetKey, heldOpen]) => this.runtimeViewerReopenedBecause(targetKey, heldOpen.connectionKey, `${heldOpen.openedViewer.node_name} › ${heldOpen.openedViewer.port} was replaced as its project loaded again.`),
        { discard: true },
      ),
    );
  }

  private everyRuntimeViewerReopenedAfter(connectionKey: string, closedConnection: RuntimeViewerConnection, whyItClosed: string): Effect.Effect<void> {
    return Effect.suspend(() => {
      if (this.viewerConnections.get(connectionKey) !== closedConnection) return Effect.void;
      this.viewerConnections.delete(connectionKey);
      return Effect.forEach(
        [...this.runtimeViewersByTargetKey].filter(([, heldOpen]) => heldOpen.connection === closedConnection),
        ([targetKey, heldOpen]) => this.runtimeViewerReopenedBecause(targetKey, heldOpen.connectionKey, whyItClosed),
        { discard: true },
      );
    });
  }

  /**
   * Open the port `targetKey` names again after a wait, and again after each wait that follows a failure the port viewers wait out, while a window shows it; one reopening per port. A first open that waited for a
   * runtime ends its port viewers when the runtime that answers refuses it as a first open is refused.
   */
  private reopenAfterAWait(targetKey: string, connectionKey: string, waitsFor: WhatAFirstOpenWaitsFor = "its_project"): Effect.Effect<void> {
    return Effect.suspend(() => {
      if (this.reopeningsByTargetKey.has(targetKey)) return Effect.void;
      // Once done, ended or stopped, the port's display view's connection is let go when nothing else holds it.
      const forgottenOnceDone = Effect.withFiber((reopening) =>
        Effect.sync(() => {
          if (this.reopeningsByTargetKey.get(targetKey) === reopening) this.reopeningsByTargetKey.delete(targetKey);
        }),
      ).pipe(Effect.andThen(this.idleDisplayViewConnectionClosed(connectionKey)));
      // Started at once, so it is waiting by the time the port viewer that asked for it opens; one done already is not kept.
      return Effect.forkDetach(this.reopenedAfterEachWait(targetKey, waitsFor).pipe(Effect.ensuring(forgottenOnceDone)), { startImmediately: true }).pipe(
        Effect.map((reopening) => {
          if (reopening.pollUnsafe() === undefined) this.reopeningsByTargetKey.set(targetKey, reopening);
        }),
      );
    });
  }

  private reopenedAfterEachWait(targetKey: string, waitsFor: WhatAFirstOpenWaitsFor): Effect.Effect<void> {
    let waitsForARuntime = waitsFor === "a_runtime_that_answers";
    const reopenedOnce: Effect.Effect<boolean> = Effect.gen({ self: this }, function* () {
      yield* this.sources.waitBeforeReopening;
      const [firstSubscription] = this.subscriptionsOf(targetKey);
      if (firstSubscription === undefined || this.runtimeViewersByTargetKey.has(targetKey)) return true;
      const { target } = firstSubscription[1];
      return yield* this.runtimeViewerOf(target).pipe(
        Effect.as(true),
        Effect.tapErrorTag("PortViewerOpenRefused", (refusal) =>
          Effect.suspend(() => {
            if (!waitsForARuntime || !refusal.theRuntimeRefusedIt) return Effect.void;
            if (!this.isTheProjectNotYetRunning(target, refusal)) return Effect.fail(new PortViewerPortNotRead({ words: refusal.words }));
            if (this.sources.theRuntimeHasListedItsProjects()) waitsForARuntime = false;
            return Effect.void;
          }),
        ),
        Effect.catchTag("PortViewerPortNotRead", (notRead) => this.everyPortViewerOfThePortEnded(targetKey, notRead.words, "open_the_port_again").pipe(Effect.as(true))),
        Effect.catch((failure) => Effect.sync(() => this.tellEveryPortViewerOf(targetKey, { kind: "reopening", because: this.whyThePortWaits(target, failure) })).pipe(Effect.as(false))),
        Effect.catchDefect((defect) => {
          const words = `reopening the port broke: ${describeCaughtFailure(defect)}`;
          this.sources.tatolabAppLog.error("a port viewer's reopening broke", { failure: words });
          return this.everyPortViewerOfThePortEnded(targetKey, words, "open_the_port_again").pipe(Effect.as(true));
        }),
      );
    });
    return Effect.repeat(reopenedOnce, { until: (isDone) => isDone }).pipe(Effect.asVoid);
  }

  private stopReopening(targetKey: string): Effect.Effect<void> {
    return Effect.suspend(() => {
      const reopening = this.reopeningsByTargetKey.get(targetKey);
      this.reopeningsByTargetKey.delete(targetKey);
      return reopening === undefined ? Effect.void : Fiber.interrupt(reopening);
    });
  }
}
