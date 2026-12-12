import { mkdtemp, rm } from "node:fs/promises";
import net from "node:net";
import path from "node:path";
import { CONTROL_CONTRACT_REVISION, CONTROL_CONTRACT_VERSION, CONTROL_CONTRACT_VERSION_MISMATCH_ERROR_CODE } from "@tatolab/runtime-client";
import { Effect } from "effect";
import { afterEach, expect, test } from "vitest";
import { controlOperationResponseOfTheRecordedToolResponse, httpResponse, controlOperationFailedResponse, controlOperationResultResponse, runOverTheLocalApiAt } from "./fake_local_api_server.js";
import { httpRequestBytes, parseHttpResponse } from "./local_api_plain_http.js";
import { checkTheRuntimesHealth, describeNodeTypes, describeRuntime, describeStreamGraph, listDependencies, listProjectAssets, listNodeTypes, listStreams, readAssetPreview, readProjectLogRecords } from "./runtime_operations.js";
import { readTheAnsweringRuntime } from "./runtime_contract_age.js";
import type { RuntimeControlFailure } from "./runtime_control_failures.js";
import { controlOperationOnTheConnectionReadWith, RuntimeControl } from "./tatolab_runtime_control_operation_call.js";
import { streamActionDescriptionFromTheDescribeStreamActionToolResult } from "./stream_action_description.js";
import { answerOf, cleanUps, cleanUpWhatTheTestStarted, failureOf, fakeLocalApiServerAnswering, headAndBodyOf, recordedResponseBody } from "./runtime_operations_test_support.js";

afterEach(cleanUpWhatTheTestStarted);

async function shortTemporarySocketPath(): Promise<string> {
  const socketDirectory = await mkdtemp("/tmp/tl-app-");
  cleanUps.push(() => rm(socketDirectory, { recursive: true, force: true }));
  return path.join(socketDirectory, "local-api.sock");
}

/** `describe_runtime`'s result as streamlib's wire-text test writes it, with and without the runtime's own log. */
const DESCRIBE_RUNTIME_WIRE_TEXT_WITH_A_LOG_FOLDER =
  '{"version":"0.55.1","build_id":"0.55.1+0123abc.9f8e7d","up_for_ms":266400000,"runtime_log_directory":"/home/u/.local/state/tatolab/logs","machine":"rig"}';

const DESCRIBE_RUNTIME_WIRE_TEXT_WITHOUT_A_LOG_FOLDER =
  '{"version":"0.55.1","build_id":"0.55.1+0123abc.9f8e7d","up_for_ms":266400000,"runtime_log_directory":null,"machine":"rig"}';

/** Against a real runtime: `TATOLAB_APP_LIVE_LOCAL_API_SOCKET=<socket> npx vitest run src/main/runtime_operations.test.ts`. */
const noLiveRuntimeSocketIsNamed = !process.env["TATOLAB_APP_LIVE_LOCAL_API_SOCKET"];

test("a_runtime_answering_ok_is_healthy", async () => {
  const server = await fakeLocalApiServerAnswering([httpResponse("200 OK", "text/plain; charset=utf-8", "ok")]);

  answerOf(await server.run(checkTheRuntimesHealth()));

  const request = server.receivedRequests()[0];
  expect(request?.startsWith("GET /health HTTP/1.1\r\nHost: localhost\r\n"), request).toBe(true);
  expect(request).toContain("Connection: close\r\n");
  expect(request).not.toContain("Content-Length");
});

test("a_runtime_answering_health_with_another_status_is_refused_and_with_another_body_is_off_the_contract", async () => {
  const server = await fakeLocalApiServerAnswering([
    httpResponse("503 Service Unavailable", "text/plain; charset=utf-8", "starting"),
    httpResponse("200 OK", "text/plain; charset=utf-8", "starting"),
  ]);

  expect(failureOf(await server.run(checkTheRuntimesHealth()))).toMatchObject({ _tag: "RuntimeRefused", words: "the runtime answered /health with 503: starting" });
  expect(failureOf(await server.run(checkTheRuntimesHealth()))).toMatchObject({ _tag: "ContractMismatch", words: "the runtime answered /health with: starting" });
});

test("nothing_listening_names_the_socket", async () => {
  const socketPath = await shortTemporarySocketPath();

  const failure = failureOf(await runOverTheLocalApiAt(socketPath, checkTheRuntimesHealth(), 1_000));

  expect(failure._tag).toBe("RuntimeUnreachable");
  expect(failure.words).toContain(socketPath);
});

test("a_runtime_that_never_answers_times_out", async () => {
  const socketPath = await shortTemporarySocketPath();
  const connectionsNeverAnswered: net.Socket[] = [];
  const listenerThatNeverAnswers = net.createServer((connection) => connectionsNeverAnswered.push(connection));
  await new Promise<void>((listening) => listenerThatNeverAnswers.listen(socketPath, listening));
  cleanUps.push(() => {
    connectionsNeverAnswered.forEach((connection) => connection.destroy());
    return new Promise<void>((closed) => listenerThatNeverAnswers.close(() => closed()));
  });

  const failure = failureOf(await runOverTheLocalApiAt(socketPath, checkTheRuntimesHealth(), 200));

  expect(failure._tag).toBe("RuntimeTimedOut");
  expect(failure.words).toContain("did not answer within");
});

test("listing_streams_posts_list_streams_to_control_with_the_contract_version_and_the_apps_name", async () => {
  const server = await fakeLocalApiServerAnswering([controlOperationResultResponse({ projects: [] })]);

  expect(answerOf(await server.run(listStreams()))).toEqual([]);

  const [head, body] = headAndBodyOf(server.receivedRequests()[0]);
  expect(head.startsWith("POST /control HTTP/1.1\r\n"), head).toBe(true);
  const headLines = head.toLowerCase().split("\r\n");
  for (const requiredHeader of [
    "content-type: application/json",
    `tatolab-control-contract-version: ${CONTROL_CONTRACT_VERSION}`,
    "tatolab-control-client-name: tatolab-app",
    `content-length: ${Buffer.byteLength(body)}`,
  ]) {
    expect(headLines, `${requiredHeader} missing`).toContain(requiredHeader);
  }
  expect(JSON.parse(body)).toEqual({ jsonrpc: "2.0", id: 1, method: "list_open_projects", params: {} });
});

test("describing_the_runtime_calls_describe_runtime_with_no_arguments_and_reads_its_four_fields", async () => {
  const server = await fakeLocalApiServerAnswering([controlOperationResultResponse(JSON.parse(DESCRIBE_RUNTIME_WIRE_TEXT_WITH_A_LOG_FOLDER))]);

  expect(answerOf(await server.run(describeRuntime()))).toEqual({
    version: "0.55.1",
    build_id: "0.55.1+0123abc.9f8e7d",
    up_for_ms: 266_400_000,
    runtime_log_directory: "/home/u/.local/state/tatolab/logs",
  });
  const [, body] = headAndBodyOf(server.receivedRequests()[0]);
  expect(JSON.parse(body).method).toBe("describe_runtime");
  expect(JSON.parse(body)).toMatchObject({ jsonrpc: "2.0", method: "describe_runtime", params: {} });
});

test("a_real_describe_runtime_result_reads_its_version_build_uptime_and_log_folder", async () => {
  const server = await fakeLocalApiServerAnswering([
    controlOperationResponseOfTheRecordedToolResponse(await recordedResponseBody("local-api-describe-runtime-tool-result-of-a-test-root-runtime.json")),
  ]);

  expect(answerOf(await server.run(describeRuntime()))).toEqual({
    version: "0.55.2",
    build_id: "0.55.2+ec6adf522d2bf3a42b3ee9878bdc2717e9388d7a.eecdc9dbaa1025c25565ca507699ed60",
    up_for_ms: 10_007,
    runtime_log_directory: "/tmp/tatolab-proof/state/logs",
  });
});

test("a_runtime_keeping_no_own_log_describes_its_log_folder_as_null", async () => {
  const server = await fakeLocalApiServerAnswering([controlOperationResultResponse(JSON.parse(DESCRIBE_RUNTIME_WIRE_TEXT_WITHOUT_A_LOG_FOLDER))]);

  expect(answerOf(await server.run(describeRuntime())).runtime_log_directory).toBeNull();
});

test("a_describe_runtime_result_missing_a_field_is_not_the_contracts_answer_naming_it", async () => {
  const server = await fakeLocalApiServerAnswering([controlOperationResultResponse({ version: "0.55.1", up_for_ms: 5, runtime_log_directory: null, machine: "rig" })]);

  expect(failureOf(await server.run(describeRuntime()))).toMatchObject({
    _tag: "ContractMismatch",
    operation: "describe_runtime",
    words: expect.stringMatching(/^the runtime's answer to `describe_runtime` is not the contract's `DescribeRuntimeToolResult`: .*build_id/),
  });
});

test("an_operation_the_runtime_does_not_serve_is_refused_in_its_own_words", async () => {
  const server = await fakeLocalApiServerAnswering([
    httpResponse("200 OK", "application/json", await recordedResponseBody("local-api-control-refusal-for-an-operation-this-runtime-does-not-serve.json")),
  ]);

  expect(failureOf(await server.run(describeRuntime()))).toMatchObject({
    _tag: "RuntimeRefused",
    words: "the runtime refused `describe_runtime`: the runtime serves no operation named `describe_runtime_of_a_later_runtime`",
  });
});

test("a_refused_health_check_carries_the_runtimes_own_words", async () => {
  const server = await fakeLocalApiServerAnswering([httpResponse("500 Internal Server Error", "application/json", '{"error":"the engine is shutting down"}')]);

  expect(failureOf(await server.run(checkTheRuntimesHealth()))).toMatchObject({ _tag: "RuntimeRefused", words: "the engine is shutting down" });
});

test("a_runtime_serving_another_contract_version_is_refused_in_its_own_words", async () => {
  const server = await fakeLocalApiServerAnswering([
    httpResponse("200 OK", "application/json", await recordedResponseBody("local-api-control-refusal-for-a-client-of-contract-version-1.json")),
  ]);

  expect(failureOf(await server.run(listStreams()))).toMatchObject({
    _tag: "RuntimeRefused",
    words: "the runtime refused `list_open_projects`: the client was built against control contract version 1, and this runtime serves version 2",
  });
});

test("a_runtime_refusing_the_studios_contract_with_its_record_is_refused_in_the_words_of_that_record", async () => {
  const mismatch = {
    client_contract_version: CONTROL_CONTRACT_VERSION,
    runtime_contract_version: CONTROL_CONTRACT_VERSION,
    client_contract_revision: CONTROL_CONTRACT_REVISION,
    runtime_contract_revision: CONTROL_CONTRACT_REVISION + 1,
    older_side: "client",
    runtime_version: "0.70.1",
  };
  const server = await fakeLocalApiServerAnswering([
    httpResponse("200 OK", "application/json", JSON.stringify({ jsonrpc: "2.0", id: 1, error: { code: CONTROL_CONTRACT_VERSION_MISMATCH_ERROR_CODE, message: "refused", data: mismatch } })),
  ]);

  const failure = failureOf(await server.run(listStreams()));

  expect(failure._tag).toBe("RuntimeOfAnotherContract");
  expect(failure.words).toBe(
    `this client is older than the runtime: it was built against control contract version ${CONTROL_CONTRACT_VERSION} revision ${CONTROL_CONTRACT_REVISION}, and the runtime (release 0.70.1) serves version ${CONTROL_CONTRACT_VERSION} revision ${CONTROL_CONTRACT_REVISION + 1}; take the client the runtime carries`,
  );
});

test("an_operation_that_ran_and_failed_is_reported_with_its_words", async () => {
  const server = await fakeLocalApiServerAnswering([controlOperationFailedResponse("the stream action did not finish")]);

  expect(failureOf(await server.run(listStreams())).words).toBe("the stream action did not finish");
});

test("a_chunked_response_is_dechunked", async () => {
  const server = await fakeLocalApiServerAnswering([Buffer.from("HTTP/1.1 200 OK\r\ntransfer-encoding: chunked\r\n\r\n1\r\no\r\n1;ext=1\r\nk\r\n0\r\n\r\n")]);

  answerOf(await server.run(checkTheRuntimesHealth()));
});

test.skipIf(noLiveRuntimeSocketIsNamed)("a_real_runtime_answers_health_its_description_its_streams_their_graphs_logs_node_types_described_assets_and_dependencies_and_its_machine_name", async () => {
  const liveLocalApiSocketPath = process.env["TATOLAB_APP_LIVE_LOCAL_API_SOCKET"] ?? "";
  const live = async <Answer>(runtimeOperation: Effect.Effect<Answer, RuntimeControlFailure, RuntimeControl>): Promise<Answer> =>
    answerOf(await runOverTheLocalApiAt(liveLocalApiSocketPath, runtimeOperation, 5_000));

  await live(checkTheRuntimesHealth());
  const runtimeDescription = await live(describeRuntime());
  expect(runtimeDescription.build_id.startsWith(`${runtimeDescription.version}+`)).toBe(true);
  expect(runtimeDescription.up_for_ms).toBeGreaterThan(0);
  const streams = await live(listStreams());
  const theAnsweringRuntime = await live(readTheAnsweringRuntime());
  expect(theAnsweringRuntime.identity).toBe(`build ${runtimeDescription.build_id}`);
  const machineName = answerOf(theAnsweringRuntime.machineName);
  expect(machineName).not.toBe("");
  for (const loadedStream of streams.filter((listedStream) => listedStream.node_count !== null)) {
    const graph = await live(describeStreamGraph(loadedStream.stream));
    expect(graph.asset).toBe(loadedStream.stream);
    expect(graph.project_id).toBe(loadedStream.project_id);
    expect(graph.machine).toBe(machineName);
    expect(graph.nodes.length).toBeGreaterThan(0);
  }
  for (const projectDirectory of new Set(streams.flatMap((listedStream) => (listedStream.location === null ? [] : [listedStream.location.project_directory])))) {
    const projectStreams = streams.filter((listedStream) => listedStream.location?.project_directory === projectDirectory);
    const nodeTypesListed = await live(listNodeTypes(projectDirectory));
    const nodeTypesNamed = nodeTypesListed.sources.flatMap((source) => source.node_types.map((listed) => listed.node_type));
    expect((await live(describeNodeTypes(projectDirectory, nodeTypesNamed))).node_types.map((described) => described.node_type)).toEqual(nodeTypesNamed);
    await live(listDependencies(projectDirectory, false));
    expect(nodeTypesListed.sources[0]?.source).toBe("project");
    const assetListing = await live(listProjectAssets(projectDirectory));
    expect(assetListing.assets.filter((asset) => asset.kind === "stream").length).toBeGreaterThanOrEqual(projectStreams.length);
    for (const previewedAsset of assetListing.assets.filter((asset) => asset.preview !== null)) {
      const picture = await live(readAssetPreview(projectDirectory, previewedAsset.asset));
      expect([picture.pixel_width, picture.pixel_height, picture.media_type]).toEqual([previewedAsset.preview?.pixel_width, previewedAsset.preview?.pixel_height, previewedAsset.preview?.media_type]);
    }
    const wholeLog = await live(readProjectLogRecords(projectDirectory, { project_id: null, action: null }, null, null));
    expect(wholeLog.project_directory).toBe(projectDirectory);
    expect(wholeLog.records.length).toBeGreaterThan(0);
    for (const projectStream of projectStreams) {
      const streamLog = await live(readProjectLogRecords(projectDirectory, { project_id: projectStream.stream, action: null }, null, null));
      expect(streamLog.records.every((record) => record.project_id === projectStream.stream)).toBe(true);
    }
  }

  const expectedStreamCount = process.env["TATOLAB_APP_LIVE_EXPECTED_STREAM_COUNT"];
  if (expectedStreamCount !== undefined) expect(streams.length).toBe(Number(expectedStreamCount));
});

test.skipIf(noLiveRuntimeSocketIsNamed)("a_real_runtime_names_its_stream_actions_under_way_on_subscribing_and_describes_each_on_the_same_connection", async () => {
  const finishedAction = process.env["TATOLAB_APP_LIVE_FINISHED_STREAM_ACTION"];
  const describedActions = await runOverTheLocalApiAt(
    process.env["TATOLAB_APP_LIVE_LOCAL_API_SOCKET"] ?? "",
    Effect.scoped(
      Effect.gen(function* () {
        const connection = yield* RuntimeControl.use((runtimeControl) => runtimeControl.connect);
        const { actions_under_way: actionsUnderWay } = yield* connection.call("subscribe_project_action_changes", {});
        const actionsToDescribe = finishedAction === undefined ? actionsUnderWay : [...actionsUnderWay, finishedAction];
        return yield* Effect.forEach(actionsToDescribe, (action) =>
          controlOperationOnTheConnectionReadWith(connection, "describe_project_action", { action }, streamActionDescriptionFromTheDescribeStreamActionToolResult).pipe(
            Effect.map((description) => [action, description.action]),
          ),
        );
      }),
    ),
    5_000,
  );
  for (const [action, described] of answerOf(describedActions)) expect(described).toBe(action);
});

test("a_plain_request_is_one_get_with_no_body_on_a_connection_the_runtime_closes", () => {
  expect(httpRequestBytes("GET", "/health").toString("utf8")).toBe("GET /health HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n");
});

test("a_truncated_body_is_malformed", () => {
  expect(failureOf(parseHttpResponse(Buffer.from("HTTP/1.1 200 OK\r\ncontent-length: 10\r\n\r\nok")))).toContain("2 of its 10 bytes");
  expect(parseHttpResponse(Buffer.from("HTTP/1.1 200 OK\r\n")).ok).toBe(false);
});
