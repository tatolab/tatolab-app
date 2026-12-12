// The runtime's answers about a queued stream action: `create_project`, `open_project` and `reload_project`, which answer
// at once with the action they queued, `describe_project_action`, which follows it to its end, and
// `cancel_project_action`, which ends it early.

import type { ControlOperationResult } from "./tatolab_runtime_control_operation_call.js";
import type {
  ProjectCreationQueued,
  ProjectStreamActionQueued,
  StreamActionCancelAnswer,
  StreamActionDescription,
  StreamActionVenvSync,
  StreamActionVenvSyncPackage,
  ProjectTakenInByAnAction,
} from "../shared/tatolab_backend_contract.js";
import {
  arrayOrEmpty,
  everyOneRead,
  jsonObject,
  type JsonObjectOnTheWire,
  optionalObject,
  optionalText,
  optionalUnsignedInteger,
  requiredText,
  requiredUnsignedInteger,
} from "./json_on_the_wire.js";
import { failedWith, succeeded, type Result } from "./result.js";

function jsonObjectOfTheRuntimesAnswer(answerName: string, answer: unknown): Result<JsonObjectOnTheWire, string> {
  return jsonObject(answer, `the ${answerName} answer`);
}

function readOrSayWhy<ReadValue>(answerName: string, read: Result<ReadValue, string>): Result<ReadValue, string> {
  return read.ok ? read : failedWith(`the runtime's ${answerName} result could not be read: ${read.failure}`);
}

/** A `create_project` tool result read field for field; unknown fields are ignored. */
export function projectCreationQueuedFromTheCreateProjectToolResult(operationResult: ControlOperationResult<"create_project">): Result<ProjectCreationQueued, string> {
  const toolResult = jsonObjectOfTheRuntimesAnswer("create_project", operationResult);
  if (!toolResult.ok) return readOrSayWhy("create_project", toolResult);
  const action = requiredText(toolResult.value, "action");
  if (!action.ok) return readOrSayWhy("create_project", action);
  const projectId = requiredText(toolResult.value, "project_id");
  if (!projectId.ok) return readOrSayWhy("create_project", projectId);
  const projectDirectory = requiredText(toolResult.value, "project_directory");
  if (!projectDirectory.ok) return readOrSayWhy("create_project", projectDirectory);
  return succeeded({ action: action.value, project_id: projectId.value, project_directory: projectDirectory.value });
}

/** A runtime tool that queues an action on an open or closed project and answers the action beside the project's folder. */
export type ProjectStreamActionToolName = "open_project" | "reload_project";

/** An `open_project` or `reload_project` tool result, named by `toolName`, read field for field; unknown fields are ignored. */
export function projectStreamActionQueuedFromTheToolResult(
  toolName: ProjectStreamActionToolName,
  operationResult: unknown,
): Result<ProjectStreamActionQueued, string> {
  const toolResult = jsonObjectOfTheRuntimesAnswer(toolName, operationResult);
  if (!toolResult.ok) return readOrSayWhy(toolName, toolResult);
  const action = requiredText(toolResult.value, "action");
  if (!action.ok) return readOrSayWhy(toolName, action);
  const projectDirectory = requiredText(toolResult.value, "project_directory");
  if (!projectDirectory.ok) return readOrSayWhy(toolName, projectDirectory);
  return succeeded({ action: action.value, project_directory: projectDirectory.value });
}

function projectTakenInOnTheWire(projectOnTheWire: unknown): Result<ProjectTakenInByAnAction, string> {
  const streamTakenIn = jsonObject(projectOnTheWire, "a project of the action");
  if (!streamTakenIn.ok) return streamTakenIn;
  const projectId = requiredText(streamTakenIn.value, "project_id");
  if (!projectId.ok) return projectId;
  const displayName = requiredText(streamTakenIn.value, "display_name");
  if (!displayName.ok) return displayName;
  const state = optionalText(streamTakenIn.value, "state");
  if (!state.ok) return state;
  return succeeded({ project_id: projectId.value, display_name: displayName.value, state: state.value });
}

function streamActionDescriptionOnTheWireRead(descriptionOnTheWire: JsonObjectOnTheWire): Result<StreamActionDescription, string> {
  const action = requiredText(descriptionOnTheWire, "action");
  if (!action.ok) return action;
  const projectDirectory = requiredText(descriptionOnTheWire, "project_directory");
  if (!projectDirectory.ok) return projectDirectory;
  const kind = requiredText(descriptionOnTheWire, "kind");
  if (!kind.ok) return kind;
  const state = requiredText(descriptionOnTheWire, "state");
  if (!state.ok) return state;
  const step = optionalText(descriptionOnTheWire, "step");
  if (!step.ok) return step;
  const projectsOnTheWire = arrayOrEmpty(descriptionOnTheWire, "projects");
  if (!projectsOnTheWire.ok) return projectsOnTheWire;
  const projects = everyOneRead(projectsOnTheWire.value, projectTakenInOnTheWire);
  if (!projects.ok) return projects;
  const failedBecause = optionalText(descriptionOnTheWire, "failed_because");
  if (!failedBecause.ok) return failedBecause;
  const venvSyncOnTheWire = optionalObject(descriptionOnTheWire, "venv_sync");
  if (!venvSyncOnTheWire.ok) return venvSyncOnTheWire;
  const venvSync = venvSyncOnTheWire.value === null ? succeeded(null) : venvSyncOnTheWireRead(venvSyncOnTheWire.value);
  if (!venvSync.ok) return venvSync;
  return succeeded({
    action: action.value,
    project_directory: projectDirectory.value,
    kind: kind.value,
    state: state.value,
    step: step.value,
    projects: projects.value,
    failed_because: failedBecause.value,
    venv_sync: venvSync.value,
  });
}

/** A `describe_project_action` tool result read field for field; unknown fields are ignored. */
export function streamActionDescriptionFromTheDescribeStreamActionToolResult(operationResult: ControlOperationResult<"describe_project_action">): Result<StreamActionDescription, string> {
  const toolResult = jsonObjectOfTheRuntimesAnswer("describe_project_action", operationResult);
  if (!toolResult.ok) return readOrSayWhy("describe_project_action", toolResult);
  return readOrSayWhy("describe_project_action", streamActionDescriptionOnTheWireRead(toolResult.value));
}

function venvSyncPackageOnTheWireRead(packageOnTheWire: unknown): Result<StreamActionVenvSyncPackage, string> {
  const venvSyncPackage = jsonObject(packageOnTheWire, "a package of the venv sync");
  if (!venvSyncPackage.ok) return venvSyncPackage;
  const name = requiredText(venvSyncPackage.value, "name");
  if (!name.ok) return name;
  const version = optionalText(venvSyncPackage.value, "version");
  if (!version.ok) return version;
  const kind = requiredText(venvSyncPackage.value, "kind");
  if (!kind.ok) return kind;
  const state = requiredText(venvSyncPackage.value, "state");
  if (!state.ok) return state;
  const downloadSizeBytes = optionalUnsignedInteger(venvSyncPackage.value, "download_size_bytes");
  if (!downloadSizeBytes.ok) return downloadSizeBytes;
  return succeeded({ name: name.value, version: version.value, kind: kind.value, state: state.value, download_size_bytes: downloadSizeBytes.value });
}

function venvSyncOnTheWireRead(venvSyncOnTheWire: JsonObjectOnTheWire): Result<StreamActionVenvSync, string> {
  const phase = requiredText(venvSyncOnTheWire, "phase");
  if (!phase.ok) return phase;
  const packagesResolved = optionalUnsignedInteger(venvSyncOnTheWire, "packages_resolved");
  if (!packagesResolved.ok) return packagesResolved;
  const packagesPrepared = optionalUnsignedInteger(venvSyncOnTheWire, "packages_prepared");
  if (!packagesPrepared.ok) return packagesPrepared;
  const packagesInstalled = optionalUnsignedInteger(venvSyncOnTheWire, "packages_installed");
  if (!packagesInstalled.ok) return packagesInstalled;
  const downloadsStarted = requiredUnsignedInteger(venvSyncOnTheWire, "downloads_started");
  if (!downloadsStarted.ok) return downloadsStarted;
  const downloadsDone = requiredUnsignedInteger(venvSyncOnTheWire, "downloads_done");
  if (!downloadsDone.ok) return downloadsDone;
  const packagesOnTheWire = arrayOrEmpty(venvSyncOnTheWire, "packages");
  if (!packagesOnTheWire.ok) return packagesOnTheWire;
  const packages = everyOneRead(packagesOnTheWire.value, venvSyncPackageOnTheWireRead);
  if (!packages.ok) return packages;
  return succeeded({
    phase: phase.value,
    packages_resolved: packagesResolved.value,
    packages_prepared: packagesPrepared.value,
    packages_installed: packagesInstalled.value,
    downloads_started: downloadsStarted.value,
    downloads_done: downloadsDone.value,
    packages: packages.value,
  });
}

/** A `cancel_project_action` tool result read field for field; unknown fields are ignored. */
export function streamActionCancelAnswerFromTheCancelStreamActionToolResult(operationResult: ControlOperationResult<"cancel_project_action">): Result<StreamActionCancelAnswer, string> {
  const toolResult = jsonObjectOfTheRuntimesAnswer("cancel_project_action", operationResult);
  if (!toolResult.ok) return readOrSayWhy("cancel_project_action", toolResult);
  const action = requiredText(toolResult.value, "action");
  if (!action.ok) return readOrSayWhy("cancel_project_action", action);
  const state = requiredText(toolResult.value, "state");
  if (!state.ok) return readOrSayWhy("cancel_project_action", state);
  return succeeded({ action: action.value, state: state.value });
}
