// An object of a scene carried by a drag, from a row of the node holding it to a stream graph's canvas, which makes a
// Model node for it where the drag is let go. Each view is a frame of its own on the window's origin, so the drag carries
// the object as data under a media type of its own. While a drag is held over, only the media types it carries can be
// read, so it carries the object's name in a second media type too, written in hexadecimal digits, which a media type's
// lowercasing keeps.

import { jsonObjectMembersOf } from "../../studio_readings";

/** The media type a drag carries a scene object under, as JSON. */
const SCENE_OBJECT_DRAG_MEDIA_TYPE = "application/x-tatolab-scene-object";
/** The start of the media type a drag carries the object's name in. */
const SCENE_OBJECT_NAME_MEDIA_TYPE_START = "application/x-tatolab-scene-object-name.";

/** An object of a scene: the row at `path` of the node `node` in the stream `stream`, named `name`. */
export interface SceneObjectOnTheDrag {
  stream: string;
  node: string;
  path: string;
  name: string;
}

const nameWrittenInHex = (name: string): string => [...new TextEncoder().encode(name)].map((byte) => byte.toString(16).padStart(2, "0")).join("");

function nameReadFromHex(hex: string): string | null {
  if (!/^(?:[0-9a-f]{2})+$/.test(hex)) return null;
  const bytes = Uint8Array.from(hex.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16));
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

/** Put `object` on the drag `dataTransfer` starts, for a Model node to be made for it where it is let go. */
export function putTheSceneObjectOnTheDrag(dataTransfer: DataTransfer, object: SceneObjectOnTheDrag): void {
  dataTransfer.setData(SCENE_OBJECT_DRAG_MEDIA_TYPE, JSON.stringify(object));
  dataTransfer.setData(`${SCENE_OBJECT_NAME_MEDIA_TYPE_START}${nameWrittenInHex(object.name)}`, object.name);
  dataTransfer.effectAllowed = "copyLink";
}

/** The name of the scene object the drag `dataTransfer` carries, readable while it is held over; `null` for a drag carrying none. */
export function nameOfTheSceneObjectTheDragCarries(dataTransfer: DataTransfer): string | null {
  if (!dataTransfer.types.includes(SCENE_OBJECT_DRAG_MEDIA_TYPE)) return null;
  const nameType = dataTransfer.types.find((type) => type.startsWith(SCENE_OBJECT_NAME_MEDIA_TYPE_START));
  return (nameType === undefined ? null : nameReadFromHex(nameType.slice(SCENE_OBJECT_NAME_MEDIA_TYPE_START.length))) ?? "";
}

/** The scene object the drag `dataTransfer` carries, once let go; `null` for a drag carrying none, or not one of these. */
export function theSceneObjectTheDragCarries(dataTransfer: DataTransfer): SceneObjectOnTheDrag | null {
  const carried = dataTransfer.getData(SCENE_OBJECT_DRAG_MEDIA_TYPE);
  if (carried === "") return null;
  let object: unknown;
  try {
    object = JSON.parse(carried);
  } catch {
    return null;
  }
  const { stream, node, path, name } = jsonObjectMembersOf(object);
  return typeof stream === "string" && typeof node === "string" && typeof path === "string" && typeof name === "string" ? { stream, node, path, name } : null;
}
