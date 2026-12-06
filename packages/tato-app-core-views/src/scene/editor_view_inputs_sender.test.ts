import type { StreamGraphAction } from "@tatolab/tato-app-view-sdk/studio_readings";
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
