import type { StopWatching, TatoAppViewConnection, ViewAskDone } from "@tatolab/tato-app-view-sdk";
import { LatestPortViewerPictureDrawnEachAnimationFrame, newGestureIdempotencyKey } from "@tatolab/tato-app-view-sdk";
import { FieldMenu, MenuSingleChoiceGroup } from "@tatolab/tato-app-view-sdk/design_system/menus";
import { PortPlaceholder } from "@tatolab/tato-app-view-sdk/design_system/port_placeholder";
import { ToggleIconButton } from "@tatolab/tato-app-view-sdk/design_system/toggle_icon_button";
import { useViewReading, useViewReadingSoFar } from "@tatolab/tato-app-view-sdk/design_system/view_readings";
import type { GraphAddress } from "@tatolab/tato-app-view-sdk/pin_model/node_inputs";
import type { ProjectGraphTransactionApplying, StreamGraph, StreamGraphNode, StreamGraphReading, StreamTabAddress } from "@tatolab/tato-app-view-sdk/studio_readings";
import { Move3d, MousePointer2, Rotate3d, Scale3d, TriangleAlert, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { primPropertyEdit } from "../properties/prim_properties_listed";
import { HELD_AFTER_THE_COMMIT_MS } from "../properties/prim_property_value_source";
import { CoreViewFrame } from "../shared/core_view_page";
import { nodeTitle } from "../shared/node_words";
import { RefusalOfTheLatestAskBar, useRefusalOfTheLatestAsk } from "../shared/refusal_of_the_latest_ask";
import { isTypingIn } from "../shared/is_typing";
import { streamPreparingWords } from "../shared/stream_preparing_words";
import { EditorViewInputsSender } from "./editor_view_inputs_sender";
import {
  editorViewReportedBy,
  fieldOfViewDegreesOf,
  isOnTheView,
  pointUnderThePointer,
  sizeOfThePrimShown,
  type EditorViewReported,
  type PointInTheView,
} from "./editor_view_report";
import { FIRST_ORBIT_CAMERA, framedOn, orbitCameraTransform, orbited, panned, zoomed, type OrbitCamera } from "./orbit_camera";
import { gizmoDragBegun, gizmoDragMovedTo, gizmoHandlesDrawn, hasTheDragChangedThePose, poseEditOfTheDrag, primPoseOf, type GizmoAxis, type GizmoDrag, type GizmoHandleDrawn, type GizmoPlacement, type GizmoTool, type PrimPose, type SceneTool } from "./scene_gizmo";
import { EDITOR_VIEW_INPUTS, EDITOR_VIEW_OUTPUT, modelOfThePrim, sceneChainInto, sceneViewSubjectOf, selectedPathOf, type ObjectOfAModel, type SceneViewSubject } from "./scene_view_subject";
import { holdsAModelWhosePartMayBeMissing, missingObjectOfTheModel, type MissingObjectOfAModel } from "./missing_object_of_a_model";
import { useAssetsOfTheProject } from "../shared/use_assets_of_the_project";

/** Each tool of the toolbar, in its order, with its icon and the key that chooses it. */
const SCENE_TOOLS: readonly { readonly tool: SceneTool; readonly label: string; readonly key: string; readonly icon: LucideIcon }[] = [
  { tool: "select", label: "Select", key: "Q", icon: MousePointer2 },
  { tool: "move", label: "Move", key: "W", icon: Move3d },
  { tool: "rotate", label: "Rotate", key: "E", icon: Rotate3d },
  { tool: "scale", label: "Scale", key: "R", icon: Scale3d },
];

/** The key that frames the picked prim. */
const FRAME_KEY = "f";
/** How far a press may move, in pixels on screen, and still pick rather than orbit. */
const PICK_SLOP_PIXELS = 4;
/** The largest side an editor view is drawn at, in pixels. */
const LARGEST_VIEW_SIDE = 4096;
const AXIS_COLOURS: readonly string[] = ["var(--axis-x)", "var(--axis-y)", "var(--axis-z)"];
const AXIS_NAMES: readonly string[] = ["X", "Y", "Z"];

/**
 * A drag released whose commit the Scene node has yet to report: the prim it moved, where the drag left it, what the nodes
 * reported of it before, and whether the commit has been applied yet.
 */
interface ReleasedDrag {
  readonly path: string;
  readonly is_applied: boolean;
  readonly pose: PrimPose;
  readonly placement: GizmoPlacement;
  readonly pose_before: PrimPose;
  readonly placement_before: GizmoPlacement;
}

function isTheSameJson(before: unknown, after: unknown): boolean {
  return JSON.stringify(before) === JSON.stringify(after);
}

/** What a press on the picture is doing until it is released. */
type PressUnderWay =
  | { readonly kind: "orbit_or_pick"; readonly pointer_id: number; readonly began: { readonly x: number; readonly y: number }; readonly last: { readonly x: number; readonly y: number }; readonly has_orbited: boolean }
  | { readonly kind: "pan"; readonly pointer_id: number; readonly last: { readonly x: number; readonly y: number } }
  | { readonly kind: "gizmo"; readonly pointer_id: number; readonly drag: GizmoDrag };

function sendingWordsOf(applying: ProjectGraphTransactionApplying): string | null {
  if (applying.kind === "applied") return null;
  return applying.kind === "refused" ? applying.refusal.runtime_words : applying.because;
}

function viewAskDoneOf(applying: ProjectGraphTransactionApplying): ViewAskDone {
  const because = sendingWordsOf(applying);
  return because === null ? { kind: "done" } : { kind: "refused", because };
}

/** The editor view's picture, drawn from its port on a canvas fitted whole into the view, the latest frame each animation frame. */
function useTheEditorViewPicture(connection: TatoAppViewConnection, stream: string, nodeId: string): { canvasRef: React.RefObject<HTMLCanvasElement | null>; hasAPicture: boolean; ended: string | null } {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hasAPicture, setHasAPicture] = useState(false);
  const [ended, setEnded] = useState<string | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    setHasAPicture(false);
    setEnded(null);
    const pictureDrawn = new LatestPortViewerPictureDrawnEachAnimationFrame(canvas, (_picture, isDrawn) => setHasAPicture(isDrawn));
    const endedBecause = (because: string) => {
      pictureDrawn.dropTheWaitingPicture();
      // The last picture is the node's from before it stopped, so it is not shown as if it were live.
      setHasAPicture(false);
      setEnded(because);
    };
    const stopWatching = connection.watchPortViewer(
      { stream, node_id: nodeId, port: EDITOR_VIEW_OUTPUT },
      (event) => {
        if (event.kind === "image_frame" || event.kind === "image_pixels") pictureDrawn.drawOnTheNextAnimationFrame(event);
        else if (event.kind === "ended") endedBecause(event.because);
      },
      endedBecause,
    );
    return () => {
      stopWatching();
      pictureDrawn.dropTheWaitingPicture();
    };
  }, [connection, stream, nodeId]);
  return { canvasRef, hasAPicture, ended };
}

/** The size the editor view is drawn at: the surface's, in the screen's own pixels. */
function useTheSurfaceSize(surface: HTMLElement | null): { width: number; height: number } | null {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => {
    if (surface === null) return;
    const measure = () => {
      const pixelsPerPoint = window.devicePixelRatio || 1;
      const side = (points: number) => Math.max(1, Math.min(LARGEST_VIEW_SIDE, Math.round(points * pixelsPerPoint)));
      const box = surface.getBoundingClientRect();
      if (box.width > 0 && box.height > 0) setSize((before) => (before?.width === side(box.width) && before.height === side(box.height) ? before : { width: side(box.width), height: side(box.height) }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(surface);
    return () => observer.disconnect();
  }, [surface]);
  return size;
}

function GizmoHandles({ handles, tool, onPressed }: { handles: readonly GizmoHandleDrawn[]; tool: GizmoTool; onPressed: (axis: GizmoAxis, event: ReactPointerEvent<SVGElement>) => void }) {
  return (
    <g data-scene-gizmo={tool}>
      {handles.map(({ axis, points }) => {
        const pointsText = points.map((point) => `${point.x},${point.y}`).join(" ");
        const end = points[points.length - 1];
        return (
          <g key={axis} data-scene-gizmo-handle={AXIS_NAMES[axis]} style={{ stroke: AXIS_COLOURS[axis], fill: AXIS_COLOURS[axis] }} className="cursor-grab" onPointerDown={(event) => onPressed(axis, event)}>
            <polyline points={pointsText} fill="none" strokeWidth={14} strokeOpacity={0} vectorEffect="non-scaling-stroke" pointerEvents="stroke" />
            <polyline points={pointsText} fill="none" stroke="var(--studio-viewer)" strokeOpacity={0.7} strokeWidth={4.5} vectorEffect="non-scaling-stroke" pointerEvents="none" />
            <polyline points={pointsText} fill="none" strokeWidth={2} vectorEffect="non-scaling-stroke" pointerEvents="none" />
            {tool !== "rotate" && end !== undefined && (tool === "move" ? <circle cx={end.x} cy={end.y} r={5} pointerEvents="all" /> : <rect x={end.x - 4.5} y={end.y - 4.5} width={9} height={9} pointerEvents="all" />)}
          </g>
        );
      })}
    </g>
  );
}

/**
 * The editor view of the node `renderer` with the selected prim's gizmo over it: the view steered live while it is shown, a press
 * picking the prim under it, a drag orbiting, a middle or Shift drag panning, the wheel zooming, and a drag on the gizmo editing
 * the prim's pose, sent as one commit when released, so one drag is one undo step. A released drag stays shown until the nodes
 * report the edit, or a moment after the commit is applied at the latest, so the gizmo doesn't jump back to the pose from before it.
 */
function SceneSurface({
  connection,
  stream,
  graphAddress,
  renderer,
  scene,
  objects,
  tool,
  selectedPath,
  objectsMissing,
}: {
  connection: TatoAppViewConnection;
  stream: string;
  graphAddress: GraphAddress;
  renderer: StreamGraphNode;
  scene: StreamGraphNode;
  /** The objects the Models along the chain add or drive, a pick on one selecting its Model. */
  objects: readonly ObjectOfAModel[];
  tool: SceneTool;
  /** The path of the prim selected, of `scene` or of an object a Model adds, `null` while none is. */
  selectedPath: string | null;
  /** The parts Models along the chain drive that the scene no longer holds, each noted as not being driven. */
  objectsMissing: readonly MissingObjectOfAModel[];
}) {
  const [surface, setSurface] = useState<HTMLDivElement | null>(null);
  const size = useTheSurfaceSize(surface);
  const [camera, setCamera] = useState<OrbitCamera>(FIRST_ORBIT_CAMERA);
  const [press, setPress] = useState<PressUnderWay | null>(null);
  const [sendingRefusal, setSendingRefusal] = useState<string | null>(null);
  const [editRefusal, showTheRefusalOf] = useRefusalOfTheLatestAsk();
  // Numbered from a start of this view's own, so a pick an earlier view or another Scene view sent isn't taken for this one's.
  const pickRequests = useRef(Math.floor(Math.random() * 1_000_000));
  const [pickAwaited, setPickAwaited] = useState<number | null>(null);
  const { canvasRef, hasAPicture, ended } = useTheEditorViewPicture(connection, stream, renderer.id);
  const reported = editorViewReportedBy(renderer);
  const projectFolder = graphAddress.project_folder;

  const [sender, setSender] = useState<EditorViewInputsSender | null>(null);
  useEffect(() => {
    const steering = new EditorViewInputsSender(
      graphAddress,
      renderer.id,
      (operations) => connection.transactInTheProject(projectFolder, operations, { mode: "live", idempotencyKey: null, endsWithTheView: true }).then(sendingWordsOf),
      setSendingRefusal,
    );
    setSender(steering);
    const stopWatching = connection.watchStreamInputValues(stream, (reading) => steering.takeTheInputValues(reading));
    // Studio sets the inputs back once the view closes; this lets go of a node the view stops steering while it stays open.
    return () => {
      stopWatching();
      steering.letGo();
    };
  }, [connection, stream, graphAddress, projectFolder, renderer.id]);
  useEffect(() => {
    if (size === null || sender === null) return;
    sender.set({ [EDITOR_VIEW_INPUTS.camera]: orbitCameraTransform(camera), [EDITOR_VIEW_INPUTS.width]: size.width, [EDITOR_VIEW_INPUTS.height]: size.height });
  }, [sender, camera, size]);
  useEffect(() => sender?.set({ [EDITOR_VIEW_INPUTS.prim]: selectedPath }), [sender, selectedPath]);

  const picked = reported?.picked ?? null;
  useEffect(() => {
    if (pickAwaited === null || picked === null || picked.request !== pickAwaited) return;
    setPickAwaited(null);
    if (picked.path === null) {
      void connection.select({ kind: "nothing" });
      return;
    }
    const model = modelOfThePrim(objects, picked.path);
    void connection.select(model === undefined ? { kind: "node_contents_row", stream, node: scene.name, path: picked.path } : { kind: "node", stream, node: model.name });
  }, [connection, stream, scene.name, objects, pickAwaited, picked]);

  const [released, setReleased] = useState<ReleasedDrag | null>(null);
  useEffect(() => {
    if (released === null || !released.is_applied) return;
    const letGoOfTheRelease = setTimeout(() => setReleased(null), HELD_AFTER_THE_COMMIT_MS);
    return () => clearTimeout(letGoOfTheRelease);
  }, [released]);
  const shown = reported?.shown ?? null;
  const reportedPlacement: GizmoPlacement | null = shown !== null && shown.path === selectedPath ? { pivot: shown.pivot, axes: shown.axes } : null;
  const reportedPose = selectedPath === null ? null : primPoseOf(scene, selectedPath);
  const isTheReleaseShown = released !== null && released.path === selectedPath;
  const pose = isTheReleaseShown && isTheSameJson(reportedPose, released.pose_before) ? released.pose : reportedPose;
  const placement = isTheReleaseShown && isTheSameJson(reportedPlacement, released.placement_before) ? released.placement : reportedPlacement;
  const shownPlacement = press?.kind === "gizmo" ? press.drag.placement : placement;
  const gizmoTool = tool === "select" ? null : tool;
  const handles = reported !== null && gizmoTool !== null && shownPlacement !== null && pose !== null ? gizmoHandlesDrawn(reported, shownPlacement, gizmoTool) : [];

  useEffect(() => {
    const frameThePickedPrim = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== FRAME_KEY || isTypingIn(event) || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      if (shown !== null && shown.path === selectedPath) setCamera((before) => framedOn(before, shown.pivot, sizeOfThePrimShown(shown)));
    };
    window.addEventListener("keydown", frameThePickedPrim);
    return () => window.removeEventListener("keydown", frameThePickedPrim);
  }, [shown, selectedPath]);

  const pointInTheView = (event: { clientX: number; clientY: number }, viewReported: EditorViewReported): PointInTheView | null =>
    surface === null ? null : pointUnderThePointer(surface.getBoundingClientRect(), viewReported.width, viewReported.height, event.clientX, event.clientY);

  const pressTheGizmo = (axis: GizmoAxis, event: ReactPointerEvent<SVGElement>) => {
    if (event.button !== 0 || reported === null || gizmoTool === null || placement === null || pose === null) return;
    const pointer = pointInTheView(event, reported);
    if (pointer === null) return;
    event.stopPropagation();
    surface?.focus({ preventScroll: true });
    surface?.setPointerCapture(event.pointerId);
    setPress({ kind: "gizmo", pointer_id: event.pointerId, drag: gizmoDragBegun(reported, gizmoTool, axis, pose, placement, pointer) });
  };

  const pressThePicture = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (press !== null) return;
    const at = { x: event.clientX, y: event.clientY };
    if (event.button === 1 || (event.button === 0 && event.shiftKey)) setPress({ kind: "pan", pointer_id: event.pointerId, last: at });
    else if (event.button === 0) setPress({ kind: "orbit_or_pick", pointer_id: event.pointerId, began: at, last: at, has_orbited: false });
    else return;
    event.preventDefault();
    // A press keeps the browser from focusing, so the view takes the focus itself, and with it the keys that choose a tool.
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const moveThePointer = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (press === null || event.pointerId !== press.pointer_id) return;
    const at = { x: event.clientX, y: event.clientY };
    if (press.kind === "gizmo") {
      const pointer = reported === null ? null : pointInTheView(event, reported);
      if (reported !== null && pointer !== null) setPress({ ...press, drag: gizmoDragMovedTo(reported, press.drag, pointer) });
      return;
    }
    if (press.kind === "pan") {
      const viewHeight = size?.height ?? 1;
      const pixelsPerPoint = viewHeight / Math.max(1, surface?.getBoundingClientRect().height ?? 1);
      setCamera((before) => panned(before, (at.x - press.last.x) * pixelsPerPoint, (at.y - press.last.y) * pixelsPerPoint, viewHeight, reported === null ? 45 : fieldOfViewDegreesOf(reported)));
      setPress({ ...press, last: at });
      return;
    }
    const hasOrbited = press.has_orbited || Math.hypot(at.x - press.began.x, at.y - press.began.y) > PICK_SLOP_PIXELS;
    if (hasOrbited) setCamera((before) => orbited(before, at.x - press.last.x, at.y - press.last.y));
    setPress({ ...press, last: hasOrbited ? at : press.last, has_orbited: hasOrbited });
  };

  const releaseThePointer = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (press === null || event.pointerId !== press.pointer_id) return;
    setPress(null);
    if (press.kind === "gizmo") {
      if (selectedPath === null || !hasTheDragChangedThePose(press.drag) || reportedPose === null || reportedPlacement === null) return;
      const edit = poseEditOfTheDrag(press.drag);
      const where = { project_folder: projectFolder, stream_asset: graphAddress.stream_asset, node_id: scene.id, path: selectedPath };
      const release: ReleasedDrag = { path: selectedPath, is_applied: false, pose: press.drag.pose, placement: press.drag.placement, pose_before: reportedPose, placement_before: reportedPlacement };
      setReleased(release);
      const committing = connection.transactInTheProject(projectFolder, [primPropertyEdit(where, edit.name, edit.value)], { mode: "commit", idempotencyKey: newGestureIdempotencyKey() }).then(viewAskDoneOf);
      showTheRefusalOf("Didn't edit:", committing);
      void committing.then((answer) => {
        setReleased((held) => (held !== release ? held : answer.kind === "refused" ? null : { ...held, is_applied: true }));
      });
      return;
    }
    if (press.kind === "orbit_or_pick" && !press.has_orbited && reported !== null) {
      const pointer = pointInTheView(event, reported);
      if (pointer === null || !isOnTheView(pointer, reported.width, reported.height)) return;
      pickRequests.current += 1;
      setPickAwaited(pickRequests.current);
      sender?.set({ [EDITOR_VIEW_INPUTS.pick]: { x: pointer.x, y: pointer.y, z: pickRequests.current } });
    }
  };

  const zoomTheCamera = (event: React.WheelEvent<HTMLDivElement>) => setCamera((before) => zoomed(before, event.deltaY));

  return (
    <>
      <RefusalOfTheLatestAskBar refusal={editRefusal ?? (sendingRefusal === null ? null : { lead: "Can't steer the view:", because: sendingRefusal })} />
      <div
        ref={setSurface}
        tabIndex={-1}
        className={`port-preview-surface relative min-h-0 flex-1 touch-none overflow-hidden select-none outline-none${press?.kind === "gizmo" ? " cursor-grabbing" : ""}`}
        data-scene-surface={hasAPicture ? "picture" : "waiting"}
        data-scene-tool={tool}
        data-scene-dragging={press?.kind === "gizmo" ? press.drag.tool : undefined}
        onPointerDown={pressThePicture}
        onPointerMove={moveThePointer}
        onPointerUp={releaseThePointer}
        onPointerCancel={() => setPress(null)}
        onWheel={zoomTheCamera}
        onContextMenu={(event) => event.preventDefault()}
      >
        <canvas ref={canvasRef} role="img" aria-label={`The scene of ${nodeTitle(scene.name, scene.type)}`} className={hasAPicture ? "absolute inset-0 size-full object-contain" : "hidden"} data-scene-picture="" />
        {!hasAPicture && (
          <PortPlaceholder
            title={nodeTitle(renderer.name, renderer.type)}
            explanation={ended === null ? "Waiting for the scene's first frame." : "The scene's picture can't be read now."}
            details={ended ?? undefined}
            data-scene-waiting=""
          />
        )}
        {objectsMissing.length > 0 && (
          <ul className="pointer-events-none absolute inset-x-2 bottom-2 flex flex-col items-start gap-1" data-scene-objects-missing="">
            {objectsMissing.map((missing) => (
              <li key={missing.model.id} className="flex max-w-full items-center gap-1.5 rounded-md border border-line bg-raised px-2 py-1 text-xs text-warn-text shadow-md" data-scene-object-missing={missing.model.name}>
                <TriangleAlert className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden />
                <span className="min-w-0 truncate">{`${missing.name} is not being driven: ${nodeTitle(missing.model.name, missing.model.type)} can't find it in ${missing.file}`}</span>
              </li>
            ))}
          </ul>
        )}
        {reported !== null && gizmoTool !== null && handles.length > 0 && (
          <svg className="absolute inset-0 size-full" viewBox={`0 0 ${reported.width} ${reported.height}`} preserveAspectRatio="xMidYMid meet" pointerEvents="none" aria-hidden="true">
            <g pointerEvents="auto">
              <GizmoHandles handles={handles} tool={gizmoTool} onPressed={pressTheGizmo} />
            </g>
          </svg>
        )}
      </div>
    </>
  );
}

/** The Scene view's frame: the view's name in its header, and its toolbar holding the tools, one chosen, then the menu of Scene Renders where there is one. */
function SceneFrame({ connection, tool, onToolChosen, rendererMenu, children }: { connection: TatoAppViewConnection; tool: SceneTool; onToolChosen: (tool: SceneTool) => void; rendererMenu: ReactNode; children: ReactNode }) {
  return (
    <CoreViewFrame
      connection={connection}
      toolbarLabel="Scene tools"
      toolbarTools={
        <>
          {SCENE_TOOLS.map((each) => (
            <ToggleIconButton
              key={each.tool}
              icon={each.icon}
              label={each.label}
              tooltipWhileOff={`${each.label} (${each.key})`}
              tooltipWhileOn={`${each.label} (${each.key})`}
              isOn={tool === each.tool}
              onToggled={() => onToolChosen(each.tool)}
              data-scene-tool-button={each.tool}
            />
          ))}
          {rendererMenu}
        </>
      }
    >
      {children}
    </CoreViewFrame>
  );
}

/** The menu choosing which of `renderers`, the stream's nodes drawing an editor view, the view shows, `shown` chosen. */
function RendererMenu({ renderers, shown, onChosen }: { renderers: readonly StreamGraphNode[]; shown: StreamGraphNode; onChosen: (rendererId: string) => void }) {
  const shownTitle = nodeTitle(shown.name, shown.type);
  return (
    <FieldMenu label={`Scene shown: ${shownTitle}`} words={shownTitle} size="compact" menuAlignment="end" data-scene-renderer-menu="">
      <MenuSingleChoiceGroup
        choices={renderers.map((renderer) => ({ choice: renderer.id, label: nodeTitle(renderer.name, renderer.type) }))}
        chosen={shown.id}
        onChosen={onChosen}
        dataAttributeOfEachChoice="data-scene-renderer-choice"
        closesTheMenuOnChoice
      />
    </FieldMenu>
  );
}

/** Why a node in `state` draws no editor view yet, and when it will. */
function nodeNotRunningWords(state: string): string {
  if (state === "Error") return "This node failed. The scene shows here once it runs again.";
  return "Loading. The scene shows here once the node runs.";
}

function SceneOfTheGraph({ connection, streamTab, graph, subject, projectFolder, tool }: { connection: TatoAppViewConnection; streamTab: StreamTabAddress; graph: StreamGraph; subject: SceneViewSubject; projectFolder: string | null; tool: SceneTool }) {
  const selection = useViewReading(connection.watchSelection);
  const assets = useAssetsOfTheProject(connection, projectFolder, holdsAModelWhosePartMayBeMissing(graph));
  const streamAsset = graph.asset ?? null;
  const graphAddress = useMemo((): GraphAddress | null => (projectFolder === null || streamAsset === null ? null : { project_folder: projectFolder, stream_asset: streamAsset, level: [] }), [projectFolder, streamAsset]);
  if (subject.kind === "no_editor_view") {
    return <PortPlaceholder title="No scene to show" explanation="Add a Scene Render node and link a Scene node's stage, or a Model's, into it to see the scene here." data-scene-state="no_editor_view" />;
  }
  if (subject.kind === "no_stage_linked") {
    return <PortPlaceholder title={nodeTitle(subject.renderer.name, subject.renderer.type)} explanation="Link a Scene node's stage, or a Model's, into this node to see its scene here." data-scene-state="no_stage_linked" />;
  }
  const rendererState = subject.renderer.components.state ?? null;
  if (rendererState !== null && rendererState !== "Running") {
    return (
      <PortPlaceholder
        title={nodeTitle(subject.renderer.name, subject.renderer.type)}
        explanation={nodeNotRunningWords(rendererState)}
        details={subject.renderer.components.failed_because ?? undefined}
        data-scene-state="node_not_running"
      />
    );
  }
  if (graphAddress === null) return <PortPlaceholder title="No project is open" explanation="Open the stream's project to see its scene here." data-scene-state="no_project" />;
  return (
    <SceneSurface
      key={`${subject.renderer.id}/${subject.scene.id}`}
      connection={connection}
      stream={streamTab.stream}
      graphAddress={graphAddress}
      renderer={subject.renderer}
      scene={subject.scene}
      objects={subject.objects}
      tool={tool}
      selectedPath={selectedPathOf(subject, selection, streamTab.stream)}
      objectsMissing={sceneChainInto(graph, subject.renderer).flatMap((model) => missingObjectOfTheModel(graph, model, assets) ?? [])}
    />
  );
}

function SceneOfTheTab({ connection, streamTab, graphReading, subject, tool }: { connection: TatoAppViewConnection; streamTab: StreamTabAddress; graphReading: StreamGraphReading | null; subject: SceneViewSubject | null; tool: SceneTool }) {
  const listedStreams = useViewReading(connection.watchListedStreams);
  const openProject = useViewReading(connection.watchOpenProject);
  const projectFolder = openProject?.kind === "read" ? openProject.open_project.project.folder : null;
  if (graphReading === null) return null;
  if (graphReading.kind === "not_read" || subject === null) {
    const because = graphReading.kind === "not_read" ? graphReading.because : undefined;
    const preparingWords = streamPreparingWords(listedStreams?.kind === "listed" ? listedStreams.streams.find((listed) => listed.stream === streamTab.stream) : undefined, streamTab.display_name);
    return preparingWords !== null ? (
      <PortPlaceholder title={preparingWords.title} explanation={preparingWords.explanation} data-scene-state="preparing" />
    ) : (
      <PortPlaceholder title={`Nothing of ${streamTab.display_name} to show yet`} explanation="Its scene shows here once the runtime serves the stream's graph." details={because} data-scene-state="not_read" />
    );
  }
  return <SceneOfTheGraph connection={connection} streamTab={streamTab} graph={graphReading.graph} subject={subject} projectFolder={projectFolder} tool={tool} />;
}

/** Watches nothing, for the Scene view while no stream is open. */
const watchNoGraph = (): StopWatching => () => undefined;

/**
 * The Scene view: the scene running into the open stream's Scene Render, or the one the person chose where it has several,
 * drawn by the runtime from a camera the view orbits, pans and zooms, with one gizmo on the prim a press picks, for the tool
 * the toolbar or its key, Q, W, E or R, has chosen; a press on an object a Model adds selects the Model.
 */
export function SceneView({ connection }: { connection: TatoAppViewConnection }) {
  const activeStreamTab = useViewReadingSoFar(connection.watchActiveStreamTab);
  const [tool, setTool] = useState<SceneTool>("select");
  // The Scene Render chosen in each stream, by the stream's id; a stream with none chosen shows its first.
  const [chosenRenderers, setChosenRenderers] = useState<Readonly<Record<string, string>>>({});
  useEffect(() => {
    const chooseTheToolOfTheKey = (event: KeyboardEvent) => {
      if (isTypingIn(event) || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      const chosen = SCENE_TOOLS.find((each) => each.key === event.key.toUpperCase());
      if (chosen !== undefined) setTool(chosen.tool);
    };
    window.addEventListener("keydown", chooseTheToolOfTheKey);
    return () => window.removeEventListener("keydown", chooseTheToolOfTheKey);
  }, []);
  const streamTab = activeStreamTab.kind === "read" ? activeStreamTab.reading : null;
  const stream = streamTab?.stream ?? null;
  const watchTheTabsGraph = useCallback((listener: (reading: StreamGraphReading) => void): StopWatching => (stream === null ? watchNoGraph() : connection.watchStreamGraph(stream, listener)), [connection, stream]);
  const graphReading = useViewReading(watchTheTabsGraph);
  const subject = stream === null || graphReading?.kind !== "read" ? null : sceneViewSubjectOf(graphReading.graph, chosenRenderers[stream] ?? null);
  const rendererMenu =
    stream !== null && subject !== null && subject.kind !== "no_editor_view" && subject.renderers.length > 1 ? (
      <RendererMenu renderers={subject.renderers} shown={subject.renderer} onChosen={(rendererId) => setChosenRenderers((before) => ({ ...before, [stream]: rendererId }))} />
    ) : null;
  const body =
    activeStreamTab.kind === "not_read_yet" ? null : streamTab === null ? (
      <PortPlaceholder title="No stream is open" explanation="Double-click a stream in the outliner to see its scene here." data-scene-state="no_tab" />
    ) : (
      <SceneOfTheTab key={streamTab.stream} connection={connection} streamTab={streamTab} graphReading={graphReading} subject={subject} tool={tool} />
    );
  return (
    <SceneFrame connection={connection} tool={tool} onToolChosen={setTool} rendererMenu={rendererMenu}>
      {body}
    </SceneFrame>
  );
}
