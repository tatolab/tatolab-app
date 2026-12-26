import { Result, Schema } from "effect";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { connectToTatoAppOverPort, newGestureIdempotencyKey, type TatoAppViewConnection } from "./tato_app_view_connection.js";
import { messageFromTheViewSchema } from "./studio_host/view_message_schemas.js";
import type { MessageFromStudio, MessageFromTheView, PortViewerEvent, ViewGrant } from "./view_wire_messages.js";
import type { ProjectActionRefusal, ProjectGraphTransaction, ProjectTransaction } from "./studio_readings.js";

const GRANT: ViewGrant = { view_type_id: "notes", contract: "1.0", placement: "area", inputs: [], outputs: [], capabilities: [] };

const channelsOpened: MessageChannel[] = [];
afterEach(() => {
  for (const channel of channelsOpened.splice(0)) {
    channel.port1.close();
    channel.port2.close();
  }
});

/** A stand-in for Studio's end: it says hello with `GRANT`, and answers each message the view sends with what `answer` gives, typed as Studio's own messages are. */
async function connectionToAStandInStudio(answer: (message: MessageFromTheView) => MessageFromStudio[]): Promise<{ connection: TatoAppViewConnection; messagesFromTheView: MessageFromTheView[]; viewsEnd: MessagePort }> {
  const channel = new MessageChannel();
  channelsOpened.push(channel);
  const messagesFromTheView: MessageFromTheView[] = [];
  channel.port1.addEventListener("message", (event: MessageEvent<unknown>) => {
    const message = Schema.decodeUnknownSync(messageFromTheViewSchema)(event.data);
    messagesFromTheView.push(message);
    for (const reply of answer(message)) channel.port1.postMessage(reply);
  });
  channel.port1.start();
  const connecting = connectToTatoAppOverPort(channel.port2);
  channel.port1.postMessage({ kind: "hello", grant: GRANT } satisfies MessageFromStudio);
  return { connection: await connecting, messagesFromTheView, viewsEnd: channel.port2 };
}

describe("connectToTatoAppOverPort", () => {
  it("resolves with what Studio granted once it says hello", async () => {
    const { connection } = await connectionToAStandInStudio(() => []);
    expect(connection.grant).toEqual(GRANT);
  });

  it("hands a watch's readings to its listener, and stops the watch when asked", async () => {
    const { connection, messagesFromTheView } = await connectionToAStandInStudio((message) =>
      message.kind === "watch" && message.subject.kind === "selection" ? [{ kind: "watched", watch_id: message.watch_id, watched: { subject: "selection", reading: { kind: "node", comp: "s", node: "camera" } } }] : [],
    );
    const selections: unknown[] = [];
    const stopWatching = connection.watchSelection((selection) => selections.push(selection));
    await vi.waitFor(() => expect(selections).toEqual([{ kind: "node", comp: "s", node: "camera" }]));
    stopWatching();
    await vi.waitFor(() => expect(messagesFromTheView.at(-1)).toEqual({ kind: "stop_watching", watch_id: 1 }));
  });

  it("hands a watched reading to its listener as the very object that arrived, a frame's pixels among them, with no copy", async () => {
    const { connection, viewsEnd } = await connectionToAStandInStudio(() => []);
    const events: unknown[] = [];
    connection.watchPortViewer({ comp: "s", node_id: "camera", port: "video" }, (event) => events.push(event));
    const frame: PortViewerEvent = { kind: "image_pixels", width: 1, height: 1, format_wire_name: "rgba32", picture: { color_space: { names: "no_color_space" }, holds_8_bit_channels: true, shown_through: "stored_values" }, bytes_per_row: 4, pixels: new Uint8Array([1, 2, 3, 4]), timestamp_microseconds: 0, skipped_since_last_read: 0 };
    const arrived: MessageFromStudio = { kind: "watched", watch_id: 1, watched: { subject: "port_viewer", reading: frame } };
    viewsEnd.dispatchEvent(new MessageEvent("message", { data: arrived }));
    expect(events).toHaveLength(1);
    expect(events[0]).toBe(frame);
  });

  it("tells Studio it took a frame's pixels once its listener has read them", async () => {
    const { connection, messagesFromTheView, viewsEnd } = await connectionToAStandInStudio(() => []);
    const messagesSentAsTheListenerReads: number[] = [];
    connection.watchPortViewer({ comp: "s", node_id: "camera", port: "video" }, () => messagesSentAsTheListenerReads.push(messagesFromTheView.length));
    await vi.waitFor(() => expect(messagesFromTheView).toHaveLength(1));
    const frame: PortViewerEvent = { kind: "image_pixels", width: 1, height: 1, format_wire_name: "rgba32", picture: { color_space: { names: "no_color_space" }, holds_8_bit_channels: true, shown_through: "stored_values" }, bytes_per_row: 4, pixels: new Uint8Array([1, 2, 3, 4]), timestamp_microseconds: 0, skipped_since_last_read: 0 };
    viewsEnd.dispatchEvent(new MessageEvent("message", { data: { kind: "watched", watch_id: 1, watched: { subject: "port_viewer", reading: frame } } satisfies MessageFromStudio }));
    await vi.waitFor(() => expect(messagesFromTheView.at(-1)).toEqual({ kind: "picture_pixels_taken", watch_id: 1 }));
    expect(messagesSentAsTheListenerReads).toEqual([1]);
  });

  it("tells Studio it took a frame's pixels even where its listener throws, so the next frame still comes", async () => {
    const channel = new MessageChannel();
    channelsOpened.push(channel);
    const messagesSent: unknown[] = [];
    vi.spyOn(channel.port2, "postMessage").mockImplementation((message: unknown) => messagesSent.push(message));
    const readsWhatStudioSends: ((message: MessageEvent) => void)[] = [];
    vi.spyOn(channel.port2, "addEventListener").mockImplementation((_type: string, listener: unknown) => {
      if (typeof listener === "function") readsWhatStudioSends.push((message) => Reflect.apply(listener, channel.port2, [message]));
    });
    const connecting = connectToTatoAppOverPort(channel.port2);
    const studioSends = (message: MessageFromStudio) => readsWhatStudioSends.forEach((read) => read(new MessageEvent("message", { data: message })));
    studioSends({ kind: "hello", grant: GRANT });
    const connection = await connecting;
    connection.watchPortViewer({ comp: "s", node_id: "camera", port: "video" }, () => {
      throw new Error("the view could not read it");
    });
    const frame: PortViewerEvent = { kind: "image_pixels", width: 1, height: 1, format_wire_name: "rgba32", picture: { color_space: { names: "no_color_space" }, holds_8_bit_channels: true, shown_through: "stored_values" }, bytes_per_row: 4, pixels: new Uint8Array([1, 2, 3, 4]), timestamp_microseconds: 0, skipped_since_last_read: 0 };

    expect(() => studioSends({ kind: "watched", watch_id: 1, watched: { subject: "port_viewer", reading: frame } })).toThrow("the view could not read it");
    expect(messagesSent.at(-1)).toEqual({ kind: "picture_pixels_taken", watch_id: 1 });
  });

  it("records the contract: MessageFromStudio admits no shape outside it", () => {
    expectTypeOf<{ kind: "watched"; watch_id: number; watched: { subject: "selection"; reading: { kind: "everything" } } }>().not.toExtend<MessageFromStudio>();
    expectTypeOf<{ kind: "answered"; ask_id: number; answer: { kind: "project_file_saved" } }>().not.toExtend<MessageFromStudio>();
    expectTypeOf<{ kind: "watched"; watch_id: number; watched: { subject: "selection"; reading: { kind: "node"; comp: string; node: string } } }>().toExtend<MessageFromStudio>();
  });

  it("reads a project file through an ask, and turns a refusal into why it was not read", async () => {
    const { connection } = await connectionToAStandInStudio((message) => {
      if (message.kind !== "ask" || message.ask.kind !== "read_project_file") return [];
      if (message.ask.file === "/p/main.py") {
        return [{ kind: "answered", ask_id: message.ask_id, answer: { kind: "project_file_read", file_read: { file: "/p/main.py", project_folder: "/p", text: "x = 1\n", version: "abc", is_editable: true } } }];
      }
      return [{ kind: "answered", ask_id: message.ask_id, answer: { kind: "refused", because: "No such file." } }];
    });
    expect(await connection.readProjectFile("/p/main.py")).toEqual({ kind: "read", file_read: { file: "/p/main.py", project_folder: "/p", text: "x = 1\n", version: "abc", is_editable: true } });
    expect(await connection.readProjectFile("/p/gone.py")).toEqual({ kind: "not_read", because: "No such file." });
  });

  it("asks Studio for the runtime's check of a project file, and turns a refusal into why it was not checked", async () => {
    const finding = { finding_code: "TS2322", severity: "error" as const, words: "Type 'number' is not assignable to type 'string'.", line: 19, column: 5 };
    const { connection } = await connectionToAStandInStudio((message) => {
      if (message.kind !== "ask" || message.ask.kind !== "check_project_file") return [];
      if (message.ask.file === "/p/node_ui/knob.ts") return [{ kind: "answered", ask_id: message.ask_id, answer: { kind: "project_file_checked", findings: [finding] } }];
      return [{ kind: "answered", ask_id: message.ask_id, answer: { kind: "refused", because: "It is an import's file." } }];
    });
    expect(await connection.checkProjectFile("/p/node_ui/knob.ts")).toEqual({ kind: "checked", findings: [finding] });
    expect(await connection.checkProjectFile("/p/imports/levels/node_ui/knob.ts")).toEqual({ kind: "not_checked", because: "It is an import's file." });
  });

  it("asks Studio to open a view on a file, and carries a language server's messages both ways under its watch", async () => {
    const { connection, messagesFromTheView } = await connectionToAStandInStudio((message) => {
      if (message.kind === "ask") return [{ kind: "answered", ask_id: message.ask_id, answer: { kind: "done" } }];
      if (message.kind === "watch" && message.subject.kind === "python_language_server") {
        return [{ kind: "watched", watch_id: message.watch_id, watched: { subject: "python_language_server", reading: { kind: "message", message: { jsonrpc: "2.0", id: 1, result: null } } } }];
      }
      return [];
    });
    expect(await connection.openView("code", { kind: "file", file: "/p/main.py" })).toEqual({ kind: "done" });
    const serverEvents: unknown[] = [];
    const languageServer = connection.connectToPythonLanguageServer("/p", (event) => serverEvents.push(event));
    languageServer.send({ jsonrpc: "2.0", id: 1, method: "initialize" });
    await vi.waitFor(() => expect(serverEvents).toEqual([{ kind: "message", message: { jsonrpc: "2.0", id: 1, result: null } }]));
    const watchMessage = messagesFromTheView.find((message) => message.kind === "watch");
    expect(messagesFromTheView.at(-1)).toMatchObject({ kind: "ask", ask: { kind: "send_to_python_language_server", watch_id: watchMessage?.kind === "watch" ? watchMessage.watch_id : -1 } });
  });

  it("hands the project's change feed to its listener, and answers an undo with the transaction the runtime applied or its refusal", async () => {
    const undo: ProjectTransaction = {
      format_version: 2,
      transaction: "t-undo",
      commit: "c2",
      parent_commit: "c1",
      author_kind: "agent",
      author_name: "claude-code",
      operations: [{ operation: "remove_node" }],
      inverse_operations: [{ operation: "add_node" }],
      undoes: "t-add",
      redoes: null,
      takes_back: [],
      accepts_change: null,
      idempotency_key: null,
      undo_state: null,
      applied_at: "2026-11-10T18:17:14Z",
    };
    const { connection, messagesFromTheView } = await connectionToAStandInStudio((message) => {
      if (message.kind === "watch" && message.subject.kind === "project_transactions") {
        return [{ kind: "watched", watch_id: message.watch_id, watched: { subject: "project_transactions", reading: { kind: "not_read", because: "No runtime answers." } } }];
      }
      if (message.kind === "ask" && message.ask.kind === "undo_in_the_project") return [{ kind: "answered", ask_id: message.ask_id, answer: { kind: "project_transaction_applied", transaction: undo } }];
      if (message.kind === "ask" && message.ask.kind === "settle_the_pending_change") return [{ kind: "answered", ask_id: message.ask_id, answer: { kind: "project_transaction_applied", transaction: undo } }];
      if (message.kind === "ask" && message.ask.kind === "redo_in_the_project") return [{ kind: "answered", ask_id: message.ask_id, answer: { kind: "refused", because: "redo failed: claude-code has nothing to redo" } }];
      return [];
    });
    const readings: unknown[] = [];
    connection.watchProjectTransactions("/p", (reading) => readings.push(reading));
    await vi.waitFor(() => expect(readings).toEqual([{ kind: "not_read", because: "No runtime answers." }]));
    const author = { kind: "agent", name: "claude-code" } as const;
    expect(await connection.undoInTheProject("/p", author)).toEqual({ kind: "applied", transaction: undo });
    expect(messagesFromTheView.at(-1)).toMatchObject({ kind: "ask", ask: { kind: "undo_in_the_project", project_folder: "/p", author } });
    expect(await connection.settleThePendingChange("/p", "r1", { kind: "accept" })).toEqual({ kind: "applied", transaction: undo });
    expect(messagesFromTheView.at(-1)).toMatchObject({ kind: "ask", ask: { kind: "settle_the_pending_change", project_folder: "/p", change: "r1", settling: { kind: "accept" } } });
    expect(await connection.redoInTheProject("/p", author)).toEqual({ kind: "not_applied", because: "redo failed: claude-code has nothing to redo" });
  });

  it("sends a graph transaction under its gesture's key, answering what the runtime applied, its structured refusal with its code, place and suggested call, or Studio's own refusal", async () => {
    const applied: ProjectGraphTransaction = {
      mode: "commit",
      transaction: "t1",
      commit: "c1",
      operations: [{ operation: "add_node" }],
      added_nodes: [{ project_id: "hallways-main-3990b7", node: "n-uuid", name: "holdframe", as: "hold" }],
      connected_links: [],
      added_groups: [],
      added_notes: [],
    };
    const refusal: ProjectActionRefusal = {
      refusal_code: "params_do_not_match_schema",
      action: "transact",
      refused_operation_index: 0,
      refused_node: "n-uuid",
      refused_link: null,
      refused_input: "width",
      refused_params_pointer: "/operations/0/config/width",
      refused_file: { path: "comps/main.comp.json", line: 7, column: 3 },
      suggested_call: { operation: "describe_operations", params: { operations: ["transact"] } },
      runtime_words: "width is not an integer",
    };
    let asksAnswered = 0;
    const { connection, messagesFromTheView } = await connectionToAStandInStudio((message) => {
      if (message.kind !== "ask" || message.ask.kind !== "transact_in_the_project") return [];
      asksAnswered += 1;
      if (asksAnswered === 1) return [{ kind: "answered", ask_id: message.ask_id, answer: { kind: "project_graph_transaction_applied", transaction: applied } }];
      if (asksAnswered === 2) return [{ kind: "answered", ask_id: message.ask_id, answer: { kind: "project_action_refused", refusal } }];
      return [{ kind: "answered", ask_id: message.ask_id, answer: { kind: "refused", because: "No project is open." } }];
    });
    const addHoldFrame = { operation: "add_node", comp: "s-uuid", type: "tatolab.ops:HoldFrame", as: "hold" } as const;
    const gesture = newGestureIdempotencyKey();
    expect(await connection.transactInTheProject("/p", [addHoldFrame], { mode: "commit", idempotencyKey: gesture })).toEqual({ kind: "applied", transaction: applied });
    expect(messagesFromTheView.at(-1)).toMatchObject({ kind: "ask", ask: { kind: "transact_in_the_project", project_folder: "/p", operations: [addHoldFrame], mode: "commit", idempotency_key: gesture } });
    expect(await connection.transactInTheProject("/p", [addHoldFrame], { mode: "live", idempotencyKey: null })).toEqual({ kind: "refused", refusal });
    expect(await connection.transactInTheProject("/p", [addHoldFrame], { mode: "commit", idempotencyKey: null })).toEqual({ kind: "not_sent", because: "No project is open." });
  });

  it("mints a different idempotency key for each gesture", () => {
    expect(newGestureIdempotencyKey()).not.toBe(newGestureIdempotencyKey());
  });

  it("never sends a graph action out of the runtime's shape", () => {
    const askWithAKeyTheRuntimeRefuses = { kind: "ask", ask_id: 1, ask: { kind: "transact_in_the_project", project_folder: "/p", operations: [{ operation: "remove_node", comp: "s", node: "n", force: true }], mode: "commit", idempotency_key: null } };
    expect(Result.isFailure(Schema.decodeUnknownResult(messageFromTheViewSchema)(askWithAKeyTheRuntimeRefuses))).toBe(true);
    const askWithNoOperations = { kind: "ask", ask_id: 1, ask: { kind: "transact_in_the_project", project_folder: "/p", operations: [], mode: "commit", idempotency_key: null } };
    expect(Result.isFailure(Schema.decodeUnknownResult(messageFromTheViewSchema)(askWithNoOperations))).toBe(true);
  });

  it("recovers a project's comps only by reading the project again, and nothing else", () => {
    const recoveryAsk = (recovery: string) => ({ kind: "ask", ask_id: 1, ask: { kind: "recover_the_projects_comps", project_folder: "/p", recovery } });
    expect(Result.isSuccess(Schema.decodeUnknownResult(messageFromTheViewSchema)(recoveryAsk("reload_the_project")))).toBe(true);
    expect(Result.isFailure(Schema.decodeUnknownResult(messageFromTheViewSchema)(recoveryAsk("restart_the_playback")))).toBe(true);
  });

  it("answers every ask still waiting as refused once the view closes its connection", async () => {
    const { connection } = await connectionToAStandInStudio(() => []);
    const waiting = connection.rememberSettings({ shown: true });
    connection.close();
    expect(await waiting).toEqual({ kind: "refused", because: "The view closed its connection to Tato Studio." });
  });
});
