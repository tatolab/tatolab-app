import { ActionButton } from "@tatolab/tato-app-view-sdk/design_system/action_button";
import { PendingActionWords } from "@tatolab/tato-app-view-sdk/design_system/pending_action_words";
import { SegmentedChoiceControl, type SegmentedChoice } from "@tatolab/tato-app-view-sdk/design_system/segmented_choice_control";
import { RefusalLine } from "@tatolab/tato-app-view-sdk/design_system/refusal_line";
import { TextField } from "@tatolab/tato-app-view-sdk/design_system/text_field";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import type { NodeFileCreating, NodeFileStartingPoint } from "@tatolab/tato-app-view-sdk/studio_readings";
import { nodeFileAskedForFromTheTypedPath } from "./node_file_asked_for";

/** What the New node file field holds as it opens: the folder the runtime's node files usually sit in. */
const NEW_NODE_FILE_PATH_TO_START_FROM = "nodes/";

const STARTING_POINT_CHOICES: readonly SegmentedChoice<NodeFileStartingPoint>[] = [
  { choice: "python_node", label: "Python node" },
  { choice: "picture_effect", label: "Picture effect" },
];

const WHAT_EACH_STARTING_POINT_MAKES: Record<NodeFileStartingPoint, string> = {
  python_node: "A Python function that takes pictures in and hands pictures on.",
  picture_effect: "A short shader the GPU runs for every pixel, with one setting to turn.",
};

/** The New node file form: what the node starts from and a path in the open project, created from the runtime's node template and handed to `onCreated` with the node type it declares; a refusal in the runtime's words. */
export function NewNodeFileForm({
  connection,
  projectFolder,
  layout = "under_a_header",
  onCreated,
  onClosed,
}: {
  connection: Pick<TatoAppViewConnection, "createNodeFile">;
  /** The open project's folder, absolute, which the typed path is inside. */
  projectFolder: string;
  /** Under a view's header, ruled off from what is below it; or the whole body of a dialog, which gives it its room. */
  layout?: "under_a_header" | "in_a_dialog";
  onCreated: (created: Extract<NodeFileCreating, { kind: "created" }>) => void;
  onClosed: () => void;
}) {
  const pathFieldId = useId();
  const refusalId = useId();
  const formElement = useRef<HTMLDivElement>(null);
  const focusThePathField = () => {
    const pathField = formElement.current?.querySelector("input") ?? null;
    pathField?.focus();
    pathField?.setSelectionRange(pathField.value.length, pathField.value.length);
  };
  useEffect(focusThePathField, []);
  const [pathInTheProject, setPathInTheProject] = useState(NEW_NODE_FILE_PATH_TO_START_FROM);
  const [startingPoint, setStartingPoint] = useState<NodeFileStartingPoint>("python_node");
  const [creationRefusal, setCreationRefusal] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const nodeFileAskedFor = nodeFileAskedForFromTheTypedPath(projectFolder, pathInTheProject);
  const createIt = () => {
    if (nodeFileAskedFor.kind !== "file" || isCreating) return;
    setIsCreating(true);
    setCreationRefusal(null);
    void connection.createNodeFile(nodeFileAskedFor.file, startingPoint).then((nodeFileCreating) => {
      setIsCreating(false);
      if (nodeFileCreating.kind === "not_created") {
        setCreationRefusal(nodeFileCreating.because);
        focusThePathField();
        return;
      }
      onCreated(nodeFileCreating);
    });
  };
  const closeUnlessCreating = () => {
    if (!isCreating) onClosed();
  };
  const answerTheKeyInTheForm = (keyboardEvent: KeyboardEvent<HTMLDivElement>) => {
    if (keyboardEvent.nativeEvent.isComposing) return;
    if (keyboardEvent.key === "Escape") closeUnlessCreating();
    if (keyboardEvent.key !== "Enter" || !(keyboardEvent.target instanceof HTMLInputElement)) return;
    keyboardEvent.preventDefault();
    createIt();
  };
  return (
    <div ref={formElement} className={layout === "under_a_header" ? "shrink-0 border-b px-3 py-2" : undefined} onKeyDown={answerTheKeyInTheForm} data-new-node-file-form="">
      <SegmentedChoiceControl label="What the new node starts from" choices={STARTING_POINT_CHOICES} chosen={startingPoint} onChosen={setStartingPoint} dataAttributeOfEachSegment="data-new-node-file-starting-point" />
      <p className="pt-1 pb-2 text-2xs text-fg-3" data-new-node-file-starting-point-words="">
        {WHAT_EACH_STARTING_POINT_MAKES[startingPoint]}
      </p>
      <label htmlFor={pathFieldId} className="block pb-1 text-2xs text-fg-3">
        Path in the project
      </label>
      <TextField
        id={pathFieldId}
        label="Path of the new node file in the project"
        text={pathInTheProject}
        onTextChanged={(typedPath) => {
          setPathInTheProject(typedPath);
          setCreationRefusal(null);
        }}
        isMachineWord
        isRequired
        isRefused={creationRefusal !== null}
        describedBy={creationRefusal === null ? undefined : refusalId}
        placeholder="nodes/invert.py"
        className="w-full"
        data-new-node-file-path=""
      />
      {creationRefusal !== null && (
        <div id={refusalId}>
          <RefusalLine layout="under_field" lead="Didn't create the file:" words={creationRefusal} data-new-node-file-refusal="" />
        </div>
      )}
      <div className="flex items-center justify-end gap-2 pt-2">
        <ActionButton appearance="quiet" size="small" isDisabled={isCreating} onPressed={closeUnlessCreating} data-new-node-file-action="cancel">
          Cancel
        </ActionButton>
        {isCreating && <PendingActionWords words="Creating…" />}
        <ActionButton
          appearance="primary"
          size="small"
          tooltip="Made from the runtime's node template"
          disabledReason={isCreating ? "Creating the file…" : nodeFileAskedFor.kind === "not_named" ? nodeFileAskedFor.why : null}
          onPressed={createIt}
          data-new-node-file-action="create"
        >
          Create
        </ActionButton>
      </div>
    </div>
  );
}
