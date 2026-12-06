import type { StreamGraphAction } from "@tatolab/tato-app-view-sdk/studio_readings";
import { expect, test } from "vitest";
import { EditorViewInputsSender } from "./editor_view_inputs_sender";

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
  await answerTheNext("the node is gone");
  expect(refusals).toEqual([null, "the node is gone"]);
  sender.set({ view_camera: [3] });
  expect(sent).toHaveLength(2);
});

test("lets go by setting every input it set back to its saved value once the send under way is answered, then sends nothing", async () => {
  const { sender, sent, answerTheNext } = aSenderRecordingItsSends();
  sender.set({ view_camera: [1], pick_at: { x: 1, y: 2, z: 1 } });
  sender.letGo();
  sender.set({ view_camera: [2] });
  expect(sent).toHaveLength(1);
  await answerTheNext();
  expect(sent[1]).toEqual([set("view_camera", null), set("pick_at", null)]);
});
