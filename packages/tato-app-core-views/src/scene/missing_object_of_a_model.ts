// A Model driving a part of its scene that the scene no longer holds, as when the object was renamed or taken out of the
// file: the part, the scene file it was looked for in, and the objects now in its place, read from the contents rows of
// the node at the start of the chain the Model's scene runs along. The runtime says so too, in the Model's not-ready
// words; this is what the window shows of it where it happens, with the objects there now to choose from.

import type { ProjectAsset, StreamGraph, StreamGraphNode } from "@tatolab/tato-app-view-sdk/studio_readings";
import { jsonObjectMembersOf } from "@tatolab/tato-app-view-sdk/studio_readings";
import { nodeTitle } from "../shared/node_words";
import { ADDED_PRIM, partTheModelDrives, sceneChainInto } from "./scene_view_subject";

/** The input of a Scene node naming the scene file it opens, as `{"asset": <uuid>}`. */
const SCENE_FILE_INPUT = "scene";

/** An object a Model's part could be set to: its name and its path from the top of the scene. */
export interface ObjectInThePlaceOfAPart {
  readonly name: string;
  readonly path: string;
}

/** A Model's part missing from its scene, the file it was looked for in, and the objects now under its nearest parent the scene holds. */
export interface MissingObjectOfAModel {
  readonly model: StreamGraphNode;
  /** The node at the start of the Model's chain, whose contents rows the part was looked for among. */
  readonly holder: StreamGraphNode;
  readonly part: string;
  /** The part's last name, as `Lens` of `/World/Face/Lens`. */
  readonly name: string;
  /** The scene file's name, as `glasses.usdz`; the holder's title where the file is not known. */
  readonly file: string;
  /** The nearest parent of the part the scene holds, `/` for none. */
  readonly parent: string;
  /** The objects directly under `parent`, in the scene's order. */
  readonly objectsThere: readonly ObjectInThePlaceOfAPart[];
}

/** The last name of `path`, as `Lens` of `/World/Face/Lens`. */
export function lastNameOf(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

/** The name of the file `holder` opens, by the asset its scene input names among `assets`; `null` where it names none listed. */
function sceneFileNameOf(holder: StreamGraphNode, assets: readonly ProjectAsset[]): string | null {
  const { asset } = jsonObjectMembersOf(holder.ports.inputs.find((port) => port.name === SCENE_FILE_INPUT)?.value ?? null);
  const listed = typeof asset === "string" ? assets.find((candidate) => candidate.asset === asset) : undefined;
  return listed === undefined ? null : lastNameOf(listed.path);
}

/**
 * The part `model` drives that its scene does not hold, while the runtime reports the Model passes the scene on
 * unchanged; `null` for a node driving no part, one at work, one driving an object a Model before it adds, which the
 * holder's rows never list, or one whose chain starts at a node with no contents rows to look among, as one not running yet.
 */
export function missingObjectOfTheModel(graph: Pick<StreamGraph, "nodes" | "links">, model: StreamGraphNode, assets: readonly ProjectAsset[]): MissingObjectOfAModel | null {
  const part = partTheModelDrives(model);
  if (part === null || part === ADDED_PRIM || part.startsWith(`${ADDED_PRIM}/`) || (model.components.not_ready_because ?? null) === null) return null;
  const holder = sceneChainInto(graph, model)[0];
  const rows = holder?.components.contents ?? [];
  if (holder === undefined || rows.length === 0) return null;
  const held = new Set(rows.map((row) => row.path));
  if (held.has(part)) return null;
  let parent = part.slice(0, part.lastIndexOf("/")) || "/";
  while (parent !== "/" && !held.has(parent)) parent = parent.slice(0, parent.lastIndexOf("/")) || "/";
  const under = parent === "/" ? "/" : `${parent}/`;
  const objectsThere = rows.filter((row) => row.path.startsWith(under) && !row.path.slice(under.length).includes("/")).map((row) => ({ name: lastNameOf(row.path), path: row.path }));
  return { model, holder, part, name: lastNameOf(part), file: sceneFileNameOf(holder, assets) ?? nodeTitle(holder.name, holder.type), parent, objectsThere };
}

/** Whether `graph` holds a Model driving a part while the runtime reports it passes the scene on unchanged, whose scene file's name is worth reading the project's assets for. */
export function holdsAModelWhosePartMayBeMissing(graph: Pick<StreamGraph, "nodes">): boolean {
  return graph.nodes.some((node) => partTheModelDrives(node) !== null && (node.components.not_ready_because ?? null) !== null);
}

/** What a missing part's Model card says, as `Lens not found in glasses.usdz`. */
export function missingObjectWords(missing: Pick<MissingObjectOfAModel, "name" | "file">): string {
  return `${missing.name} not found in ${missing.file}`;
}
