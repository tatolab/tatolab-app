// What the runtime's `list_open_projects` answers: every open project it holds, with where it came
// from, its state, its condition, the action and step it is in, and whether its time is held; and
// what its `list_comps` answers of each project: the comps Studio opens a tab of, each listed as the
// project that runs it is, and the comps an import brings.

import type { CompOfAnImportedProject, ListedComp } from "../shared/tatolab_backend_contract.js";
import { arrayOrEmpty, everyOneRead, jsonObject, type JsonObjectOnTheWire, optionalObject, optionalText, optionalUnsignedInteger, requiredText, trueOrFalseOrDefault } from "./json_on_the_wire.js";
import { failedWith, succeeded, type Result } from "./result.js";
import { projectConditionOnTheWire } from "./project_condition_on_the_wire.js";

/** Where an open project sits, as `list_open_projects` answers its `location`: `project_directory` and its project's UUID as `project`. */
export type ListedProjectLocation = { project_directory: string; project: string };

/** One open project `list_open_projects` lists, read as Studio lists each of its comps: everything but the comp it is. */
export type ListedProject = Omit<ListedComp, "comp" | "display_name" | "location"> & { display_name: string; location: ListedProjectLocation | null };

function projectLocationOnTheWire(location: JsonObjectOnTheWire): Result<ListedProjectLocation, string> {
  const projectDirectory = requiredText(location, "project_directory");
  if (!projectDirectory.ok) return projectDirectory;
  const project = requiredText(location, "project");
  if (!project.ok) return project;
  return succeeded({ project_directory: projectDirectory.value, project: project.value });
}

/** Every open project a `list_open_projects` tool result lists. A project's unknown state is kept as spelled, a `null` location is an earlier runtime's record, an absent `time_held` reads as not held, and unknown fields are ignored. */
export function listedProjectsFromTheListOpenProjectsToolResult(operationResult: unknown): Result<ListedProject[], string> {
  const listedProjects = listedProjectsFromTheParsedToolResult(operationResult);
  return listedProjects.ok ? listedProjects : failedWith(`the runtime's list_open_projects result could not be read: ${listedProjects.failure}`);
}

function listedProjectsFromTheParsedToolResult(operationResult: unknown): Result<ListedProject[], string> {
  const toolResult = jsonObject(operationResult, "the list_open_projects result");
  if (!toolResult.ok) return toolResult;
  const projects = toolResult.value["projects"];
  if (projects === undefined) return failedWith("missing field `projects`");
  if (!Array.isArray(projects)) return failedWith("`projects` is not an array");
  return everyOneRead(projects, listedProjectOnTheWire);
}

/** The project `listedProject` itself as Studio lists it while it names no comp: an earlier runtime's record, or a project whose comps were not read. */
export function theProjectListedAsItsOwnEntry(listedProject: ListedProject): ListedComp {
  return { comp: listedProject.project_id, ...listedProject, location: listedProject.location === null ? null : { ...listedProject.location, comp_asset: listedProject.location.project } };
}

/** Each comp of `listedProject` that a `list_comps` tool result lists, as Studio lists it: by its asset, under its own name, in the state of the project that runs it. */
export function listedCompsOfTheProject(listedProject: ListedProject, operationResult: unknown): Result<ListedComp[], string> {
  const location = listedProject.location;
  if (location === null) return succeeded([theProjectListedAsItsOwnEntry(listedProject)]);
  const comps = compsOnTheWire(operationResult);
  if (!comps.ok) return comps;
  return everyOneRead(comps.value, (compValue): Result<ListedComp, string> => {
    const comp = compOnTheWire(compValue);
    if (!comp.ok) return comp;
    const { comp_asset: compAsset, display_name: displayName } = comp.value;
    return succeeded({ comp: compAsset, ...listedProject, display_name: displayName, location: { ...location, comp_asset: compAsset } });
  });
}

/** Each comp an imported project brings that a `list_comps` tool result of its copy lists; one whose document does not read is left out, as nothing can place it. */
export function compsOfAnImportFromTheListCompsToolResult(operationResult: unknown): Result<CompOfAnImportedProject[], string> {
  const comps = compsOnTheWire(operationResult);
  if (!comps.ok) return comps;
  const compsRead = everyOneRead(comps.value, compOnTheWire);
  if (!compsRead.ok) return compsRead;
  return succeeded(compsRead.value.filter((comp) => comp.does_not_read_because === null).map(({ comp_asset, name, display_name }) => ({ comp_asset, name, display_name })));
}

function compsOnTheWire(operationResult: unknown): Result<unknown[], string> {
  const toolResult = jsonObject(operationResult, "the list_comps result");
  if (!toolResult.ok) return failedWith(`the runtime's list_comps result could not be read: ${toolResult.failure}`);
  const comps = toolResult.value["comps"];
  return Array.isArray(comps) ? succeeded(comps) : failedWith("the runtime's list_comps result could not be read: `comps` is not an array");
}

function compOnTheWire(compValue: unknown): Result<CompOfAnImportedProject & { does_not_read_because: string | null }, string> {
  const comp = jsonObject(compValue, "a comp");
  if (!comp.ok) return comp;
  const asset = requiredText(comp.value, "asset");
  if (!asset.ok) return asset;
  const name = requiredText(comp.value, "name");
  if (!name.ok) return name;
  const displayName = optionalText(comp.value, "display_name");
  if (!displayName.ok) return displayName;
  const doesNotReadBecause = optionalText(comp.value, "does_not_read_because");
  if (!doesNotReadBecause.ok) return doesNotReadBecause;
  return succeeded({ comp_asset: asset.value, name: name.value, display_name: displayName.value ?? name.value, does_not_read_because: doesNotReadBecause.value });
}

function listedProjectOnTheWire(listedProjectOnTheWire: unknown): Result<ListedProject, string> {
  const listedComp = jsonObject(listedProjectOnTheWire, "a project");
  if (!listedComp.ok) return listedComp;
  const projectId = requiredText(listedComp.value, "project_id");
  if (!projectId.ok) return projectId;
  const displayName = requiredText(listedComp.value, "display_name");
  if (!displayName.ok) return displayName;
  const locationOnTheWire = optionalObject(listedComp.value, "location");
  if (!locationOnTheWire.ok) return locationOnTheWire;
  const location = locationOnTheWire.value === null ? succeeded(null) : projectLocationOnTheWire(locationOnTheWire.value);
  if (!location.ok) return location;
  const state = requiredText(listedComp.value, "state");
  if (!state.ok) return state;
  const nodeCount = optionalUnsignedInteger(listedComp.value, "node_count");
  if (!nodeCount.ok) return nodeCount;
  const failedBecause = optionalText(listedComp.value, "failed_because");
  if (!failedBecause.ok) return failedBecause;
  const captureDevicesWhoseAccessWasNeverAskedFor = captureDevicesWhoseAccessWasNeverAskedForOnTheWire(listedComp.value);
  if (!captureDevicesWhoseAccessWasNeverAskedFor.ok) return captureDevicesWhoseAccessWasNeverAskedFor;
  const conditionOnTheWire = optionalObject(listedComp.value, "condition");
  if (!conditionOnTheWire.ok) return conditionOnTheWire;
  const condition = conditionOnTheWire.value === null ? succeeded(null) : projectConditionOnTheWire(conditionOnTheWire.value);
  if (!condition.ok) return condition;
  const action = optionalText(listedComp.value, "action");
  if (!action.ok) return action;
  const step = optionalText(listedComp.value, "step");
  if (!step.ok) return step;
  const timeHeld = trueOrFalseOrDefault(listedComp.value, "time_held", false);
  if (!timeHeld.ok) return timeHeld;
  return succeeded({
    project_id: projectId.value,
    display_name: displayName.value,
    location: location.value,
    state: state.value,
    node_count: nodeCount.value,
    failed_because: failedBecause.value,
    capture_devices_whose_access_was_never_asked_for: captureDevicesWhoseAccessWasNeverAskedFor.value,
    condition: condition.value,
    action: action.value,
    step: step.value,
    time_held: timeHeld.value,
  });
}

/** The capture devices a listed project waits on an access nobody has asked for, each kept as spelled; none when the field is absent. */
function captureDevicesWhoseAccessWasNeverAskedForOnTheWire(listedComp: JsonObjectOnTheWire): Result<string[], string> {
  const key = "capture_devices_whose_access_was_never_asked_for";
  const captureDevices = arrayOrEmpty(listedComp, key);
  if (!captureDevices.ok) return captureDevices;
  return everyOneRead(captureDevices.value, (captureDevice) => (typeof captureDevice === "string" ? succeeded(captureDevice) : failedWith(`\`${key}\` holds a value that is not a string`)));
}
