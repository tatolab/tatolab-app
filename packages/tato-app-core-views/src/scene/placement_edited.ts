// What a drag of the Scene view's gizmo edits: the pose of a prim the Scene node holds, as an edit of its
// contents, or the Place at of a Light or Scene Camera node, which adds its light or camera where that transform puts it. Either way each
// place the drag goes through is sent live, one at a time, the newest in place of any still waiting, so the
// picture and its shadows follow the drag, and the release is sent as one commit, so one drag is one undo step.

import type { GraphAddress, InputAddress } from "@tatolab/tato-app-view-sdk/pin_model/node_inputs";
import { setNodeInputValueAction } from "@tatolab/tato-app-view-sdk/pin_model/input_value_actions";
import { createInputValueSender } from "@tatolab/tato-app-view-sdk/pin_services/input_value_sender";
import type { CompGraph, CompGraphAction, CompGraphNode, JsonValue } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { GraphTransactionSending, ViewAskDone } from "@tatolab/tato-app-view-sdk";
import { linkedEndsOfThePort, type LinkedEndOfAPort } from "../properties/properties_graph_edits";
import { primPropertiesEdit, primPropertyEdit } from "../properties/prim_properties_listed";
import { nodeTitle } from "../shared/node_words";
import { poseEditOfTheDrag, poseMovedTo, primPoseOf, type GizmoDrag, type GizmoPlacement, type GizmoTool, type PrimPose } from "./scene_gizmo";
import { MODEL_INPUTS, modelDrivingTheRow, type ObjectOfANode } from "./scene_view_subject";
import { columnsOf, eulerAnglesOfTheRotation, lengthOf, matrixOfTheColumns, normalized, type Vector } from "./vectors";

/** The input of a Light or a Scene Camera node that places what it adds in the world. */
export const PLACE_INPUT = "place_at";
/** How far apart two numbers a node reports may be, of their size or of one, and still be the same place, as a node keeps fewer digits than are sent. */
const AS_GOOD_AS_THE_SAME = 1e-4;
const DECIMALS_SENT = 6;

/** What the gizmo on the selected prim edits. */
export interface PlacementEdited {
  readonly path: string;
  readonly pose: PrimPose;
  readonly placement: GizmoPlacement;
  /** Whether `pose` is only another way of writing `placement`, as it is for a light or a camera a node adds. */
  readonly is_pose_the_placement: boolean;
  /** What drives the part of the pose `tool` edits, in words such as "Driven by beat › phase"; `null` where nothing does, and a drag may edit it. */
  drivenBy(tool: GizmoTool): string | null;
  /** The value an edit puts it where `drag` has it with. */
  valueOf(drag: GizmoDrag): JsonValue;
  /** The value a live edit puts it back where `drag` began with. */
  valueBefore(drag: GizmoDrag): JsonValue;
  /** The edit setting the part `tool` edits to `value`. */
  editTo(tool: GizmoTool, value: JsonValue): CompGraphAction;
  /** The value `editOfTheWhole` puts it at `to` with, moved and turned at once; without `to`, back where it is now. */
  wholeValueAt(to?: GizmoPlacement): JsonValue;
  /** The edit placing the whole of it as `value` says. */
  editOfTheWhole(value: JsonValue): CompGraphAction;
}

function isPropertiesByName(value: JsonValue): value is { [name: string]: JsonValue } {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function driverWords(driver: LinkedEndOfAPort): string {
  return `Driven by ${nodeTitle(driver.node.name, driver.node.type)} › ${driver.port}`;
}

const POSE_PART_OF_THE_TOOL = { move: "translate", rotate: "rotate", scale: "scale" } as const satisfies Record<GizmoTool, keyof PrimPose>;

/** The pose whose translate, rotateXYZ and scale make `placement`; `null` for a placement flattened to nothing, which no pose is read from. */
function poseOfThePlacement({ pivot, axes }: GizmoPlacement): PrimPose | null {
  const scale: Vector = [lengthOf(axes[0]), lengthOf(axes[1]), lengthOf(axes[2])];
  if (scale.some((each) => each === 0)) return null;
  return { translate: pivot, rotate: eulerAnglesOfTheRotation(matrixOfTheColumns([normalized(axes[0]), normalized(axes[1]), normalized(axes[2])])), scale };
}

/** `placement` as a Transform pin holds it: 16 numbers, row by row, multiplying a column. */
export function transformOfThePlacement({ pivot, axes }: GizmoPlacement): number[] {
  const [x, y, z] = columnsOf(axes);
  // Adding 0 makes the −0 a rounding leaves a plain 0.
  return [...x, pivot[0], ...y, pivot[1], ...z, pivot[2], 0, 0, 0, 1].map((number) => Number(number.toFixed(DECIMALS_SENT)) + 0);
}

/** What places the prim `path` of `scene` over its own pose, in words: the wire into the Place at of the Model driving it, or the place set there; `null` where it keeps its own. */
function whatPlacesThePart(graph: Pick<CompGraph, "nodes" | "links">, scene: CompGraphNode, path: string): string | null {
  const model = modelDrivingTheRow(graph, scene, path);
  const placeAt = model?.ports.inputs.find((port) => port.name === MODEL_INPUTS.place_at);
  if (model === undefined || placeAt === undefined) return null;
  const driver = linkedEndsOfThePort(graph, model, "input", placeAt.name)[0];
  if (driver !== undefined) return driverWords(driver);
  return placeAt.value == null && placeAt.value_comes_from !== "wire" ? null : `Driven by ${nodeTitle(model.name, model.type)} › ${placeAt.name}`;
}

/** What a gizmo at `placement`, as the drawing node reports it, edits of the prim `path`; `null` for a prim no gizmo moves, as an object a node adds. */
export function placementEditedOf(graph: Pick<CompGraph, "nodes" | "links">, graphAddress: GraphAddress, scene: CompGraphNode, objects: readonly ObjectOfANode[], path: string, placement: GizmoPlacement): PlacementEdited | null {
  const placedByItsNode = objects.find((object) => (object.is_its === "light" || object.is_its === "camera") && object.path === path)?.node;
  if (placedByItsNode !== undefined) {
    const pose = poseOfThePlacement(placement);
    if (pose === null) return null;
    const address: InputAddress = { graph: graphAddress, node_id: placedByItsNode.id, input: PLACE_INPUT, member: null };
    const driver = linkedEndsOfThePort(graph, placedByItsNode, "input", PLACE_INPUT)[0];
    return {
      path,
      pose,
      placement,
      is_pose_the_placement: true,
      drivenBy: () => (driver === undefined ? null : driverWords(driver)),
      valueOf: (drag) => transformOfThePlacement(drag.placement),
      // A live value holds over the saved one until a live `null` takes it off.
      valueBefore: () => null,
      editTo: (_tool, value) => setNodeInputValueAction(address, value),
      wholeValueAt: (to) => (to === undefined ? null : transformOfThePlacement(to)),
      editOfTheWhole: (value) => setNodeInputValueAction(address, value),
    };
  }
  const pose = primPoseOf(scene, path);
  if (pose === null) return null;
  const where = { project_folder: graphAddress.project_folder, comp_asset: graphAddress.comp_asset, node_id: scene.id, path };
  const placedBy = whatPlacesThePart(graph, scene, path);
  return {
    path,
    pose,
    placement,
    is_pose_the_placement: false,
    drivenBy: () => placedBy,
    valueOf: (drag) => poseEditOfTheDrag(drag).value,
    valueBefore: (drag) => [...drag.began_at.pose[POSE_PART_OF_THE_TOOL[drag.tool]]],
    editTo: (tool, value) => primPropertyEdit(where, POSE_PART_OF_THE_TOOL[tool], value),
    wholeValueAt: (to) => {
      const { translate, rotate } = to === undefined ? pose : poseMovedTo(pose, placement, to);
      return { translate: [...translate], rotate: [...rotate] };
    },
    editOfTheWhole: (value) => primPropertiesEdit(where, isPropertiesByName(value) ? value : {}),
  };
}

function isAsGoodAsTheSame(before: Vector, after: Vector): boolean {
  return before.every((each, axis) => Math.abs(each - (after[axis] ?? 0)) <= AS_GOOD_AS_THE_SAME * Math.max(1, Math.abs(each)));
}

/** Whether the nodes report `edited` where a drag released at `pose` and `placement` left it. */
export function isReportedWhereItWasLeft(edited: PlacementEdited, pose: PrimPose, placement: GizmoPlacement): boolean {
  const isPlacedThere = isAsGoodAsTheSame(edited.placement.pivot, placement.pivot) && edited.placement.axes.every((axis, index) => isAsGoodAsTheSame(axis, placement.axes[index] ?? axis));
  return isPlacedThere && (edited.is_pose_the_placement || (["translate", "rotate", "scale"] as const).every((part) => isAsGoodAsTheSame(edited.pose[part], pose[part])));
}

/** Sends the places one drag of `edited` goes through. */
export interface DragSending {
  /** Where `drag` has it now, sent live. */
  move(drag: GizmoDrag): void;
  /** Where `drag` ends, sent as one commit, answered once it is applied or refused. */
  release(drag: GizmoDrag): Promise<ViewAskDone>;
  /** Back to where `drag` began, recorded nowhere; nothing is sent where the drag sent nothing. */
  cancel(drag: GizmoDrag): void;
}

/** The edits of one gesture on their way: the values it goes through live, the newest in place of any still waiting, then where it ends as one commit. */
export interface GestureSending {
  live(value: JsonValue): void;
  /** Answered once it is applied or refused. */
  commit(value: JsonValue): Promise<ViewAskDone>;
  /** Back to `value`, where the gesture began, recorded nowhere; nothing is sent where it sent nothing. */
  cancel(value: JsonValue): void;
}

/** The sending of one gesture through `send`, each value as the edit `editTo` makes of it, its commit under `idempotencyKey`. */
export function sendingOfAGesture(editTo: (value: JsonValue) => CompGraphAction, idempotencyKey: string, send: (edit: CompGraphAction, sending: GraphTransactionSending) => Promise<ViewAskDone>): GestureSending {
  let hasSentLive = false;
  let answerTheCommit: (answer: ViewAskDone) => void = () => undefined;
  const sender = createInputValueSender(
    ({ mode, value }) => send(editTo(value), { mode, idempotencyKey: mode === "commit" ? idempotencyKey : null }).then((answer) => (answer.kind === "refused" ? answer : { kind: "applied" })),
    {
      onWriteAnswered: (write, answer) => {
        if (write.mode === "commit") answerTheCommit(answer.kind === "refused" ? answer : { kind: "done" });
      },
      onSettled: () => undefined,
    },
  );
  return {
    live: (value) => {
      hasSentLive = true;
      sender.sendLive(value);
    },
    commit: (value) =>
      new Promise((resolve) => {
        answerTheCommit = resolve;
        sender.sendCommit(value, idempotencyKey);
      }),
    cancel: (value) => {
      if (hasSentLive) sender.sendLive(value);
    },
  };
}

/** The sending of one drag of `tool` on `edited` through `send`, its commit under `idempotencyKey`. */
export function sendingOfADrag(edited: PlacementEdited, tool: GizmoTool, idempotencyKey: string, send: (edit: CompGraphAction, sending: GraphTransactionSending) => Promise<ViewAskDone>): DragSending {
  const sending = sendingOfAGesture((value) => edited.editTo(tool, value), idempotencyKey, send);
  return {
    move: (drag) => sending.live(edited.valueOf(drag)),
    release: (drag) => sending.commit(edited.valueOf(drag)),
    cancel: (drag) => sending.cancel(edited.valueBefore(drag)),
  };
}
