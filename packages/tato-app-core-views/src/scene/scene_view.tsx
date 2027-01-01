import type { StopWatching, TatoAppViewConnection, ViewAskDone } from "@tatolab/tato-app-view-sdk";
import { newGestureIdempotencyKey } from "@tatolab/tato-app-view-sdk";
import { FieldMenu, MenuSingleChoiceGroup } from "@tatolab/tato-app-view-sdk/design_system/menus";
import { PortPlaceholder } from "@tatolab/tato-app-view-sdk/design_system/port_placeholder";
import { ToggleIconButton } from "@tatolab/tato-app-view-sdk/design_system/toggle_icon_button";
import { useViewReading, useViewReadingSoFar } from "@tatolab/tato-app-view-sdk/design_system/view_readings";
import type { GraphAddress } from "@tatolab/tato-app-view-sdk/pin_model/node_inputs";
import type { ProjectGraphTransactionApplying, CompGraph, CompGraphAction, CompGraphNode, CompGraphReading, CompTabAddress, ProjectBeforeAChangeReading } from "@tatolab/tato-app-view-sdk/studio_readings";
import { Grid3x3, Move3d, MousePointer2, PictureInPicture2, Rotate3d, Scale3d, TriangleAlert, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { HELD_AFTER_THE_COMMIT_MS } from "../properties/prim_property_value_source";
import { CoreViewFrame } from "../shared/core_view_page";
import { nodeTitle } from "../shared/node_words";
import { RefusalOfTheLatestAskBar, useRefusalOfTheLatestAsk } from "../shared/refusal_of_the_latest_ask";
import { isTypingIn } from "../shared/is_typing";
import { setNodeInputValueAction } from "@tatolab/tato-app-view-sdk/pin_model/input_value_actions";
import { linkedEndsOfThePort } from "../properties/properties_graph_edits";
import { compPreparingWords } from "../shared/comp_preparing_words";
import { EditorViewInputsSender } from "./editor_view_inputs_sender";
import {
  editorViewReportedBy,
  fieldOfViewDegreesOf,
  isOnTheView,
  pointAtTheSizeAskedFor,
  pointUnderThePointer,
  sizeOfThePrimShown,
  type CameraSeen,
  type EditorViewReported,
  type LightSeen,
  type PrimShown,
  type PointInTheView,
} from "./editor_view_report";
import { InstancePickedLabel, InstancesSelectedLabel } from "./instances_labels";
import { AxisWidget } from "./axis_widget";
import { cameraAddedEdits } from "./camera_added_where_the_view_looks";
import { CameraGizmos, PictureEdges } from "./camera_gizmos";
import { useTheCameraLookedThrough } from "./camera_looked_through";
import { CameraMenu } from "./camera_menu";
import { fieldOfViewLookingThrough } from "./camera_outline";
import { DrivenByLabel } from "./driven_by_label";
import { LightGizmos } from "./light_gizmos";
import { isReportedWhereItWasLeft, placementEditedOf, sendingOfADrag, transformOfThePlacement, type DragSending } from "./placement_edited";
import { cameraPlacementOf, facingTheSide, FIRST_ORBIT_CAMERA, framedOn, orbitCameraAt, orbitCameraTransform, orbited, panned, zoomed, type OrbitCamera, type ViewSide } from "./orbit_camera";
import { gizmoDragBegun, gizmoDragMovedTo, gizmoHandlesDrawn, hasTheDragChangedThePose, type GizmoAxis, type GizmoDrag, type GizmoHandleDrawn, type GizmoPlacement, type GizmoTool, type PrimPose, type SceneTool } from "./scene_gizmo";
import { useThePictureOfAPort } from "./picture_of_a_port";
import { RenderedPicture } from "./rendered_picture";
import { useWhatIsShownWithTheScene, type ShownWithTheScene } from "./scene_shown_settings";
import { DRAWN_IN_THE_SCENE_INPUTS, drawsTheGridAndOutlines, EDITOR_VIEW_INPUTS, EDITOR_VIEW_OUTPUT, hasARenderedPicture, LOOKED_THROUGH_INPUT, nodeOfThePrim, sceneChainInto, sceneViewSubjectOf, selectedPathOf, type ObjectOfANode, type SceneViewSubject } from "./scene_view_subject";
import { holdsAModelWhosePartMayBeMissing, missingObjectOfTheModel, type MissingObjectOfAModel } from "./missing_object_of_a_model";
import { normalized } from "./vectors";
import { useAssetsOfTheProject } from "../shared/use_assets_of_the_project";
import { useTheProjectBeforeTheNewestChange, type BeforeOrAfter } from "./project_before_the_newest_change";
import { SegmentedChoiceControl } from "@tatolab/tato-app-view-sdk/design_system/segmented_choice_control";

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
const AXIS_COLORS: readonly string[] = ["var(--axis-x)", "var(--axis-y)", "var(--axis-z)"];
const AXIS_NAMES: readonly string[] = ["X", "Y", "Z"];

/** A drag released whose commit the nodes have yet to report: the prim it moved, where the drag left it, and whether the commit has been applied yet. */
interface ReleasedDrag {
  readonly path: string;
  readonly is_applied: boolean;
  readonly pose: PrimPose;
  readonly placement: GizmoPlacement;
}

/** Moves the camera a view looks from, given where it was. */
type MoveTheCamera = (moved: (before: OrbitCamera) => OrbitCamera) => void;

/** What a press on the picture is doing until it is released. */
type PressUnderWay =
  | { readonly kind: "orbit_or_pick"; readonly pointer_id: number; readonly began: { readonly x: number; readonly y: number }; readonly last: { readonly x: number; readonly y: number }; readonly has_orbited: boolean }
  | { readonly kind: "pan"; readonly pointer_id: number; readonly last: { readonly x: number; readonly y: number } }
  | { readonly kind: "gizmo"; readonly pointer_id: number; readonly drag: GizmoDrag; readonly sending: DragSending };

function sendingWordsOf(applying: ProjectGraphTransactionApplying): string | null {
  if (applying.kind === "applied") return null;
  return applying.kind === "refused" ? applying.refusal.runtime_words : applying.because;
}

function viewAskDoneOf(applying: ProjectGraphTransactionApplying): ViewAskDone {
  const because = sendingWordsOf(applying);
  return because === null ? { kind: "done" } : { kind: "refused", because };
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
          <g key={axis} data-scene-gizmo-handle={AXIS_NAMES[axis]} style={{ stroke: AXIS_COLORS[axis], fill: AXIS_COLORS[axis] }} className="cursor-grab" onPointerDown={(event) => onPressed(axis, event)}>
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
 * the prim's pose, or where a Light node places its light: live as it goes, so the picture follows it, then as one commit when
 * released, so one drag is one undo step. Each light has a gizmo of its own to press. A released drag stays shown until the nodes
 * report it where it was left, or a moment after the commit is applied at the latest, so the gizmo doesn't jump back to where it was.
 */
function SceneSurface({
  connection,
  comp: compId,
  graph,
  graphAddress,
  renderer,
  scene,
  objects,
  tool,
  selectedPath,
  selectedCopy,
  objectsMissing,
  camera,
  setCamera,
  throughCamera,
  onCameraLeft,
  shown: shownWithTheScene,
  isOnlyLookedAt = false,
}: {
  connection: TatoAppViewConnection;
  comp: string;
  graph: Pick<CompGraph, "nodes" | "links">;
  graphAddress: GraphAddress;
  renderer: CompGraphNode;
  scene: CompGraphNode;
  /** The objects the nodes along the chain add or drive, a pick on one selecting its node. */
  objects: readonly ObjectOfANode[];
  tool: SceneTool;
  /** The path of the prim selected, of `scene` or of an object a node adds, `null` while none is. */
  selectedPath: string | null;
  /** Which copy of the object at `selectedPath` is selected, by its place among them, `null` while none is. */
  selectedCopy: number | null;
  /** The parts Models along the chain drive that the scene no longer holds, each noted as not being driven. */
  objectsMissing: readonly MissingObjectOfAModel[];
  /** Where the view looks from, held outside it so the scene before a change and after it are seen from the same place. */
  camera: OrbitCamera;
  setCamera: MoveTheCamera;
  /** The path of the scene's camera the view looks through, `null` while it looks freely. */
  throughCamera: string | null;
  /** The view no longer looks through a camera, and looks from `seenFrom`. */
  onCameraLeft: (seenFrom: OrbitCamera) => void;
  shown: ShownWithTheScene;
  /** Whether a press picks nothing, as on the scene before a change, which is looked at and never edited. */
  isOnlyLookedAt?: boolean;
}) {
  const [surface, setSurface] = useState<HTMLDivElement | null>(null);
  const size = useTheSurfaceSize(surface);
  const [press, setPress] = useState<PressUnderWay | null>(null);
  const [sendingRefusal, setSendingRefusal] = useState<string | null>(null);
  const [editRefusal, showTheRefusalOf] = useRefusalOfTheLatestAsk();
  // Numbered from a start of this view's own, so a pick an earlier view or another Scene view sent isn't taken for this one's.
  const pickRequests = useRef(Math.floor(Math.random() * 1_000_000));
  const [pickAwaited, setPickAwaited] = useState<number | null>(null);
  const { canvasRef, hasAPicture, ended } = useThePictureOfAPort(connection, compId, renderer.id, EDITOR_VIEW_OUTPUT);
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
    const stopWatching = connection.watchCompInputValues(compId, (reading) => steering.takeTheInputValues(reading));
    // Studio sets the inputs back once the view closes; this lets go of a node the view stops steering while it stays open.
    return () => {
      stopWatching();
      steering.letGo();
    };
  }, [connection, compId, graphAddress, projectFolder, renderer.id]);
  const cameraThrough = reported?.cameras.find((each) => each.path === throughCamera && !each.orthographic) ?? null;
  const through = useTheCameraLookedThrough({
    camera: cameraThrough,
    target: camera.target,
    editedOf: (seen) => (isOnlyLookedAt ? null : placementEditedOf(graph, graphAddress, scene, objects, seen.path, { pivot: seen.pivot, axes: seen.axes })),
    send: (edit, how) => connection.transactInTheProject(projectFolder, [edit], how).then(viewAskDoneOf),
    leaveTo: onCameraLeft,
    showTheRefusalOf,
  });
  const seenFrom = through.placement ?? cameraPlacementOf(camera);
  // Each frame reports where the camera stands anew, so the view's inputs follow the numbers rather than the report holding them.
  const viewCamera = JSON.stringify(through.placement === null ? orbitCameraTransform(camera) : transformOfThePlacement({ pivot: seenFrom.pivot, axes: [normalized(seenFrom.axes[0]), normalized(seenFrom.axes[1]), normalized(seenFrom.axes[2])] }));
  const fieldOfView = cameraThrough === null || size === null ? null : fieldOfViewLookingThrough(cameraThrough.sees, size.width, size.height);
  useEffect(() => {
    if (size === null || sender === null) return;
    sender.set({ [EDITOR_VIEW_INPUTS.camera]: JSON.parse(viewCamera), [EDITOR_VIEW_INPUTS.field_of_view]: fieldOfView, [EDITOR_VIEW_INPUTS.width]: size.width, [EDITOR_VIEW_INPUTS.height]: size.height });
  }, [sender, viewCamera, fieldOfView, size]);
  /** Moves the view: the camera it looks through, or where it looks from freely. */
  const moveTheView = (moved: (before: OrbitCamera) => OrbitCamera) => (cameraThrough === null ? setCamera(moved) : through.move(moved));
  const canPickACopy = renderer.ports.inputs.some((port) => port.name === EDITOR_VIEW_INPUTS.copy);
  useEffect(() => sender?.set({ [EDITOR_VIEW_INPUTS.prim]: selectedPath, ...(canPickACopy ? { [EDITOR_VIEW_INPUTS.copy]: selectedCopy } : {}) }), [sender, selectedPath, selectedCopy, canPickACopy]);

  const areOutlinesInTheScene = drawsTheGridAndOutlines(renderer);
  const cameraThroughPath = cameraThrough?.path ?? null;
  useEffect(() => {
    if (!areOutlinesInTheScene || size === null) return;
    sender?.set({
      [DRAWN_IN_THE_SCENE_INPUTS.ground_grid]: shownWithTheScene.ground_grid,
      [DRAWN_IN_THE_SCENE_INPUTS.outlines]: !isOnlyLookedAt,
      [DRAWN_IN_THE_SCENE_INPUTS.through_camera]: cameraThroughPath,
      [DRAWN_IN_THE_SCENE_INPUTS.pixels_per_point]: window.devicePixelRatio || 1,
    });
  }, [sender, areOutlinesInTheScene, shownWithTheScene.ground_grid, isOnlyLookedAt, cameraThroughPath, size]);

  const selectThePrim = useCallback(
    (path: string) => {
      const owner = nodeOfThePrim(objects, path);
      void connection.select(owner === undefined ? { kind: "node_contents_row", comp: compId, node: scene.name, path } : { kind: "node", comp: compId, node: owner.name });
    },
    [connection, compId, scene.name, objects],
  );
  const picked = reported?.picked ?? null;
  useEffect(() => {
    if (pickAwaited === null || picked === null || picked.request !== pickAwaited) return;
    setPickAwaited(null);
    if (picked.path === null) {
      void connection.select({ kind: "nothing" });
      return;
    }
    selectThePrim(picked.path);
  }, [connection, selectThePrim, pickAwaited, picked]);

  const [released, setReleased] = useState<ReleasedDrag | null>(null);
  useEffect(() => {
    if (released === null || !released.is_applied) return;
    const letGoOfTheRelease = setTimeout(() => setReleased(null), HELD_AFTER_THE_COMMIT_MS);
    return () => clearTimeout(letGoOfTheRelease);
  }, [released]);
  const instancesSelected = objects.find((object) => object.is_its === "copies" && object.path === selectedPath);
  const shown = reported?.shown ?? null;
  // A light or a camera has no surface, so the node reports it among its lights or cameras rather than as the prim shown.
  const cameraSelected = reported?.cameras.find((each) => each.path === selectedPath);
  const placed: PrimShown | null = selectedPath === null ? null : (reported?.lights.find((light) => light.path === selectedPath) ?? cameraSelected ?? (shown?.path === selectedPath ? shown : null));
  const edited = selectedPath === null || placed === null ? null : placementEditedOf(graph, graphAddress, scene, objects, selectedPath, { pivot: placed.pivot, axes: placed.axes });
  const isReleaseReported = released !== null && (released.path !== selectedPath || (edited !== null && isReportedWhereItWasLeft(edited, released.pose, released.placement)));
  useEffect(() => {
    if (isReleaseReported) setReleased(null);
  }, [isReleaseReported]);
  const held = isReleaseReported ? null : released;
  const pose = edited === null ? null : (held?.pose ?? edited.pose);
  const placement = edited === null ? null : (held?.placement ?? edited.placement);
  const shownPlacement = press?.kind === "gizmo" ? press.drag.placement : placement;
  // What a camera sees doesn't change with its size, so it has no handles to scale it by.
  const gizmoTool = tool === "select" || (tool === "scale" && cameraSelected !== undefined) ? null : tool;
  const drivenBy = gizmoTool === null ? null : (edited?.drivenBy(gizmoTool) ?? null);
  const handles = reported !== null && gizmoTool !== null && drivenBy === null && shownPlacement !== null ? gizmoHandlesDrawn(reported, shownPlacement, gizmoTool) : [];
  const areOutlinesDrawnHere = !isOnlyLookedAt && !areOutlinesInTheScene;
  const lights = !areOutlinesDrawnHere ? [] : (reported?.lights ?? []).map((light): LightSeen => (light.path === selectedPath && shownPlacement !== null ? { ...light, ...shownPlacement } : light));
  const cameras = !areOutlinesDrawnHere ? [] : (reported?.cameras ?? []).filter((each) => each !== cameraThrough).map((each): CameraSeen => (each.path === selectedPath && shownPlacement !== null ? { ...each, ...shownPlacement } : each));

  useEffect(() => {
    const frameThePickedPrim = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== FRAME_KEY || isTypingIn(event) || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      if (placed !== null) setCamera((before) => framedOn(before, placed.pivot, sizeOfThePrimShown(placed)));
    };
    window.addEventListener("keydown", frameThePickedPrim);
    return () => window.removeEventListener("keydown", frameThePickedPrim);
  }, [placed, setCamera]);

  const pointInTheView = (event: { clientX: number; clientY: number }, viewReported: EditorViewReported): PointInTheView | null =>
    surface === null ? null : pointUnderThePointer(surface.getBoundingClientRect(), viewReported.width, viewReported.height, event.clientX, event.clientY);

  const pressTheGizmo = (axis: GizmoAxis, event: ReactPointerEvent<SVGElement>) => {
    if (event.button !== 0 || reported === null || gizmoTool === null || edited === null || placement === null || pose === null) return;
    const pointer = pointInTheView(event, reported);
    if (pointer === null) return;
    event.stopPropagation();
    surface?.focus({ preventScroll: true });
    surface?.setPointerCapture(event.pointerId);
    const sending = sendingOfADrag(edited, gizmoTool, newGestureIdempotencyKey(), (edit, how) => connection.transactInTheProject(projectFolder, [edit], how).then(viewAskDoneOf));
    setPress({ kind: "gizmo", pointer_id: event.pointerId, drag: gizmoDragBegun(reported, gizmoTool, axis, pose, placement, pointer), sending });
  };

  const pressAPrimWithoutASurface = (prim: PrimShown, event: ReactPointerEvent<SVGElement>) => {
    // A middle or Shift press pans from on a light or a camera too.
    if (press !== null || event.button !== 0 || event.shiftKey) return;
    event.stopPropagation();
    surface?.focus({ preventScroll: true });
    selectThePrim(prim.path);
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
      if (reported === null || pointer === null) return;
      const drag = gizmoDragMovedTo(reported, press.drag, pointer);
      if (hasTheDragChangedThePose(drag)) press.sending.move(drag);
      setPress({ ...press, drag });
      return;
    }
    if (press.kind === "pan") {
      const viewHeight = size?.height ?? 1;
      const pixelsPerPoint = viewHeight / Math.max(1, surface?.getBoundingClientRect().height ?? 1);
      moveTheView((before) => panned(before, (at.x - press.last.x) * pixelsPerPoint, (at.y - press.last.y) * pixelsPerPoint, viewHeight, reported === null ? 45 : fieldOfViewDegreesOf(reported)));
      setPress({ ...press, last: at });
      return;
    }
    const hasOrbited = press.has_orbited || Math.hypot(at.x - press.began.x, at.y - press.began.y) > PICK_SLOP_PIXELS;
    if (hasOrbited) moveTheView((before) => orbited(before, at.x - press.last.x, at.y - press.last.y));
    setPress({ ...press, last: hasOrbited ? at : press.last, has_orbited: hasOrbited });
  };

  const releaseThePointer = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (press === null || event.pointerId !== press.pointer_id) return;
    setPress(null);
    if (press.kind === "gizmo") {
      if (selectedPath === null || !hasTheDragChangedThePose(press.drag)) {
        press.sending.cancel(press.drag);
        return;
      }
      const release: ReleasedDrag = { path: selectedPath, is_applied: false, pose: press.drag.pose, placement: press.drag.placement };
      setReleased(release);
      const committing = press.sending.release(press.drag);
      showTheRefusalOf("Didn't edit:", committing);
      void committing.then((answer) => {
        setReleased((latest) => (latest !== release ? latest : answer.kind === "refused" ? null : { ...latest, is_applied: true }));
      });
      return;
    }
    through.release();
    if (press.kind === "orbit_or_pick" && !press.has_orbited && reported !== null && size !== null && surface !== null && !isOnlyLookedAt) {
      // The node picks at the size asked for last. Its report, and for a moment its picture, may still be of the size before a resize.
      const drawn = hasAPicture && canvasRef.current !== null ? canvasRef.current : size;
      const pressed = pointUnderThePointer(surface.getBoundingClientRect(), drawn.width, drawn.height, event.clientX, event.clientY);
      if (pressed === null || !isOnTheView(pressed, drawn.width, drawn.height)) return;
      const pointer = pointAtTheSizeAskedFor(pressed, drawn, size);
      pickRequests.current += 1;
      setPickAwaited(pickRequests.current);
      sender?.set({ [EDITOR_VIEW_INPUTS.pick]: { x: pointer.x, y: pointer.y, z: pickRequests.current } });
    }
  };

  const zoomTheView = (event: React.WheelEvent<HTMLDivElement>) => {
    const scrolled = event.deltaY;
    if (cameraThrough === null) setCamera((before) => zoomed(before, scrolled));
    else through.moveByTheWheel((before) => zoomed(before, scrolled));
  };
  // A side is looked from freely: turning the camera looked through to it would take the camera from its place.
  const lookFromTheSide = (side: ViewSide) => (through.placement === null ? setCamera((before) => facingTheSide(before, side)) : onCameraLeft(facingTheSide(orbitCameraAt(through.placement, camera.target), side)));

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
        onPointerCancel={() => {
          if (press?.kind === "gizmo") press.sending.cancel(press.drag);
          else through.cancel();
          setPress(null);
        }}
        onWheel={zoomTheView}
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
        {reported !== null && (handles.length > 0 || lights.length > 0 || cameras.length > 0 || cameraThrough !== null) && (
          <svg className="absolute inset-0 size-full" viewBox={`0 0 ${reported.width} ${reported.height}`} preserveAspectRatio="xMidYMid meet" pointerEvents="none" aria-hidden="true">
            {cameraThrough !== null && <PictureEdges reported={reported} camera={cameraThrough} />}
            <g pointerEvents="auto">
              <LightGizmos reported={reported} lights={lights} selectedPath={selectedPath} onPressed={pressAPrimWithoutASurface} />
              <CameraGizmos reported={reported} cameras={cameras} selectedPath={selectedPath} onPressed={pressAPrimWithoutASurface} />
              {gizmoTool !== null && <GizmoHandles handles={handles} tool={gizmoTool} onPressed={pressTheGizmo} />}
            </g>
          </svg>
        )}
        <div className="pointer-events-none absolute inset-x-2 bottom-2 flex items-end justify-end gap-2">
          {objectsMissing.length > 0 && (
            <ul className="flex min-w-0 flex-1 flex-col items-start gap-1" data-scene-objects-missing="">
              {objectsMissing.map((missing) => (
                <li key={missing.model.id} className="flex max-w-full items-center gap-1.5 rounded-md border border-line bg-raised px-2 py-1 text-xs text-warn-text shadow-md" data-scene-object-missing={missing.model.name}>
                  <TriangleAlert className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden />
                  <span className="min-w-0 truncate">{`${missing.name} is not being driven: ${nodeTitle(missing.model.name, missing.model.type)} can't find it in ${missing.file}`}</span>
                </li>
              ))}
            </ul>
          )}
          {shownWithTheScene.rendered_picture && hasARenderedPicture(renderer) && <RenderedPicture connection={connection} comp={compId} renderer={renderer} />}
        </div>
        {/* Over the lights' and cameras' lines, which would strike through the words. */}
        {instancesSelected !== undefined && <InstancesSelectedLabel graph={graph} node={instancesSelected.node} />}
        {reported !== null && instancesSelected !== undefined && <InstancePickedLabel node={instancesSelected.node} reported={reported} />}
        {reported !== null && drivenBy !== null && placement !== null && <DrivenByLabel reported={reported} pivot={placement.pivot} words={drivenBy} />}
        {hasAPicture && <AxisWidget seenFrom={seenFrom} onChosen={lookFromTheSide} />}
      </div>
    </>
  );
}

/** The Scene view's frame: the view's name in its header, and its toolbar holding the tools, one chosen, then what is shown with the scene, Before and After where a change waits, the menu of Scene Renders where there is one, and the scene's cameras. */
function SceneFrame({ connection, tool, onToolChosen, beforeOrAfter, shownButtons, rendererMenu, cameraMenu, children }: { connection: TatoAppViewConnection; tool: SceneTool; onToolChosen: (tool: SceneTool) => void; beforeOrAfter: ReactNode; shownButtons: ReactNode; rendererMenu: ReactNode; cameraMenu: ReactNode; children: ReactNode }) {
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
          {shownButtons}
          {beforeOrAfter}
          {rendererMenu}
          {cameraMenu}
        </>
      }
    >
      {children}
    </CoreViewFrame>
  );
}

/** The buttons showing and hiding what `renderer` can show with its scene. */
function ShownWithTheSceneButtons({ renderer, shown, onShown }: { renderer: CompGraphNode; shown: ShownWithTheScene; onShown: (change: Partial<ShownWithTheScene>) => void }) {
  return (
    <>
      {drawsTheGridAndOutlines(renderer) && (
        <ToggleIconButton icon={Grid3x3} label="Ground grid" tooltipWhileOn="Hide the ground grid" tooltipWhileOff="Show the ground grid" isOn={shown.ground_grid} onToggled={(isOn) => onShown({ ground_grid: isOn })} data-scene-ground-grid-button="" />
      )}
      {hasARenderedPicture(renderer) && (
        <ToggleIconButton
          icon={PictureInPicture2}
          label="Rendered picture"
          tooltipWhileOn={`Hide what ${nodeTitle(renderer.name, renderer.type)}'s camera sees`}
          tooltipWhileOff={`Show what ${nodeTitle(renderer.name, renderer.type)}'s camera sees`}
          isOn={shown.rendered_picture}
          onToggled={(isOn) => onShown({ rendered_picture: isOn })}
          data-scene-rendered-picture-button=""
        />
      )}
    </>
  );
}

/** The menu choosing which of `renderers`, the project's nodes drawing an editor view, the view shows, `shown` chosen. */
function RendererMenu({ renderers, shown, onChosen }: { renderers: readonly CompGraphNode[]; shown: CompGraphNode; onChosen: (rendererId: string) => void }) {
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

/** The menu of the cameras of `subject`'s scene; nothing where its Scene Render reports none and takes none, as one from before cameras could be chosen. */
function CamerasOfTheScene({
  connection,
  comp: compId,
  graph,
  projectFolder,
  subject,
  seen,
  showTheRefusalOf,
}: {
  connection: TatoAppViewConnection;
  comp: string;
  graph: CompGraph;
  projectFolder: string;
  subject: Extract<SceneViewSubject, { kind: "scene" }>;
  seen: HowTheSceneIsSeen;
  showTheRefusalOf: (lead: string, asked: Promise<ViewAskDone>) => void;
}) {
  const { renderer } = subject;
  const reported = editorViewReportedBy(renderer);
  const compAsset = graph.asset ?? null;
  if (reported === null || compAsset === null || !renderer.ports.inputs.some((port) => port.name === LOOKED_THROUGH_INPUT)) return null;
  const commit = (operations: readonly CompGraphAction[]) => connection.transactInTheProject(projectFolder, operations, { mode: "commit", idempotencyKey: newGestureIdempotencyKey() }).then(viewAskDoneOf);
  const through = seen.throughCameraOf(renderer.id);
  const lookedThrough = reported.cameras.find((camera) => camera.path === through) ?? null;
  const driver = linkedEndsOfThePort(graph, renderer, "input", LOOKED_THROUGH_INPUT)[0];
  const chooseItsCamera = (path: string) => {
    const address = { graph: { project_folder: projectFolder, comp_asset: compAsset, level: [] }, node_id: renderer.id, input: LOOKED_THROUGH_INPUT, member: null };
    showTheRefusalOf("Didn't choose the camera:", commit([setNodeInputValueAction(address, path)]));
  };
  const addACamera = () => {
    const placement = lookedThrough === null ? cameraPlacementOf(seen.cameraOf(renderer.id)) : { pivot: lookedThrough.pivot, axes: lookedThrough.axes };
    const camera = cameraAddedEdits(graph, renderer, placement, fieldOfViewDegreesOf(reported));
    if (camera === null) return;
    const adding = commit(camera.edits);
    showTheRefusalOf("Didn't add a camera:", adding);
    void adding.then((answer) => {
      if (answer.kind === "done") void connection.select({ kind: "node", comp: compId, node: camera.name });
    });
  };
  return (
    <CameraMenu
      cameras={reported.cameras}
      lookedThrough={lookedThrough?.path ?? null}
      onLookThrough={(path) => seen.lookThroughACamera(renderer.id, path)}
      rendererTitle={nodeTitle(renderer.name, renderer.type)}
      whatChoosesItsCamera={driver === undefined ? null : `Set by ${nodeTitle(driver.node.name, driver.node.type)} › ${driver.port}`}
      onItsCameraChosen={chooseItsCamera}
      onCameraAdded={addACamera}
    />
  );
}

/** Why a node in `state` draws no editor view yet, and when it will. */
function nodeNotRunningWords(state: string): string {
  if (state === "Error") return "This node failed. The scene shows here once it runs again.";
  return "Loading. The scene shows here once the node runs.";
}

/** What the scene of a graph is shown with, whichever of a project's two graphs, before a change or after it, it is. */
interface HowTheSceneIsSeen {
  readonly tool: SceneTool;
  readonly cameraOf: (rendererId: string) => OrbitCamera;
  readonly moveTheCameraOf: (rendererId: string, moved: (before: OrbitCamera) => OrbitCamera) => void;
  /** The path of the scene's camera a Scene Render is looked at through, `null` while it is looked at freely. */
  readonly throughCameraOf: (rendererId: string) => string | null;
  readonly lookThroughACamera: (rendererId: string, path: string | null) => void;
  readonly shown: ShownWithTheScene;
  readonly isOnlyLookedAt?: boolean;
}

function SceneOfTheGraph({
  connection,
  compTab,
  graph,
  subject,
  projectFolder,
  seen,
}: {
  connection: TatoAppViewConnection;
  compTab: Pick<CompTabAddress, "comp">;
  graph: CompGraph;
  subject: SceneViewSubject;
  projectFolder: string | null;
  seen: HowTheSceneIsSeen;
}) {
  const selection = useViewReading(connection.watchSelection);
  const assets = useAssetsOfTheProject(connection, projectFolder, holdsAModelWhosePartMayBeMissing(graph));
  const compAsset = graph.asset ?? null;
  const graphAddress = useMemo((): GraphAddress | null => (projectFolder === null || compAsset === null ? null : { project_folder: projectFolder, comp_asset: compAsset, level: [] }), [projectFolder, compAsset]);
  const rendererId = subject.kind === "scene" ? subject.renderer.id : null;
  const { cameraOf, moveTheCameraOf, throughCameraOf, lookThroughACamera, isOnlyLookedAt = false } = seen;
  const setCamera = useCallback<MoveTheCamera>((moved) => rendererId !== null && moveTheCameraOf(rendererId, moved), [moveTheCameraOf, rendererId]);
  const leaveTheCamera = (seenFrom: OrbitCamera) => {
    if (rendererId === null) return;
    moveTheCameraOf(rendererId, () => seenFrom);
    lookThroughACamera(rendererId, null);
  };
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
  if (graphAddress === null) return <PortPlaceholder title="No project is open" explanation="Open the project to see its scene here." data-scene-state="no_project" />;
  return (
    <SceneSurface
      key={`${subject.renderer.id}/${subject.scene.id}`}
      connection={connection}
      comp={compTab.comp}
      graph={graph}
      graphAddress={graphAddress}
      renderer={subject.renderer}
      scene={subject.scene}
      objects={subject.objects}
      tool={isOnlyLookedAt ? "select" : seen.tool}
      selectedPath={isOnlyLookedAt ? null : selectedPathOf(subject, selection, compTab.comp)}
      selectedCopy={isOnlyLookedAt || selection?.kind !== "node" ? null : (selection.instance ?? null)}
      objectsMissing={sceneChainInto(graph, subject.renderer).flatMap((model) => missingObjectOfTheModel(graph, model, assets) ?? [])}
      camera={cameraOf(subject.renderer.id)}
      setCamera={setCamera}
      throughCamera={throughCameraOf(subject.renderer.id)}
      onCameraLeft={leaveTheCamera}
      shown={seen.shown}
      isOnlyLookedAt={isOnlyLookedAt}
    />
  );
}

function SceneOfTheTab({
  connection,
  compTab,
  graphReading,
  subject,
  projectFolder,
  seen,
}: {
  connection: TatoAppViewConnection;
  compTab: Pick<CompTabAddress, "comp" | "display_name">;
  graphReading: CompGraphReading | null;
  subject: SceneViewSubject | null;
  projectFolder: string | null;
  seen: HowTheSceneIsSeen;
}) {
  const listedComps = useViewReading(connection.watchListedComps);
  if (graphReading === null) return null;
  if (graphReading.kind === "not_read" || subject === null) {
    const because = graphReading.kind === "not_read" ? graphReading.because : undefined;
    const preparingWords = compPreparingWords(listedComps?.kind === "listed" ? listedComps.comps.find((listed) => listed.comp === compTab.comp) : undefined, compTab.display_name);
    return preparingWords !== null ? (
      <PortPlaceholder title={preparingWords.title} explanation={preparingWords.explanation} data-scene-state="preparing" />
    ) : (
      <PortPlaceholder title={`Nothing of ${compTab.display_name} to show yet`} explanation="Its scene shows here once the runtime serves the comp's graph." details={because} data-scene-state="not_read" />
    );
  }
  return <SceneOfTheGraph connection={connection} compTab={compTab} graph={graphReading.graph} subject={subject} projectFolder={projectFolder} seen={seen} />;
}

/** The scene of the tab's comp as it was before a pending change: the runtime's duplicate of the project with the change undone, drawn from the same camera, looked at and never edited. */
function SceneBeforeAChange({
  connection,
  compTab,
  reading,
  chosenRenderer,
  projectFolder,
  seen,
}: {
  connection: TatoAppViewConnection;
  compTab: CompTabAddress;
  reading: ProjectBeforeAChangeReading | null;
  chosenRenderer: string | null;
  projectFolder: string | null;
  seen: HowTheSceneIsSeen;
}) {
  const compBefore = reading?.kind === "shown" ? (reading.before.comps.find((each) => each.comp === compTab.comp)?.before ?? null) : null;
  const graphReading = useViewReading(useGraphOfTheComp(connection, compBefore));
  const preparing = <PortPlaceholder title="Preparing the scene before the change" explanation="The runtime is making a copy of the project without the change." data-scene-state="preparing_before" />;
  if (reading === null) return preparing;
  if (reading.kind === "not_shown") return <PortPlaceholder title="The scene before the change can't be shown" explanation="The project itself is as it was. After shows its scene." details={reading.because} data-scene-state="before_not_shown" />;
  if (compBefore === null) return <PortPlaceholder title={`${compTab.display_name} is new`} explanation="The change made this comp, so there is no scene from before it." data-scene-state="no_comp_before" />;
  const subject = graphReading?.kind === "read" ? sceneViewSubjectOf(graphReading.graph, chosenRenderer) : null;
  // Until the copy's node types are loaded its nodes have no pins, and none of them can be told to draw a scene.
  if (subject?.kind === "no_editor_view" && graphReading?.kind === "read" && graphReading.graph.nodes.some((node) => (node.kind ?? null) === null)) return preparing;
  if (subject?.kind === "no_editor_view") return <PortPlaceholder title="No scene before the change" explanation={`Without the change, ${compTab.display_name} has no Scene Render drawing a scene.`} data-scene-state="no_scene_before" />;
  return (
    <SceneOfTheTab key={compBefore} connection={connection} compTab={{ comp: compBefore, display_name: `${compTab.display_name} before the change` }} graphReading={graphReading} subject={subject} projectFolder={projectFolder} seen={{ ...seen, isOnlyLookedAt: true }} />
  );
}

const BEFORE_AND_AFTER = [
  { choice: "before", label: "Before" },
  { choice: "after", label: "After" },
] as const satisfies readonly { choice: BeforeOrAfter; label: string }[];

/** Watches nothing, for the Scene view while no project is open. */
const watchNoGraph = (): StopWatching => () => undefined;

/** What watches the graph of the comp `compId`, or nothing for `null`. */
function useGraphOfTheComp(connection: TatoAppViewConnection, compId: string | null): (listener: (reading: CompGraphReading) => void) => StopWatching {
  return useCallback((listener: (reading: CompGraphReading) => void): StopWatching => (compId === null ? watchNoGraph() : connection.watchCompGraph(compId, listener)), [connection, compId]);
}

/**
 * The Scene view: the scene running into the open project's Scene Render, or the one the person chose where it has several,
 * drawn by the runtime from a camera the view orbits, pans and zooms, with one gizmo on the prim a press picks, for the tool
 * the toolbar or its key, Q, W, E or R, has chosen; a press on an object a node adds selects the node. While an agent's
 * change waits to be accepted or undone, Before shows the same scene, from the same camera, without the newest such change.
 */
export function SceneView({ connection }: { connection: TatoAppViewConnection }) {
  const activeCompTab = useViewReadingSoFar(connection.watchActiveCompTab);
  const [tool, setTool] = useState<SceneTool>("select");
  // The Scene Render chosen in each project, by the project's id; a project with none chosen shows its first.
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
  const compTab = activeCompTab.kind === "read" ? activeCompTab.reading : null;
  const compId = compTab?.comp ?? null;
  const graphReading = useViewReading(useGraphOfTheComp(connection, compId));
  const openProject = useViewReading(connection.watchOpenProject);
  const projectFolder = openProject?.kind === "read" ? openProject.open_project.project.folder : null;
  const { change, beforeOrAfter, chooseBeforeOrAfter, before } = useTheProjectBeforeTheNewestChange(connection, projectFolder, graphReading?.kind === "read" ? (graphReading.graph.asset ?? null) : null);
  // Where each Scene Render is looked at from, kept as the view goes between before a change and after it.
  const [cameras, setCameras] = useState<Readonly<Record<string, OrbitCamera>>>({});
  const cameraOf = useCallback((rendererId: string) => cameras[rendererId] ?? FIRST_ORBIT_CAMERA, [cameras]);
  const moveTheCameraOf = useCallback(
    (rendererId: string, moved: (before: OrbitCamera) => OrbitCamera) => setCameras((held) => ({ ...held, [rendererId]: moved(held[rendererId] ?? FIRST_ORBIT_CAMERA) })),
    [],
  );
  const [throughCameras, setThroughCameras] = useState<Readonly<Record<string, string | null>>>({});
  const throughCameraOf = useCallback((rendererId: string) => throughCameras[rendererId] ?? null, [throughCameras]);
  const lookThroughACamera = useCallback((rendererId: string, path: string | null) => setThroughCameras((held) => ({ ...held, [rendererId]: path })), []);
  const [shown, show] = useWhatIsShownWithTheScene(connection);
  const seen: HowTheSceneIsSeen = { tool, cameraOf, moveTheCameraOf, throughCameraOf, lookThroughACamera, shown };
  const subject = compId === null || graphReading?.kind !== "read" ? null : sceneViewSubjectOf(graphReading.graph, chosenRenderers[compId] ?? null);
  const rendererMenu =
    compId !== null && subject !== null && subject.kind !== "no_editor_view" && subject.renderers.length > 1 ? (
      <RendererMenu renderers={subject.renderers} shown={subject.renderer} onChosen={(rendererId) => setChosenRenderers((before) => ({ ...before, [compId]: rendererId }))} />
    ) : null;
  const [cameraRefusal, showTheCameraRefusalOf] = useRefusalOfTheLatestAsk();
  const cameraMenu =
    compId !== null && subject?.kind === "scene" && graphReading?.kind === "read" && projectFolder !== null && beforeOrAfter !== "before" ? (
      <CamerasOfTheScene connection={connection} comp={compId} graph={graphReading.graph} projectFolder={projectFolder} subject={subject} seen={seen} showTheRefusalOf={showTheCameraRefusalOf} />
    ) : null;
  const body =
    activeCompTab.kind === "not_read_yet" ? null : compTab === null ? (
      <PortPlaceholder title="No comp is open" explanation="Double-click a comp in the outliner to see its scene here." data-scene-state="no_tab" />
    ) : beforeOrAfter === "before" ? (
      <SceneBeforeAChange connection={connection} compTab={compTab} reading={before} chosenRenderer={subject !== null && subject.kind !== "no_editor_view" ? subject.renderer.id : null} projectFolder={projectFolder} seen={seen} />
    ) : (
      <SceneOfTheTab key={compTab.comp} connection={connection} compTab={compTab} graphReading={graphReading} subject={subject} projectFolder={projectFolder} seen={seen} />
    );
  const beforeAndAfter =
    change === null ? null : (
      <SegmentedChoiceControl label={`Before or after: ${change.request_text}`} choices={BEFORE_AND_AFTER} chosen={beforeOrAfter} onChosen={chooseBeforeOrAfter} dataAttributeOfEachSegment="data-scene-before-or-after" />
    );
  return (
    <SceneFrame connection={connection} tool={tool} onToolChosen={setTool} beforeOrAfter={beforeAndAfter} shownButtons={subject?.kind === "scene" ? <ShownWithTheSceneButtons renderer={subject.renderer} shown={shown} onShown={show} /> : null} rendererMenu={rendererMenu} cameraMenu={cameraMenu}>
      <RefusalOfTheLatestAskBar refusal={cameraRefusal} />
      {body}
    </SceneFrame>
  );
}
