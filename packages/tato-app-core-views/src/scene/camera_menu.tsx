import { FieldMenu, MenuGroup, MenuItem, MenuNote, MenuSeparator, MenuSingleChoiceGroup } from "@tatolab/tato-app-view-sdk/design_system/menus";
import { Video } from "lucide-react";
import type { CameraSeen } from "./editor_view_report";

const FREE_VIEW = "";
const FREE_VIEW_LABEL = "Free view";

/** A camera's name, the last part of its path. */
export function nameOfTheCamera(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

/** The menu of the scene's cameras: which the view looks through, or none, which the picture of the node titled `rendererTitle` is seen through, and adding one where the view looks from. */
export function CameraMenu({
  cameras,
  lookedThrough,
  onLookThrough,
  rendererTitle,
  whatChoosesItsCamera,
  onItsCameraChosen,
  onCameraAdded,
}: {
  cameras: readonly CameraSeen[];
  /** The path of the camera the view looks through, `null` while it looks freely. */
  lookedThrough: string | null;
  onLookThrough: (path: string | null) => void;
  rendererTitle: string;
  /** The words of what a wire feeds the node's camera from, which then can't be chosen here; `null` for none. */
  whatChoosesItsCamera: string | null;
  onItsCameraChosen: (path: string) => void;
  onCameraAdded: () => void;
}) {
  const words = lookedThrough === null ? FREE_VIEW_LABEL : nameOfTheCamera(lookedThrough);
  const choiceOf = (camera: CameraSeen) => ({ choice: camera.path, label: nameOfTheCamera(camera.path) });
  // The view sees in perspective alone, so it can't show an orthographic camera's picture.
  const inPerspective = cameras.filter((camera) => !camera.orthographic);
  return (
    <FieldMenu label={`Camera: ${words}`} words={words} size="compact" menuAlignment="end" data-scene-camera-menu="">
      <MenuGroup label="Look through">
        <MenuSingleChoiceGroup
          choices={[{ choice: FREE_VIEW, label: FREE_VIEW_LABEL }, ...inPerspective.map(choiceOf)]}
          chosen={lookedThrough ?? FREE_VIEW}
          onChosen={(path) => onLookThrough(path === FREE_VIEW ? null : path)}
          dataAttributeOfEachChoice="data-scene-look-through"
          closesTheMenuOnChoice
        />
      </MenuGroup>
      {cameras.length > 0 && (
        <>
          <MenuSeparator />
          <MenuGroup label={`Picture of ${rendererTitle}`}>
            {whatChoosesItsCamera !== null ? (
              <MenuNote>{whatChoosesItsCamera}</MenuNote>
            ) : (
              <MenuSingleChoiceGroup choices={cameras.map(choiceOf)} chosen={cameras.find((camera) => camera.looked_through)?.path ?? ""} onChosen={onItsCameraChosen} dataAttributeOfEachChoice="data-scene-renderer-camera" closesTheMenuOnChoice />
            )}
          </MenuGroup>
        </>
      )}
      <MenuSeparator />
      <MenuItem icon={Video} tooltip="Adds a Scene Camera node that sees what the view shows" onChosen={onCameraAdded} data-scene-add-camera="">
        Add a camera here
      </MenuItem>
    </FieldMenu>
  );
}
