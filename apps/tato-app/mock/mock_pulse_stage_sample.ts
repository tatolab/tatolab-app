// Who streamlib's sample project Pulse Stage is, read from its files as `mock_pulse_stage_project/` mirrors them: its name,
// its project UUID and its projects' asset UUIDs, which the mock's open project, its assets and its projects' locations name.

import pulseStageMainGraph from "./mock_pulse_stage_project/comps/main.comp.json?raw";
import pulseStageTitleCardGraph from "./mock_pulse_stage_project/comps/title_card.comp.json?raw";
import pulseStageTatolabProjectJson from "./mock_pulse_stage_project/tatolab-project.json?raw";

/** The string member `member` of the JSON object `text` holds; a mirrored file without it no longer reads as Pulse Stage's. */
function stringMemberOf(text: string, member: string, file: string): string {
  const parsed: unknown = JSON.parse(text);
  const value: unknown = typeof parsed === "object" && parsed !== null ? Reflect.get(parsed, member) : undefined;
  if (typeof value !== "string") throw new Error(`mock_pulse_stage_project/${file} holds no string \`${member}\``);
  return value;
}

/** The folder name Pulse Stage is run from in the mock, under the person's `projects` folder. */
export const PULSE_STAGE_FOLDER_NAME = "pulse-stage";

/** Pulse Stage's name, as its `tatolab-project.json` gives it. */
export const PULSE_STAGE_PROJECT_NAME = stringMemberOf(pulseStageTatolabProjectJson, "name", "tatolab-project.json");

/** Pulse Stage's description, as its `tatolab-project.json` gives it. */
export const PULSE_STAGE_PROJECT_DESCRIPTION = stringMemberOf(pulseStageTatolabProjectJson, "description", "tatolab-project.json");

/** Pulse Stage's project UUID, as its `tatolab-project.json` gives it. */
export const PULSE_STAGE_PROJECT = stringMemberOf(pulseStageTatolabProjectJson, "project", "tatolab-project.json");

/** Pulse Stage's comp assets' UUIDs, by project name, as their graph documents give them. */
export const PULSE_STAGE_COMP_ASSETS: Readonly<Record<string, string>> = {
  main: stringMemberOf(pulseStageMainGraph, "asset", "comps/main.comp.json"),
  title_card: stringMemberOf(pulseStageTitleCardGraph, "asset", "comps/title_card.comp.json"),
};
