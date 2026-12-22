// Port viewers' connection to the runtime: one `/control/ws` connection opened over `RuntimeControl` in a scope of its
// own, because the runtime ties a viewer to the connection that opened it and closes every viewer a connection opened
// when it closes; and what `open_viewer`, `close_viewer` and
// `report_presentation` answer, read field for field.

import type { PinType } from "@tatolab/tato-app-view-sdk/pin_types";
import { Data, Deferred, Effect, Exit, Scope } from "effect";
import type { BeatAsAPresenterFindsIt, PortViewerDisplayView, PortViewerTargetThroughADisplayView } from "../shared/tatolab_backend_contract.js";
import { jsonObject, optionalObject, optionalText, requiredText, type JsonObjectOnTheWire } from "./json_on_the_wire.js";
import { describeCaughtFailure, failedWith, succeeded, type Result } from "./result.js";
import type { RuntimeControlFailure } from "./runtime_control_failures.js";
import {
  controlOperationOnTheConnectionReadWith,
  describeTheContractIssues,
  readControlContractValue,
  RuntimeControl,
  type ControlOperationParams,
  type ControlOperationResult,
} from "./tatolab_runtime_control_operation_call.js";

/** What `open_viewer` answers (`OpenViewerToolResult`): where the viewer's own process subscribes to read the port. */
export interface OpenedRuntimeViewer {
  /** The id `close_viewer` takes: `<project id>/<node_id>/<port>`. */
  viewer: string;
  /** The id of the open project the node runs in. */
  project_id: string;
  /** The node's id, as `graph` lists it. */
  node_id: string;
  /** The node's name: its label, not its identity. */
  node_name: string;
  port: string;
  /** The root of the iceoryx2 domain the port's channel lives in. */
  iceoryx2_domain_root: string;
  /** The iceoryx2 service whose reserved subscriber slot the viewer takes. */
  channel: string;
  /** The iceoryx2 event service the port's node notifies on each write to `channel`. */
  wake_service: string;
  /** The pin type the port carries, resolved, as `graph` serves it on the port; `null` for a port with none. */
  pin_type: PinType | null;
  /** Which of the port's messages the viewer reads: `every_message` for an Audio port, or one with no pin type whose messages are sample blocks, in order as far back as the channel holds them, `latest_message` for every other port. */
  viewer_reads: RuntimeViewerReads;
  /** The surface-sharing socket's path on Linux, its Mach service's name on macOS; `null` on macOS when the open named no `viewer_process_id`. */
  surface_share_address: string | null;
  /** The display view the viewer's frames are drawn through, as the open asked; `null` for a viewer of the port's frames as written. */
  display_view: DisplayViewOfARuntimeViewer | null;
}

/** The display view a runtime viewer's frames are drawn through, and the color space a frame drawn through it names; a frame naming none, or another display color space, was handed on unchanged. */
export interface DisplayViewOfARuntimeViewer extends PortViewerDisplayView {
  color_space: string;
}

/** Which of a port's messages a viewer reads, as `open_viewer` answers it. */
export type RuntimeViewerReads = "latest_message" | "every_message";

function isARuntimeViewerReads(wireValue: string): wireValue is RuntimeViewerReads {
  return wireValue === "latest_message" || wireValue === "every_message";
}

/** The output port of a running node a viewer reads, the display view it reads the port's frames through, if any, and the process that imports its Image frames. */
export type RuntimeViewerTarget = PortViewerTargetThroughADisplayView & {
  /** The id of the open project that runs the comp `project` names, which `open_viewer` names it by. */
  project_id: string;
  /** The pid of the process that imports the frames; the runtime's surface-sharing service on macOS admits only that process. */
  viewer_process_id: number;
};

/** An `open_viewer` result read field for field; unknown fields are ignored. */
export function openedRuntimeViewerFromTheOpenViewerToolResult(operationResult: unknown): Result<OpenedRuntimeViewer, string> {
  const toolResult = jsonObject(operationResult, "the open_viewer result");
  const openedViewer = toolResult.ok ? openedRuntimeViewerOnTheWire(toolResult.value) : toolResult;
  return openedViewer.ok ? openedViewer : failedWith(`the runtime's open_viewer result could not be read: ${openedViewer.failure}`);
}

function openedRuntimeViewerOnTheWire(toolResult: JsonObjectOnTheWire): Result<OpenedRuntimeViewer, string> {
  const viewer = requiredText(toolResult, "viewer");
  if (!viewer.ok) return viewer;
  const projectId = requiredText(toolResult, "project_id");
  if (!projectId.ok) return projectId;
  const nodeId = requiredText(toolResult, "node_id");
  if (!nodeId.ok) return nodeId;
  const nodeName = requiredText(toolResult, "node_name");
  if (!nodeName.ok) return nodeName;
  const port = requiredText(toolResult, "port");
  if (!port.ok) return port;
  const iceoryx2DomainRoot = requiredText(toolResult, "iceoryx2_domain_root");
  if (!iceoryx2DomainRoot.ok) return iceoryx2DomainRoot;
  const channel = requiredText(toolResult, "channel");
  if (!channel.ok) return channel;
  const wakeService = requiredText(toolResult, "wake_service");
  if (!wakeService.ok) return wakeService;
  const viewerReads = requiredText(toolResult, "viewer_reads");
  if (!viewerReads.ok) return viewerReads;
  if (!isARuntimeViewerReads(viewerReads.value)) return failedWith(`its viewer_reads is ${JSON.stringify(viewerReads.value)}, not latest_message or every_message`);
  const surfaceShareAddress = optionalText(toolResult, "surface_share_address");
  if (!surfaceShareAddress.ok) return surfaceShareAddress;
  const pinType = pinTypeOfTheViewedPort(toolResult["pin_type"]);
  if (!pinType.ok) return pinType;
  const displayView = displayViewOfTheViewer(toolResult);
  if (!displayView.ok) return displayView;
  return succeeded({
    viewer: viewer.value,
    project_id: projectId.value,
    node_id: nodeId.value,
    node_name: nodeName.value,
    port: port.value,
    iceoryx2_domain_root: iceoryx2DomainRoot.value,
    channel: channel.value,
    wake_service: wakeService.value,
    pin_type: pinType.value,
    viewer_reads: viewerReads.value,
    surface_share_address: surfaceShareAddress.value,
    display_view: displayView.value,
  });
}

/** The `display_view` an `open_viewer` result answers; `null` when it answers none. */
function displayViewOfTheViewer(toolResult: JsonObjectOnTheWire): Result<DisplayViewOfARuntimeViewer | null, string> {
  const displayViewOnTheWire = optionalObject(toolResult, "display_view");
  if (!displayViewOnTheWire.ok) return displayViewOnTheWire;
  const displayViewObject = displayViewOnTheWire.value;
  if (displayViewObject === null) return succeeded(null);
  const displayViewText = (key: string): Result<string, string> => {
    const text = requiredText(displayViewObject, key);
    return text.ok ? text : failedWith(`its display_view ${text.failure}`);
  };
  const display = displayViewText("display");
  if (!display.ok) return display;
  const view = displayViewText("view");
  if (!view.ok) return view;
  const colorSpace = displayViewText("color_space");
  if (!colorSpace.ok) return colorSpace;
  return succeeded({ display: display.value, view: view.value, color_space: colorSpace.value });
}

/** The `pin_type` an `open_viewer` result answers, read by the contract's client as its `PinType`; `null` when it answers none. */
function pinTypeOfTheViewedPort(pinTypeOnTheWire: unknown): Result<PinType | null, string> {
  if (pinTypeOnTheWire === undefined || pinTypeOnTheWire === null) return succeeded(null);
  const pinType = readControlContractValue("PinType", pinTypeOnTheWire);
  return pinType.read ? succeeded(pinType.value) : failedWith(`its pin_type is not a pin type: ${describeTheContractIssues(pinType.issues, "pin_type")}`);
}

/** A `close_viewer` result's `viewer`, the id of the viewer it closed. */
export function closedViewerFromTheCloseViewerToolResult(operationResult: unknown): Result<string, string> {
  const toolResult = jsonObject(operationResult, "the close_viewer result");
  const viewer = toolResult.ok ? requiredText(toolResult.value, "viewer") : toolResult;
  return viewer.ok ? viewer : failedWith(`the runtime's close_viewer result could not be read: ${viewer.failure}`);
}

/** Why a call over the port viewers' connection came back without an answer, in words, and whether it was the operation's own refusal. */
export class RuntimeViewerCallFailed extends Data.TaggedError("RuntimeViewerCallFailed")<{ readonly words: string; readonly theRuntimeRefusedIt: boolean }> {}

/** One `/control/ws` connection port viewers are opened over, held open while any of them is. */
export interface RuntimeViewerConnection {
  /** Open a viewer of `target`'s output port, held open until `closeViewer` or this connection closes; refused in the runtime's own words. */
  readonly openViewer: (target: RuntimeViewerTarget) => Effect.Effect<OpenedRuntimeViewer, RuntimeViewerCallFailed>;
  /** Close the viewer `viewer` this connection opened, answering the id the runtime closed; refused in the runtime's own words. */
  readonly closeViewer: (viewer: string) => Effect.Effect<string, RuntimeViewerCallFailed>;
  /** Tell the project `project_id` names that `presenter` showed its picture, answering whether such reports drive its beat; refused in the runtime's own words. */
  readonly reportPresentation: (presentation: ControlOperationParams<"report_presentation">) => Effect.Effect<BeatAsAPresenterFindsIt, RuntimeViewerCallFailed>;
  /** Why the connection closed, from either end, once it has. */
  readonly whyItClosed: Effect.Effect<string>;
  /** Whether the connection is still open. */
  readonly isOpen: Effect.Effect<boolean>;
  /** Close the connection, which closes every viewer it opened. */
  readonly close: Effect.Effect<void>;
}

/** Why the connection closed when the app closed it, or the scope it was opened in closed. */
const CLOSED_BY_THE_APP = "the port viewers' /control/ws connection was closed";

/**
 * A connection port viewers are opened over, opened with `RuntimeControl.connect` in a scope of its own forked from
 * `outerScope`: closed by `close`, by the runtime, or as `outerScope` closes. Its calls run on the services this effect runs
 * on, so a call that breaks is logged through their logger.
 */
export function runtimeViewerConnectionOpenedIn(outerScope: Scope.Scope): Effect.Effect<RuntimeViewerConnection, RuntimeControlFailure, RuntimeControl> {
  return Effect.gen(function* () {
    const runtimeControl = yield* RuntimeControl;
    const connectionScope = yield* Scope.fork(outerScope);
    const connection = yield* runtimeControl.connect.pipe(
      Scope.provide(connectionScope),
      Effect.onError(() => Scope.close(connectionScope, Exit.void)),
    );
    const services = yield* Effect.context<never>();
    const closed = Deferred.makeUnsafe<string>();
    yield* Scope.addFinalizer(connectionScope, Deferred.succeed(closed, CLOSED_BY_THE_APP));
    /** Mark the connection closed `because`, and close its scope; detached, as closing the scope interrupts a fiber that runs in it. */
    const closedBecause = (because: string): Effect.Effect<void> =>
      Deferred.succeed(closed, because).pipe(Effect.andThen(Effect.forkDetach(Scope.close(connectionScope, Exit.void))), Effect.asVoid);
    yield* connection.closedByTheRuntime.pipe(Effect.flatMap(closedBecause), Effect.forkIn(connectionScope));

    /** `method`'s answer read with `readTheAnswer`: a failure in its words, a call that breaks logged and failed as one. */
    const answerOf = <Method extends "open_viewer" | "close_viewer" | "report_presentation", Value>(
      method: Method,
      params: ControlOperationParams<Method>,
      readTheAnswer: (answered: ControlOperationResult<Method>) => Result<Value, string>,
    ): Effect.Effect<Value, RuntimeViewerCallFailed> =>
      controlOperationOnTheConnectionReadWith(connection, method, params, readTheAnswer).pipe(
        Effect.mapError((failure) => new RuntimeViewerCallFailed({ words: failure.words, theRuntimeRefusedIt: failure._tag === "RuntimeRefused" && failure.byTheOperation })),
        Effect.catchDefect((defect) =>
          Effect.logError(`a port viewer's ${method} broke`, defect).pipe(Effect.andThen(Effect.fail(new RuntimeViewerCallFailed({ words: `\`${method}\` broke: ${describeCaughtFailure(defect)}`, theRuntimeRefusedIt: false })))),
        ),
        Effect.provideContext(services),
      );

    return {
      openViewer: (target) =>
        answerOf(
          "open_viewer",
          {
            project_id: target.project_id,
            node_id: target.node_id,
            port: target.port,
            viewer_process_id: target.viewer_process_id,
            ...(target.display_view === undefined ? {} : { display_view: target.display_view }),
          },
          openedRuntimeViewerFromTheOpenViewerToolResult,
        ),
      closeViewer: (viewer) => answerOf("close_viewer", { viewer }, closedViewerFromTheCloseViewerToolResult),
      reportPresentation: (presentation) => answerOf("report_presentation", presentation, (answered) => succeeded(answered.beat)),
      whyItClosed: Deferred.await(closed),
      isOpen: Effect.map(Deferred.isDone(closed), (isDone) => !isDone),
      close: closedBecause(CLOSED_BY_THE_APP),
    };
  });
}
