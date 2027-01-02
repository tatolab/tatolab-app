import { readFile } from "node:fs/promises";
import { expect } from "vitest";
import type { ListedComp, CompLocation } from "../shared/tatolab_backend_contract.js";
import { controlOperationResultResponse, controlOperationResponseOfTheRecordedToolResponse, FakeLocalApiServer, httpResponse, operationResultOfTheRecordedToolResponse } from "./fake_local_api_server.js";
import type { Result } from "./result.js";

export const cleanUps: (() => Promise<void>)[] = [];

/** Closes every fake server and removes every temporary folder the test that just ended started. */
export async function cleanUpWhatTheTestStarted(): Promise<void> {
  await Promise.all(cleanUps.splice(0).map((cleanUp) => cleanUp()));
}

/** A JSON-RPC response body recorded from a real runtime's local API. */
export const recordedResponseBody = (fixtureFileName: string) => readFile(new URL(`./test-fixtures/${fixtureFileName}`, import.meta.url), "utf8");

/** A fake local API closed after the test, answering each request with the next of `scriptedResponses` after `answerDelayMs`. */
export async function fakeLocalApiServerAnswering(scriptedResponses: readonly Buffer[], answerDelayMs = 0): Promise<FakeLocalApiServer> {
  const server = await FakeLocalApiServer.answering(scriptedResponses, answerDelayMs);
  cleanUps.push(() => server.close());
  return server;
}

export function answerOf<T, F>(result: Result<T, F>): T {
  if (!result.ok) return expect.unreachable(JSON.stringify(result.failure));
  return result.value;
}

export function failureOf<T, F>(result: Result<T, F>): F {
  if (result.ok) return expect.unreachable(`expected a failure, answered ${JSON.stringify(result.value)}`);
  return result.failure;
}

export function headAndBodyOf(request: string | undefined): [string, string] {
  const headEnd = request?.indexOf("\r\n\r\n") ?? -1;
  if (request === undefined || headEnd === -1) return expect.unreachable(`not a request: ${request}`);
  return [request.slice(0, headEnd), request.slice(headEnd + 4)];
}

export function listedComp(
  compId: string,
  displayName: string,
  location: CompLocation | null,
  state: string,
  nodeCount: number | null,
  failedBecause: string | null,
  actionUnderWay: { action: string; step: string | null } | null = null,
  projectId: string = compId,
): ListedComp {
  return {
    comp: compId,
    project_id: projectId,
    display_name: displayName,
    location,
    state,
    node_count: nodeCount,
    failed_because: failedBecause,
    capture_devices_whose_access_was_never_asked_for: [],
    time_held: false,
    condition: null,
    action: actionUnderWay?.action ?? null,
    step: actionUnderWay?.step ?? null,
  };
}

/** The `POST /control` answer carrying `resultText` as its result, spliced in exactly as written. */
export function controlOperationResponseOfTheResultText(resultText: string): Buffer {
  return httpResponse("200 OK", "application/json", `{"jsonrpc":"2.0","id":1,"result":${resultText}}`);
}

/** The operation and params of each `POST /control` `server` read, in order. */
export function controlOperationCallsReceivedBy(server: FakeLocalApiServer): [string | undefined, unknown][] {
  return server.receivedRequests().map((request) => {
    const [head, body] = headAndBodyOf(request);
    expect(head.startsWith("POST /control HTTP/1.1\r\n"), head).toBe(true);
    const requestBody: { method: string; params: unknown } = JSON.parse(body);
    return [requestBody.method, requestBody.params];
  });
}

/** The recorded `list_comps` answer of each project folder a recorded `list_open_projects` answer lists. */
const RECORDED_COMPS_OF_EACH_PROJECT_FOLDER: ReadonlyMap<string, string> = new Map([
  ["/home/jonathan-fontanez/scratch/app176/projects/doorways", "local-api-list-comps-tool-result-of-doorways-holding-back-door-and-front-door.json"],
  ["/home/jonathan-fontanez/scratch/app176/projects/pattern", "local-api-list-comps-tool-result-of-pattern-holding-main.json"],
  ["/private/tmp/tatolab-proof-projects/numpy-pillow", "local-api-list-comps-tool-result-of-numpy-pillow-holding-main.json"],
  ["/tmp/tatolab-proof-projects/hallways", "local-api-list-comps-tool-result-of-hallways-holding-main.json"],
  ["/tmp/tatolab-proof-projects/lobby", "local-api-list-comps-tool-result-of-lobby-holding-main.json"],
  ["/tmp/tatolab-proof-projects/pattern", "local-api-list-comps-tool-result-of-the-proof-pattern-holding-main.json"],
  ["/private/tmp/tatolab-proof-projects/hallways", "local-api-list-comps-tool-result-of-the-private-hallways-holding-main.json"],
  ["/root/streams/lobby", "local-api-list-comps-tool-result-of-lobby-holding-main-and-preview.json"],
]);

/**
 * The answers a listing of the runtime reads, in order: the recorded `list_open_projects` answer `listingFixture`, then the
 * recorded `list_comps` answer of each project folder it lists, each project in a folder of `listedInstead` listing those fields instead.
 */
export async function recordedListingAnswers(listingFixture: string, listedInstead: ReadonlyMap<string, object> = new Map()): Promise<Buffer[]> {
  const listingBody = await recordedResponseBody(listingFixture);
  const listing = operationResultOfTheRecordedToolResponse(listingBody);
  const projects = typeof listing === "object" && listing !== null && "projects" in listing && Array.isArray(listing.projects) ? listing.projects : [];
  const compsAnswers = await Promise.all(
    projects.flatMap((project) => {
      const location = typeof project === "object" && project !== null && "location" in project ? project.location : null;
      const folder = typeof location === "object" && location !== null && "project_directory" in location && typeof location.project_directory === "string" ? location.project_directory : null;
      const compsFixture = folder === null ? undefined : RECORDED_COMPS_OF_EACH_PROJECT_FOLDER.get(folder);
      return compsFixture === undefined ? [] : [recordedResponseBody(compsFixture)];
    }),
  );
  const projectsListed = projects.map((project: { location?: { project_directory?: string } }) => ({ ...project, ...listedInstead.get(project.location?.project_directory ?? "") }));
  const listingAnswer = listedInstead.size === 0 ? controlOperationResponseOfTheRecordedToolResponse(listingBody) : controlOperationResultResponse(Object.assign({}, listing, { projects: projectsListed }));
  return [listingAnswer, ...compsAnswers.map(controlOperationResponseOfTheRecordedToolResponse)];
}
