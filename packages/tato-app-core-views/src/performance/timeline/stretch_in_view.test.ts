import { expect, test } from "vitest";
import { centeredOn, movedBy, movedToShow, SHORTEST_STRETCH_NS, wholeRecordingInView, zoomedAround, zoomedTo } from "./stretch_in_view";

const LASTED = 1_000_000_000;

test("zooming keeps the moment it is around in its place, and stops at the whole recording and the shortest stretch", () => {
  expect(zoomedAround({ from_ns: 0, to_ns: LASTED }, 250_000_000, 0.5, LASTED)).toEqual({ from_ns: 125_000_000, to_ns: 625_000_000 });
  expect(zoomedAround({ from_ns: 125_000_000, to_ns: 625_000_000 }, 250_000_000, 100, LASTED)).toEqual({ from_ns: 0, to_ns: LASTED });
  const shortest = zoomedAround({ from_ns: 0, to_ns: LASTED }, 500_000_000, 0, LASTED);
  expect(shortest.to_ns - shortest.from_ns).toBe(SHORTEST_STRETCH_NS);
});

test("moving stays within the recording and keeps its length", () => {
  const inView = { from_ns: 400_000_000, to_ns: 500_000_000 };
  expect(movedBy(inView, 50_000_000, LASTED)).toEqual({ from_ns: 450_000_000, to_ns: 550_000_000 });
  expect(movedBy(inView, LASTED, LASTED)).toEqual({ from_ns: 900_000_000, to_ns: LASTED });
  expect(centeredOn(inView, 0, LASTED)).toEqual({ from_ns: 0, to_ns: 100_000_000 });
});

test("a block out of view is moved to, one in view moves nothing, and zooming to one leaves room on both sides", () => {
  const inView = { from_ns: 400_000_000, to_ns: 500_000_000 };
  expect(movedToShow(inView, 499_000_000, 600_000_000, LASTED)).toBe(inView);
  expect(movedToShow(inView, 700_000_000, 701_000_000, LASTED)).toEqual({ from_ns: 650_000_000, to_ns: 750_000_000 });
  expect(zoomedTo(300_000_000, 360_000_000, LASTED)).toEqual({ from_ns: 280_000_000, to_ns: 380_000_000 });
});

test("a recording shorter than the shortest stretch is still shown whole", () => {
  expect(movedBy(wholeRecordingInView(500), 100, 500)).toEqual({ from_ns: 0, to_ns: SHORTEST_STRETCH_NS });
});
