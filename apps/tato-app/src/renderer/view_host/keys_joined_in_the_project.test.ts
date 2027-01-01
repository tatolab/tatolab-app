import type { ExternalControlBindingListed, ProjectTransactionsReading } from "@tatolab/tato-app-view-sdk/studio_readings";
import { expect, test, vi } from "vitest";
import type { KeyOfAKeyboard, LearnExternalControlToolResult, OpenProjectReading } from "../../shared/tatolab_backend_contract";
import { KeysJoinedInTheProject } from "./keys_joined_in_the_project";

const W: KeyOfAKeyboard = { kind: "key", code: "KeyW" };

function jumpOn(control: ExternalControlBindingListed["control"]): ExternalControlBindingListed {
  return { binding: "b1", control, target: { kind: "action", action: "jump" }, behavior: "hold", control_is_heard: true };
}

/** The keys of a window whose project is open, its bindings `listed.now`, and each report it sends, answered as the test says. */
async function keysOfAnOpenProject() {
  const listed = { now: [jumpOn(W)] };
  const reports: { key: KeyOfAKeyboard; position: 0 | 1; answer: () => void; refuse: () => void }[] = [];
  let tellTheHistory: (reading: ProjectTransactionsReading) => void = () => undefined;
  let learn: (learned: LearnExternalControlToolResult) => void = () => undefined;
  const openProject: OpenProjectReading = { kind: "read", open_project: new Proxy(Object.create(null), { get: () => ({ folder: "/set" }) }) };
  const keys = new KeysJoinedInTheProject(
    {
      listExternalControlsOfTheOpenProject: async () => ({ midi_devices: [], osc: { listening: false, port: 9000, from_other_machines: false }, bindings: listed.now }),
      learnAnExternalControl: () => new Promise((resolve) => (learn = resolve)),
      reportAKeyToTheOpenProject: (key, position) => new Promise((resolve, reject) => reports.push({ key, position, answer: resolve, refuse: () => reject("the project is not loaded") })),
      onProjectTransactionsChanged: (listener) => ((tellTheHistory = listener), () => undefined),
    },
    (listener) => (listener(openProject), () => undefined),
  );
  await vi.waitFor(() => expect(keys.isJoined("KeyW")).toBe(true));
  return { keys, listed, reports, tellTheHistory: (reading: ProjectTransactionsReading) => tellTheHistory(reading), learned: (learned: LearnExternalControlToolResult) => learn(learned) };
}

test("the keys bound are heard, listed again as the project's history is read again", async () => {
  const { keys, listed, tellTheHistory } = await keysOfAnOpenProject();
  expect(keys.isJoined("KeyS")).toBe(false);
  listed.now = [jumpOn({ kind: "key", code: "KeyS" }), jumpOn({ kind: "event", name: "goal" })];
  tellTheHistory({ kind: "not_read", because: "the runtime stopped" });
  await vi.waitFor(() => expect(keys.isJoined("KeyS")).toBe(true));
  expect(keys.isJoined("KeyW")).toBe(false);
});

test("a control is learned until the runtime answers, a key is refused or the learn is ended", async () => {
  const { keys, learned } = await keysOfAnOpenProject();
  const answered = keys.learnAControl(new AbortController().signal);
  expect(keys.isLearning()).toBe(true);
  learned({ control: W, acted_as_a_button: true });
  expect((await answered)?.control).toEqual(W);
  expect(keys.isLearning()).toBe(false);

  const refused = keys.learnAControl(new AbortController().signal);
  keys.refuseTheKeyPressed("that is Copy");
  await expect(refused).rejects.toBe("that is Copy");
  expect(keys.isLearning()).toBe(false);

  const ends = new AbortController();
  const ended = keys.learnAControl(ends.signal);
  ends.abort();
  expect(await ended).toBeNull();
  expect(keys.isLearning()).toBe(false);

  const left = keys.learnAControl(new AbortController().signal);
  keys.leaveTheLearn();
  expect(await left).toBeNull();
  expect(keys.isLearning()).toBe(false);
});

test("a key's release waits for its press to be taken, refused or not, while another key's goes at once", async () => {
  const { keys, reports } = await keysOfAnOpenProject();
  keys.send(W, 1);
  keys.send(W, 0);
  keys.send({ kind: "key", code: "KeyA" }, 1);
  await vi.waitFor(() => expect(reports.map(({ key, position }) => [key.code, position])).toEqual([["KeyW", 1], ["KeyA", 1]]));
  reports[0]?.refuse();
  await vi.waitFor(() => expect(reports.at(-1)).toMatchObject({ key: W, position: 0 }));
});
