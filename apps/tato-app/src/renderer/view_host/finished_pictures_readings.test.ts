import { expect, test } from "vitest";
import type { FinishedPicturesReading } from "../../shared/tatolab_backend_contract";
import { FinishedPicturesReadings } from "./finished_pictures_readings";

const PROJECT = "/projects/virtual-set";

const finishedAt = (atMs: number, startsOver: boolean): FinishedPicturesReading => ({
  kind: "finished",
  finished: { project_id: "p", node: "mix", starts_over: startsOver, tick_ms: 20, pictures: { finished_at_us: [atMs * 1000], tick: [atMs / 20], beat_epoch: [0], while_held: [false] }, untimed: 0 },
});

function readingsOverAFakeBackend() {
  const asked: string[] = [];
  let push: (projectDirectory: string, node: string, reading: FinishedPicturesReading) => void = () => undefined;
  const readings = new FinishedPicturesReadings({
    followFinishedPictures: async (projectDirectory, node) => void asked.push(`follow ${node} of ${projectDirectory}`),
    stopFollowingFinishedPictures: async (projectDirectory, node) => void asked.push(`stop ${node} of ${projectDirectory}`),
    onPicturesFinished: (listener) => ((push = listener), () => undefined),
  });
  readings.setReadingAllowed(true);
  return { asked, readings, push: (node: string, reading: FinishedPicturesReading) => push(PROJECT, node, reading) };
}

test("a view that watches a node later begins with the pictures held of it, and each node is followed on its own", () => {
  const { asked, readings, push } = readingsOverAFakeBackend();
  const [first, second, ofAnother]: [FinishedPicturesReading[], FinishedPicturesReading[], FinishedPicturesReading[]] = [[], [], []];
  const stopTheFirst = readings.watchFinishedPictures(PROJECT, "mix", (reading) => first.push(reading));
  readings.watchFinishedPictures(PROJECT, "render", (reading) => ofAnother.push(reading));
  push("mix", finishedAt(10, false));
  push("mix", finishedAt(20, true));
  push("mix", finishedAt(40, false));
  const stopTheSecond = readings.watchFinishedPictures(PROJECT, "mix", (reading) => second.push(reading));

  expect(first).toEqual([finishedAt(20, true), finishedAt(40, false)]);
  expect(second.map((reading) => (reading.kind === "finished" ? [reading.finished.starts_over, reading.finished.pictures.finished_at_us] : reading))).toEqual([[true, [20_000, 40_000]]]);
  expect(ofAnother).toEqual([]);
  stopTheFirst();
  stopTheSecond();
  expect(asked).toEqual([`follow mix of ${PROJECT}`, `follow render of ${PROJECT}`, `stop mix of ${PROJECT}`]);
});

test("why a node's pictures are not told is held until some are", () => {
  const { readings, push } = readingsOverAFakeBackend();
  const given: FinishedPicturesReading[] = [];
  readings.watchFinishedPictures(PROJECT, "mix", (reading) => given.push(reading));
  push("mix", { kind: "not_told", because: "Another window." });
  readings.watchFinishedPictures(PROJECT, "mix", (reading) => given.push(reading));
  push("mix", finishedAt(20, true));
  expect(given.map(({ kind }) => kind)).toEqual(["not_told", "not_told", "finished", "finished"]);
});
