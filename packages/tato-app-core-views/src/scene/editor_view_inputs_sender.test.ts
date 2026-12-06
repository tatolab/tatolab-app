import { isAJsonValue, type JsonValue, type StreamGraphAction, type StreamInputValue } from "@tatolab/tato-app-view-sdk/studio_readings";
import { expect, test, vi } from "vitest";
import { EditorViewInputsSender, SENT_AGAIN_AFTER_A_REFUSAL_MS } from "./editor_view_inputs_sender";

const GRAPH = { project_folder: "/projects/room", stream_asset: "streams/main.graph.json", level: [] };

function aSenderRecordingItsSends() {
  const sent: StreamGraphAction[][] = [];
  const answers: ((refusal: string | null) => void)[] = [];
  const refusals: (string | null)[] = [];
  const sender = new EditorViewInputsSender(
    GRAPH,
    "draw-id",
    (operations) => {
      sent.push([...operations]);
      return new Promise((resolve) => answers.push(resolve));
    },
    (refusal) => refusals.push(refusal),
  );
  const answerTheNext = async (refusal: string | null = null) => {
    answers.shift()?.(refusal);
    await Promise.resolve();
    await Promise.resolve();
  };
  return { sender, sent, refusals, answerTheNext };
}

const set = (input: string, value: unknown) => ({ operation: "set_node_input_value", stream: GRAPH.stream_asset, node: "draw-id", input, value });

test("sends each change live, one transaction at a time, the latest value of each input changed while one was under way", async () => {
  const { sender, sent, refusals, answerTheNext } = aSenderRecordingItsSends();
  sender.set({ view_camera: [1], view_width: 640 });
  sender.set({ view_camera: [2] });
  sender.set({ view_camera: [3], view_width: 640 });
  expect(sent).toEqual([[set("view_camera", [1]), set("view_width", 640)]]);
  await answerTheNext();
  expect(sent[1]).toEqual([set("view_camera", [3])]);
  expect(refusals).toEqual([null]);
});

test("sends what was refused again a moment later, or at once with the next change", async () => {
  vi.useFakeTimers();
  try {
    const { sender, sent, refusals, answerTheNext } = aSenderRecordingItsSends();
    sender.set({ view_camera: [1], view_width: 640 });
    await answerTheNext("the stream is reloading");
    expect(refusals).toEqual(["the stream is reloading"]);
    vi.advanceTimersByTime(SENT_AGAIN_AFTER_A_REFUSAL_MS);
    expect(sent[1]).toEqual([set("view_camera", [1]), set("view_width", 640)]);
    await answerTheNext("the stream is reloading");
    // A change while waiting to send again goes at once, with what was refused.
    sender.set({ view_camera: [2] });
    expect(sent[2]).toEqual([set("view_camera", [2]), set("view_width", 640)]);
  } finally {
    vi.useRealTimers();
  }
});

test("sends nothing to set back an input it never set", () => {
  const { sender, sent } = aSenderRecordingItsSends();
  sender.set({ view_prim: null });
  sender.letGo();
  expect(sent).toEqual([]);
});

test("lets go by setting every input it set back to its saved value at once, and again once the send under way is answered, then sends nothing", async () => {
  const { sender, sent, answerTheNext } = aSenderRecordingItsSends();
  sender.set({ view_camera: [1], pick_at: { x: 1, y: 2, z: 1 } });
  sender.letGo();
  sender.set({ view_camera: [2] });
  const setBack = [set("view_camera", null), set("pick_at", null)];
  expect(sent).toEqual([[set("view_camera", [1]), set("pick_at", { x: 1, y: 2, z: 1 })], setBack]);
  await answerTheNext();
  expect(sent).toEqual([[set("view_camera", [1]), set("pick_at", { x: 1, y: 2, z: 1 })], setBack, setBack]);
});

const read = (input: string, value: JsonValue, comesFrom: "live" | "saved" | "default" | "wire", node = "draw-id"): StreamInputValue => ({ level: [], node_id: node, input, member: null, value_read: { value, comes_from: comesFrom } });

test("sends an input it set again once it reads its saved value, as another window's view letting go leaves it, though not one another view set live or a link feeds", async () => {
  const { sender, sent, answerTheNext } = aSenderRecordingItsSends();
  sender.set({ view_camera: [1], view_width: 640, view_prim: null });
  await answerTheNext();
  expect(sent).toEqual([[set("view_camera", [1]), set("view_width", 640)]]);

  sender.takeTheInputValues({ kind: "changed", stream_asset: GRAPH.stream_asset, change: read("view_camera", [9], "live") });
  sender.takeTheInputValues({ kind: "changed", stream_asset: GRAPH.stream_asset, change: read("view_camera", null, "wire") });
  sender.takeTheInputValues({ kind: "changed", stream_asset: "streams/other.graph.json", change: read("view_camera", null, "saved") });
  sender.takeTheInputValues({ kind: "changed", stream_asset: GRAPH.stream_asset, change: read("view_camera", null, "saved", "other-id") });
  expect(sent).toHaveLength(1);

  sender.takeTheInputValues({
    kind: "values",
    stream_asset: GRAPH.stream_asset,
    values: [read("view_camera", null, "saved"), read("view_width", 1280, "default"), read("view_prim", null, "saved"), read("view_height", null, "saved")],
  });
  expect(sent[1]).toEqual([set("view_camera", [1]), set("view_width", 640)]);
  await answerTheNext();
  expect(sent).toHaveLength(2);

  sender.letGo();
  sender.takeTheInputValues({ kind: "changed", stream_asset: GRAPH.stream_asset, change: read("view_camera", null, "saved") });
  expect(sent).toHaveLength(3);
});

test("two Scene views in two windows on one node: closing either leaves the other's values standing, and closing the last sets them back", async () => {
  // The runtime's live values, each one told to both views as it changes, as every window's input values reading tells it.
  const live = new Map<string, unknown>();
  const views: EditorViewInputsSender[] = [];
  const sendLive = async (operations: readonly StreamGraphAction[]) => {
    await Promise.resolve();
    for (const operation of operations) {
      if (operation.operation !== "set_node_input_value") continue;
      if (!isAJsonValue(operation.value)) throw new Error(`${operation.input} is set to a value that is not JSON`);
      if (operation.value === null) live.delete(operation.input);
      else live.set(operation.input, operation.value);
      const change = read(operation.input, operation.value, operation.value === null ? "saved" : "live");
      for (const view of views) view.takeTheInputValues({ kind: "changed", stream_asset: GRAPH.stream_asset, change });
    }
    return null;
  };
  const settle = async () => {
    for (let turn = 0; turn < 20; turn += 1) await Promise.resolve();
  };
  const studioWindowView = new EditorViewInputsSender(GRAPH, "draw-id", sendLive, () => undefined);
  const poppedOutView = new EditorViewInputsSender(GRAPH, "draw-id", sendLive, () => undefined);
  views.push(studioWindowView, poppedOutView);
  studioWindowView.set({ view_camera: [1], view_width: 640 });
  await settle();
  poppedOutView.set({ view_camera: [2], view_width: 320 });
  await settle();

  poppedOutView.letGo();
  await settle();
  expect(Object.fromEntries(live)).toEqual({ view_camera: [1], view_width: 640 });

  studioWindowView.letGo();
  await settle();
  expect(live.size).toBe(0);
});
