import { afterEach, expect, test } from "vitest";
import { readFile } from "node:fs/promises";
import { controlOperationFailedResponse, controlOperationResponseOfTheRecordedToolResponse, httpResponse, controlOperationResultResponse, controlWebSocketUpgradeRefusedWithWords, runtimeDescribedResponse } from "./fake_local_api_server.js";
import { projectLogRecordsPageFromTheLogsToolResult } from "./project_log_records_page.js";
import { cleanUpTheFakesTheLastTestMade, commandHandlersOver, FROM_THE_PROJECTS_WINDOW, sharedStateOverFakes } from "./tatolab_commands_test_support.js";

afterEach(cleanUpTheFakesTheLastTestMade);

/** The window's TypeScript types read exactly this JSON, key for key and in this order. */
test("the_status_and_a_log_page_serialize_exactly_as_the_window_reads_them", async () => {
  const runningRuntime = await sharedStateOverFakes(
    [
      httpResponse("200 OK", "text/plain", "ok"),
      controlOperationResultResponse({
        streams: [
          {
            stream: "pattern-main-41d0c2",
            display_name: "main",
            location: { project_directory: "/private/tmp/x/pattern", project: "0d4c4e2a-6f1b-4a57-9d0e-3b2f8c1a7e55", stream_asset: "7a9e1c3b-2d4f-4e6a-8b1c-5f3e9d2a4c68" },
            state: "running",
            node_count: 4,
            failed_because: null,
            capture_devices_whose_access_was_never_asked_for: [],
            action: null,
            step: null,
            from_later: 1,
          },
        ],
      }),
      controlWebSocketUpgradeRefusedWithWords(),
      runtimeDescribedResponse("0.69.84+test.1"),
    ],
    "macos"
  );
  expect(JSON.stringify(await runningRuntime.controller.composeStatus(0))).toBe(
    '{"app_version":"0.45.0",' +
      '"app_build":{"tatolab_app_commit":"22b07a1c0ffee5d1e4a7b3c9e8f6a2d4b5c7e9f1","build_kind":"dev","built_with_uncommitted_changes":true},' +
      '"platform":"macos","runtime_state":"running","runtime_not_running_because":null,"runtime_of_another_age":null,' +
      '"machine_name":"jonathanf-macbook","streams":[' +
      '{"stream":"pattern-main-41d0c2","display_name":"main","location":{"project_directory":"/private/tmp/x/pattern","project":"0d4c4e2a-6f1b-4a57-9d0e-3b2f8c1a7e55","stream_asset":"7a9e1c3b-2d4f-4e6a-8b1c-5f3e9d2a4c68"},' +
      '"state":"running","node_count":4,"failed_because":null,"capture_devices_whose_access_was_never_asked_for":[],"condition":null,"action":null,"step":null}],"project_venv_syncs_under_way":[],"project_venv_syncs_just_ended":[],"project_stream_action_failures":[],"streams_not_listed_because":null,' +
      '"command_line_tool_link":{"kind":"linked","path":"/Users/someone/.local/bin/tatolab"},' +
      '"app_update":{"kind":"not_checked"},"app_update_channel":"stable","app_update_announcement":null,' +
      `"local_api_socket":${JSON.stringify(runningRuntime.localApiSocketPath)},` +
      '"stream_failure_notifications":{"enabled":true,"shown_by_this_desktop":true},' +
      '"developer_mode":false,' +
      '"open_at_login":{"kind":"off"},"command_line_tool_version":{"kind":"read","version":"0.55.2"},"studio_warnings":[]}',
  );
  const runtimeThatIsDown = await sharedStateOverFakes([httpResponse("503 Service Unavailable", "text/plain", "")], "linux");
  runtimeThatIsDown.commandLineToolLink.commandLineToolLink = { kind: "not_linked", path: "/home/someone/.local/bin/tatolab" };
  expect(JSON.stringify(await runtimeThatIsDown.controller.composeStatus(0))).toBe(
    '{"app_version":"0.45.0",' +
      '"app_build":{"tatolab_app_commit":"22b07a1c0ffee5d1e4a7b3c9e8f6a2d4b5c7e9f1","build_kind":"dev","built_with_uncommitted_changes":true},' +
      '"platform":"linux","runtime_state":"starting","runtime_not_running_because":null,"runtime_of_another_age":null,"machine_name":null,' +
      '"streams":null,"project_venv_syncs_under_way":[],"project_venv_syncs_just_ended":[],"project_stream_action_failures":[],"streams_not_listed_because":null,"command_line_tool_link":{"kind":"not_linked","path":"/home/someone/.local/bin/tatolab"},' +
      '"app_update":{"kind":"not_checked"},"app_update_channel":"stable","app_update_announcement":null,' +
      `"local_api_socket":${JSON.stringify(runtimeThatIsDown.localApiSocketPath)},` +
      '"stream_failure_notifications":{"enabled":true,"shown_by_this_desktop":true},' +
      '"developer_mode":false,' +
      '"open_at_login":{"kind":"off"},"command_line_tool_version":{"kind":"read","version":"0.55.2"},' +
      '"studio_warnings":[{"kind":"viewer_frames_copied_on_x11","first_open_dialog_due":true}]}',
  );

  const page = projectLogRecordsPageFromTheLogsToolResult(
    JSON.stringify({
      project_directory: "/private/tmp/x/pattern",
      records: [
        {
          message: "Loading the stream `main`",
          host_ts: 1791757115431254000,
          target: "streamlib_engine::core::runtime::loaded_stream",
          source: "rust",
          attrs: { processor_class_import_path: "nodes.x:X" },
          level: "info",
          action: "R1-2",
          stream: "pattern-main-41d0c2",
        },
        {},
      ],
      next_after: "1:90",
      records_no_longer_held: false,
    }),
  );
  expect(page.ok && JSON.stringify(page.value)).toBe(
    '{"project_directory":"/private/tmp/x/pattern","records":[' +
      '{"host_ts_ns":1791757115431254000,"level":"info","source":"rust",' +
      '"target":"streamlib_engine::core::runtime::loaded_stream",' +
      '"message":"Loading the stream `main`",' +
      '"attrs":{"processor_class_import_path":"nodes.x:X"},"processor_id":null,"sent_by_its_own_process":false,' +
      '"action":"R1-2","stream":"pattern-main-41d0c2",' +
      '"jsonl_line":"{\\"message\\":\\"Loading the stream `main`\\",\\"host_ts\\":1791757115431254000,' +
      '\\"target\\":\\"streamlib_engine::core::runtime::loaded_stream\\",\\"source\\":\\"rust\\",' +
      '\\"attrs\\":{\\"processor_class_import_path\\":\\"nodes.x:X\\"},\\"level\\":\\"info\\",' +
      '\\"action\\":\\"R1-2\\",\\"stream\\":\\"pattern-main-41d0c2\\"}"},' +
      '{"host_ts_ns":null,"level":null,"source":null,"target":null,' +
      '"message":"","attrs":{},"processor_id":null,"sent_by_its_own_process":false,"action":null,"stream":null,"jsonl_line":"{}"}],' +
      '"next_after":"1:90","records_no_longer_held":false}',
  );
});

test("a refusal from the runtime reaches the window in the runtime's own words, and a folder the runtime lists no stream from is never asked about", async () => {
  const graphRefusal = "graph failed: Resource not found: no stream named `nope` is loaded in this runtime. Loaded: main";
  const sharedState = await sharedStateOverFakes([controlOperationFailedResponse(graphRefusal)], "macos");
  const commandHandlers = commandHandlersOver(sharedState);

  expect(await commandHandlers.describe_stream_graph({ stream: "nope" }, FROM_THE_PROJECTS_WINDOW)).toEqual({ ok: false, refusal: graphRefusal });
  expect(await commandHandlers.read_project_log_records({ project_directory: "/tmp/nope", stream: null, action: null, after: null, until: null }, FROM_THE_PROJECTS_WINDOW)).toEqual({
    ok: false,
    refusal: "The runtime lists no stream from /tmp/nope.",
  });
});

test("each command answers the window in the contract's shape, a refusal in its own words and nothing as null", async () => {
  const graphRefusal = "graph failed: Resource not found: no stream named `nope` is loaded in this runtime. Loaded: main";
  const sharedState = await sharedStateOverFakes(
    [controlOperationFailedResponse(graphRefusal)],
    "linux"
  );
  let quitRequests = 0;
  const commandHandlers = commandHandlersOver(sharedState, () => {
    quitRequests += 1;
  });
  expect(await commandHandlers.describe_stream_graph({ stream: "nope" }, FROM_THE_PROJECTS_WINDOW)).toEqual({ ok: false, refusal: graphRefusal });
  expect(await commandHandlers.link_command_line_tool(undefined, FROM_THE_PROJECTS_WINDOW)).toEqual({ ok: true, value: null });
  expect(await commandHandlers.quit_tatolab_app(undefined, FROM_THE_PROJECTS_WINDOW)).toEqual({ ok: true, value: null });
  expect(quitRequests).toBe(1);
  expect(await commandHandlers.set_stream_failure_notifications({ enabled: "yes" }, FROM_THE_PROJECTS_WINDOW)).toEqual({
    ok: false,
    refusal: expect.stringMatching(/^set_stream_failure_notifications: /),
  });
  expect(await commandHandlers.read_project_log_records({ stream: "camera" }, FROM_THE_PROJECTS_WINDOW)).toEqual({
    ok: false,
    refusal:
      'read_project_log_records: Missing key\n  at ["project_directory"]',
  });
  expect(await commandHandlers.describe_stream_graph(null, FROM_THE_PROJECTS_WINDOW)).toEqual({ ok: false, refusal: "describe_stream_graph: Expected object" });
});

test("the machine's audio capture devices reach the window key for key as the runtime listed them, and its refusal in its own words", async () => {
  const recording = await readFile(new URL("../../mock/recordings/pipewire-machine-list-audio-capture-devices-result.json", import.meta.url), "utf8");
  const listingRefusal = "list_audio_capture_devices failed: the audio backend could not be probed";
  const sharedState = await sharedStateOverFakes([controlOperationResponseOfTheRecordedToolResponse(recording), controlOperationFailedResponse(listingRefusal)], "linux");
  const commandHandlers = commandHandlersOver(sharedState);

  const listed = await commandHandlers.list_audio_capture_devices(undefined, FROM_THE_PROJECTS_WINDOW);
  expect(JSON.stringify(listed)).toBe(
    '{"ok":true,"value":{"audio_backend":"pipewire","devices":[' +
      '{"id":"alsa_input.usb-Elgato_Systems_Elgato_Wave_XLR_REDACTED-00.mono-fallback","name":"Elgato Wave XLR Mono","kind":"input"},' +
      '{"id":"alsa_input.usb-Elgato_Cam_Link_4K_REDACTED-02.iec958-stereo","name":"Cam Link 4K Digital Stereo (IEC958)","kind":"input"},' +
      '{"id":"@DEFAULT_MONITOR@","name":"What the default output plays (now Monitor of GA102 High Definition Audio Controller Digital Stereo (HDMI))","kind":"output_monitor"},' +
      '{"id":"alsa_output.pci-0000_0b_00.1.hdmi-stereo.monitor","name":"Monitor of GA102 High Definition Audio Controller Digital Stereo (HDMI)","kind":"output_monitor"},' +
      '{"id":"alsa_output.usb-Elgato_Systems_Elgato_Wave_XLR_REDACTED-00.analog-stereo.monitor","name":"Monitor of Elgato Wave XLR Analog Stereo","kind":"output_monitor"}]}}',
  );
  expect(await commandHandlers.list_audio_capture_devices(undefined, FROM_THE_PROJECTS_WINDOW)).toEqual({ ok: false, refusal: listingRefusal });
  expect(await commandHandlers.list_audio_capture_devices({ device: "x" }, FROM_THE_PROJECTS_WINDOW)).toEqual({ ok: false, refusal: expect.stringMatching(/^list_audio_capture_devices: /) });
  expect(sharedState.localApiControlOperationCallsReceived()).toEqual([
    ["list_audio_capture_devices", {}],
    ["list_audio_capture_devices", {}],
  ]);
});

test("the machine's cameras reach the window key for key as the runtime listed them, and its refusal in its own words", async () => {
  const recording = await readFile(new URL("../../mock/recordings/v4l2-machine-list-video-capture-devices-result.json", import.meta.url), "utf8");
  const listingRefusal = "list_video_capture_devices failed: Failed to read /dev: permission denied";
  const sharedState = await sharedStateOverFakes([controlOperationResponseOfTheRecordedToolResponse(recording), controlOperationFailedResponse(listingRefusal)], "linux");
  const commandHandlers = commandHandlersOver(sharedState);

  const listed = await commandHandlers.list_video_capture_devices(undefined, FROM_THE_PROJECTS_WINDOW);
  expect(listed).toEqual({ ok: true, value: JSON.parse(recording).result });
  expect(await commandHandlers.list_video_capture_devices(undefined, FROM_THE_PROJECTS_WINDOW)).toEqual({ ok: false, refusal: listingRefusal });
  expect(await commandHandlers.list_video_capture_devices({ device: "x" }, FROM_THE_PROJECTS_WINDOW)).toEqual({ ok: false, refusal: expect.stringMatching(/^list_video_capture_devices: /) });
  expect(sharedState.localApiControlOperationCallsReceived()).toEqual([
    ["list_video_capture_devices", {}],
    ["list_video_capture_devices", {}],
  ]);
});
