// A stand-in for tatolabd's local API, for proof in a Linux container where no runtime runs: it
// answers on `<socket>` what the app reads, from the responses recorded from a real runtime under
// src/main/test-fixtures/: `GET /health`, and the control operations over the control WebSocket
// `/control/ws` (and `POST /control`) — `describe_runtime`, which names the machine,
// `list_open_projects`, `list_comps`, `graph`, `logs`, what opening a project reads, and the graph and change
// subscriptions — the queued project actions `open_project`, `close_project` and `remove_project`,
// changing its listing as the runtime does once the action finishes, and `set_project_time_held`, which
// changes it at once. It sends no notification. The WebSocket is
// served by the tests' fake runtime, which node runs as TypeScript with its types stripped.
// Usage: node tatolabd-local-api-stand-in.mjs <socket>
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { DISCOVERED_AT_THIS_STUDIOS_CONTRACT, fakeControlWebSocketRuntime, resultLine } from "../../../src/main/fake_control_websocket_runtime.ts";

const RECORDED_RESPONSES = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../../src/main/test-fixtures");
const STAND_IN_MACHINE_NAME = "linux-container-stand-in";
/** The folders the projects were recorded in: the listing's on one machine, the logs' and refusals' on another. */
const RECORDED_PROJECTS_FOLDERS = ["/home/jonathan-fontanez/scratch/app176/projects", "/tmp/tatolab-proof-projects"];
const STAND_IN_PROJECTS_FOLDER = "/root/projects";
const recordedText = (fileName) =>
  RECORDED_PROJECTS_FOLDERS.reduce((text, recordedFolder) => text.replaceAll(recordedFolder, STAND_IN_PROJECTS_FOLDER), readFileSync(path.join(RECORDED_RESPONSES, fileName), "utf8"));
const recordedToolText = (fileName) => JSON.parse(recordedText(fileName)).result.content[0].text;

/** The recorded graph result as the runtime wrote it, every number with its digits, lifted out of its JSON-RPC answer. */
const recordedGraphResultText = (() => {
  const answerText = recordedText("local-api-graph-result-of-the-comp-test-pattern-halftone-lens-main.json").trimEnd();
  const resultStart = '{"jsonrpc":"2.0","id":1,"result":';
  return answerText.slice(resultStart.length, -1).replace('"machine":"vm"', `"machine":"${STAND_IN_MACHINE_NAME}"`);
})();
/** The runtime the recording describes, on the stand-in's machine, which `discover` names too, serving this Studio's contract. */
const recordedRuntime = { ...JSON.parse(recordedToolText("local-api-describe-runtime-tool-result-of-a-test-root-runtime.json")), machine: STAND_IN_MACHINE_NAME };
const RECORDED_GRAPH_PROJECT_ID = "test-pattern-halftone-lens-main-66e784";
const RECORDED_GRAPH_ASSET = "0eaf9ee2-0f73-4154-a3f6-a99c261b850d";
const listedProjects = JSON.parse(recordedToolText("local-api-list-open-projects-tool-result-of-a-running-a-closed-and-a-failed-comp.json"));
/** The comps of each listed project, by its project directory, as `list_comps` was recorded answering for it. */
const recordedCompsOfTheProjects = [
  "local-api-list-comps-tool-result-of-doorways-holding-back-door-and-front-door.json",
  "local-api-list-comps-tool-result-of-pattern-holding-main.json",
].map((fileName) => JSON.parse(recordedToolText(fileName)));
const compsListedIn = (projectDirectory) => recordedCompsOfTheProjects.find((listed) => listed.project_directory === projectDirectory);
/** The listed project `comp` names: by its project id, or as the project holding the comp of that asset. */
const listingOf = (comp) =>
  listedProjects.projects.find(
    (listedProject) => listedProject.project_id === comp || compsListedIn(listedProject.location?.project_directory)?.comps.some((listedComp) => listedComp.asset === comp),
  );
/** The listed project open in `projectDirectory`, if the listing holds one there. */
const listingIn = (projectDirectory) => listedProjects.projects.find((listedProject) => listedProject.location?.project_directory === projectDirectory);
/** Every recorded log record, in the order recorded, by its project, naming the listed project of its folder. */
const recordedProjectLogRecords = [
  "local-api-logs-tool-result-of-the-project-pattern-narrowed-to-its-comp-main-first-4.json",
  "local-api-logs-tool-result-of-the-project-pattern-narrowed-to-its-comp-main-3-python-records.json",
  "local-api-logs-tool-result-of-the-project-doorways-narrowed-to-one-load-first-12.json",
  "local-api-logs-tool-result-of-the-project-doorways-narrowed-to-its-failed-comp-back-door.json",
].flatMap((fileName) => {
  const recordsPage = JSON.parse(recordedToolText(fileName));
  const listedProjectId = listingIn(recordsPage.project_directory)?.project_id;
  return recordsPage.records.map((logRecord) => ({
    projectDirectory: recordsPage.project_directory,
    logRecord: typeof logRecord.project_id === "string" && listedProjectId !== undefined ? { ...logRecord, project_id: listedProjectId } : logRecord,
  }));
});
/** The recorded `list_assets` answer, its one comp asset the shape each listed comp's asset is given. */
const recordedAssetsOfAProject = JSON.parse(recordedToolText("local-api-list-assets-tool-result-of-the-project-night-show.json"));

/** The project the listing holds in `projectDirectory`, as the runtime names it, with its comps, or `null` for a folder it holds none of. */
function projectListedIn(projectDirectory) {
  const listing = listingIn(projectDirectory);
  if (listing === undefined) return null;
  return {
    identity: { project_directory: projectDirectory, project: listing.location.project, project_name: path.basename(projectDirectory) },
    comps: compsListedIn(projectDirectory)?.comps ?? [],
  };
}

/** The words of a recorded refusal, whether recorded as an MCP tool's error or as the control operation's. */
function recordedRefusalWords(fileName) {
  const recorded = JSON.parse(recordedText(fileName));
  return recorded.error?.message ?? recorded.result.content[0].text;
}

/** The refusal recorded for each project read of a folder that holds no project; a read with none recorded takes `list_assets`' words. */
const REFUSALS_OF_A_FOLDER_THAT_IS_NOT_A_PROJECT = {
  list_assets: "local-api-list-assets-refusal-for-a-folder-that-is-not-a-project.json",
  list_node_types: "local-api-list-node-types-refusal-for-a-folder-that-is-not-a-project.json",
  list_project_views: "local-api-list-project-views-refusal-for-a-folder-that-is-not-a-project.json",
};

/** A project read as the runtime answers it for a listed project, or as recorded refused for a folder that holds no project. */
function projectReadAnswer(requestId, operation, projectDirectory, resultOfTheProject) {
  const listedProject = projectListedIn(projectDirectory);
  if (listedProject !== null) return answerLine(requestId, JSON.stringify(resultOfTheProject(listedProject)));
  const recordedRefusal = recordedRefusalWords(REFUSALS_OF_A_FOLDER_THAT_IS_NOT_A_PROJECT[operation] ?? REFUSALS_OF_A_FOLDER_THAT_IS_NOT_A_PROJECT.list_assets);
  return answerLine(requestId, recordedRefusal.replace(/^\w+ failed: \S+ holds/, `${operation} failed: ${projectDirectory} holds`), true);
}

/** `list_assets`'s answer for a listed project: the recorded answer, with one comp asset, shaped as recorded, per comp of the project. */
function assetsOfTheProject({ identity, comps }) {
  const [recordedCompAsset] = recordedAssetsOfAProject.assets;
  const assets = comps.map((listedComp) => ({ ...recordedCompAsset, asset: listedComp.asset, path: listedComp.path }));
  return { ...recordedAssetsOfAProject, ...identity, assets, transactions_resource_uri: `streamlib://project/${identity.project}/transactions` };
}

/** What each project read answers for a listed project: the recorded answer where one was recorded, otherwise the project with nothing in it. */
const PROJECT_READS = {
  list_assets: assetsOfTheProject,
  list_comps: ({ identity, comps }) => ({ project_directory: identity.project_directory, project: identity.project, comps }),
  list_dependencies: () => JSON.parse(recordedToolText("local-api-list-dependencies-tool-result-of-the-project-night-show-importing-nothing.json")),
  list_node_types: ({ identity }) => ({ ...JSON.parse(recordedText("local-api-list-node-types-result-of-every-pin-kind.json")).result, ...identity }),
  list_project_views: ({ identity }) => ({ ...identity, views: [] }),
  read_project_changes: ({ identity }) => ({ project: identity.project, project_directory: identity.project_directory, transactions: [] }),
};

/** The node types the runtime described as recorded. */
const recordedNodeTypeDescriptions = JSON.parse(recordedText("local-api-describe-node-types-result-of-every-pin-kind-describing-glow-and-channels-to-records.json")).result.node_types;

/** `describe_node_types`' answer: each node type asked for that was recorded described, in the order asked. */
function nodeTypesDescribed(requestId, nodeTypes) {
  const described = nodeTypes.flatMap((nodeType) => recordedNodeTypeDescriptions.filter((description) => description.node_type === nodeType));
  return answerLine(requestId, JSON.stringify({ node_types: described }));
}

/** The runtime's refusal of `operation` for `projectId`, not open, in the runtime's words, naming it and the projects open. */
function notOpenRefusal(requestId, operation, projectId) {
  const openProjects = listedProjects.projects.filter((listedProject) => listedProject.state !== "closed").map((listedProject) => listedProject.project_id).join(", ");
  return answerLine(requestId, `${operation} failed: Resource not found: no project with the id \`${projectId}\` is open in this runtime. Open: ${openProjects || "none"}`, true);
}

/** A graph subscription's answer: the projects asked for, each open, or the refusal naming the one that is not. */
function projectSubscriptionAnswer(requestId, operation, projects) {
  const notOpen = projects.find((projectId) => listingOf(projectId) === undefined || listingOf(projectId).state === "closed");
  if (notOpen !== undefined) return notOpenRefusal(requestId, operation, notOpen);
  return answerLine(requestId, JSON.stringify({ projects }));
}

/** How long each action the stand-in queues takes before its listing shows it finished. */
const STAND_IN_ACTION_MILLISECONDS = 1500;
let standInActionsQueued = 0;
/** The id of the next action the stand-in queues. */
const nextStandInAction = () => `stand-in-action-${(standInActionsQueued += 1)}`;

/** Lists `listing` under `state` with its action at `step`, then, a beat later, as `finish` leaves it. */
function workOnTheProjectAction(listing, state, step, finish) {
  const action = nextStandInAction();
  Object.assign(listing, { state, node_count: null, failed_because: null, action, step });
  setTimeout(() => Object.assign(listing, { action: null, step: null }, finish()), STAND_IN_ACTION_MILLISECONDS);
  return action;
}

/** `remove_project` as the runtime queues it, answered as recorded, or refused in the words recorded for a project it does not hold. */
function projectRemovalAnswer(requestId, toolArguments) {
  const listing = listingIn(toolArguments.project_directory);
  if (listing === undefined) return answerLine(requestId, recordedToolText("local-api-remove-project-refusal-for-a-project-the-runtime-holds-no-project-of.json"), true);
  const action = workOnTheProjectAction(listing, "closing", "unloading", () => {
    listedProjects.projects = listedProjects.projects.filter((listedProject) => listedProject !== listing);
    return {};
  });
  return answerLine(requestId, JSON.stringify({ action, project_directory: toolArguments.project_directory }, null, 2));
}

/** The node count the stand-in lists a project it opens with: the recorded graph's, which it answers for every comp. */
const NODE_COUNT_OF_A_PROJECT_THE_STAND_IN_OPENS = 3;

/**
 * `open_project` and `close_project` as the runtime queues them, answered as recorded: an open loads a project listed `closed`, a close
 * ends and unloads an open one, and each is refused in the words recorded otherwise.
 */
function projectOpenOrCloseAnswer(requestId, name, toolArguments) {
  const projectDirectory = toolArguments.project_directory;
  const listing = listingIn(projectDirectory);
  const isOpen = listing !== undefined && listing.state !== "closed";
  if (name === "open_project" && isOpen) {
    return answerLine(requestId, recordedToolText("local-api-open-project-refusal-for-the-open-project-pattern.json").replace(`${STAND_IN_PROJECTS_FOLDER}/pattern`, projectDirectory), true);
  }
  if (name === "close_project" && !isOpen) {
    return answerLine(requestId, recordedToolText("local-api-close-project-refusal-for-the-closed-project-lobby.json").replace(`${STAND_IN_PROJECTS_FOLDER}/lobby`, projectDirectory).replace(/\. Loaded: .*$/, ""), true);
  }
  const action =
    name === "open_project"
      ? workOnTheProjectAction(listing, "preparing", "preparing", () => ({ state: "running", node_count: NODE_COUNT_OF_A_PROJECT_THE_STAND_IN_OPENS }))
      : workOnTheProjectAction(listing, "closing", "unloading", () => ({ state: "closed", node_count: null }));
  return answerLine(requestId, JSON.stringify({ action, project_directory: projectDirectory }, null, 2));
}

/** `logs` as the runtime answers it, over the recorded records of the project, cursored by their index. */
function logsAnswer(requestId, toolArguments) {
  const afterIndex = toolArguments.after === undefined ? 0 : Number(String(toolArguments.after).split(":")[1] ?? 0);
  const records = [];
  let nextIndex = afterIndex;
  for (; nextIndex < recordedProjectLogRecords.length && records.length < toolArguments.count; nextIndex++) {
    const { projectDirectory, logRecord } = recordedProjectLogRecords[nextIndex];
    const isAsked =
      projectDirectory === toolArguments.project_directory &&
      (toolArguments.project_id === undefined || logRecord.project_id === toolArguments.project_id) &&
      (toolArguments.action === undefined || logRecord.action === toolArguments.action);
    if (isAsked) records.push(logRecord);
  }
  return answerLine(requestId, JSON.stringify({ project_directory: toolArguments.project_directory, records, next_after: `1:${nextIndex}`, records_no_longer_held: false }));
}

/** `set_project_time_held` as the runtime does it: an open project's time held or released at once, listed so, its nodes running on; refused for one not open. */
function projectTimeHeldAnswer(requestId, toolArguments) {
  const listing = listingOf(toolArguments.project_id);
  if (listing?.node_count == null) return notOpenRefusal(requestId, "set_project_time_held", toolArguments.project_id);
  listing.time_held = toolArguments.held === true;
  return answerLine(requestId, JSON.stringify({ project_id: listing.project_id, time_held: listing.time_held }));
}

/** `graph`'s answer for `comp`: the recorded graph, as the graph of that comp of its listed project, or the refusal for a project not listed. */
function graphAnswer(requestId, comp) {
  const listing = listingOf(comp);
  if (listing === undefined) return notOpenRefusal(requestId, "graph", comp);
  const asset = comp === listing.project_id ? (compsListedIn(listing.location.project_directory)?.comps.find((listedComp) => listedComp.top_level)?.asset ?? RECORDED_GRAPH_ASSET) : comp;
  return answerLine(
    requestId,
    recordedGraphResultText.replace(`"project_id":"${RECORDED_GRAPH_PROJECT_ID}"`, `"project_id":${JSON.stringify(listing.project_id)}`).replace(`"asset":"${RECORDED_GRAPH_ASSET}"`, `"asset":${JSON.stringify(asset)}`),
  );
}

function httpResponse(statusCode, contentType, bodyText) {
  const body = Buffer.from(bodyText, "utf8");
  return Buffer.concat([
    Buffer.from(`HTTP/1.1 ${statusCode} ${statusCode === 200 ? "OK" : "Not Found"}\r\nContent-Type: ${contentType}\r\nContent-Length: ${body.length}\r\nConnection: close\r\n\r\n`),
    body,
  ]);
}

/** A call's JSON-RPC answer: the result's text spliced in whole, so its numbers keep their digits, or a failure (code 2) in its words. */
function answerLine(requestId, toolResultText, isError = false) {
  if (isError) return JSON.stringify({ jsonrpc: "2.0", id: requestId, error: { code: 2, message: toolResultText } });
  return `{"jsonrpc":"2.0","id":${JSON.stringify(requestId)},"result":${toolResultText}}`;
}

/** The answer to one control call, as the runtime gives it over the WebSocket or `POST /control`. */
function answerTheCall({ id: requestId, method: name, params: toolArguments = {} }) {
  if (name === "list_open_projects") return answerLine(requestId, JSON.stringify(listedProjects));
  if (name === "remove_project") return projectRemovalAnswer(requestId, toolArguments);
  if (name === "set_project_time_held") return projectTimeHeldAnswer(requestId, toolArguments);
  if (name === "open_project" || name === "close_project") return projectOpenOrCloseAnswer(requestId, name, toolArguments);
  if (name === "graph") return graphAnswer(requestId, toolArguments.comp);
  if (name === "logs") return logsAnswer(requestId, toolArguments);
  if (name in PROJECT_READS) return projectReadAnswer(requestId, name, toolArguments.project_directory, PROJECT_READS[name]);
  if (name === "describe_node_types") return nodeTypesDescribed(requestId, toolArguments.node_types);
  if (name === "subscribe_project_changes") return answerLine(requestId, JSON.stringify({ projects: toolArguments.projects }));
  if (name === "subscribe_graph_changes" || name === "subscribe_input_value_changes") return projectSubscriptionAnswer(requestId, name, toolArguments.projects);
  if (name === "describe_runtime") return answerLine(requestId, JSON.stringify(recordedRuntime));
  // Its actions finish on a timer, seen in the listing, so it tells a subscriber of none under way and sends no change.
  if (name === "subscribe_project_action_changes") return answerLine(requestId, JSON.stringify({ actions_under_way: [] }));
  console.error(`the stand-in does not answer \`${name}\``, JSON.stringify(toolArguments));
  return answerLine(requestId, `the stand-in does not answer \`${name}\``, true);
}

function answerTheHttpRequest(request) {
  const [head, requestBody] = request.split("\r\n\r\n");
  const [method, requestTarget] = head.split("\r\n")[0].split(" ");
  const url = new URL(requestTarget, "http://local-api");
  if (method === "GET" && url.pathname === "/health") return httpResponse(200, "text/plain", "ok");
  if (method === "POST" && url.pathname === "/control") return httpResponse(200, "application/json", answerTheCall(JSON.parse(requestBody)));
  return httpResponse(404, "text/plain", "not found");
}

const discovered = { ...DISCOVERED_AT_THIS_STUDIOS_CONTRACT, runtime_version: recordedRuntime.version, build_id: recordedRuntime.build_id };
await fakeControlWebSocketRuntime((call) => [answerTheCall(call)], {
  listenAt: process.argv[2],
  answerDiscover: (call) => [resultLine(call.id, discovered)],
  answerHttpRequest: answerTheHttpRequest,
});
