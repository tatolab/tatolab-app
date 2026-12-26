import { expect, test } from "vitest";
import { instanceCellWords, instanceNearest, instancesColumnOf, instancesCountOf, instancesSeenFlat, numbersOfTheInstance, type InstancesColumnRead } from "./instances_rows";

const numbers = (rows: readonly (readonly number[])[]): InstancesColumnRead => ({ kind: "numbers", numbers: Float32Array.from(rows.flat()), numbers_each: rows[0]?.length ?? 1 });
const texts = (...each: string[]): InstancesColumnRead => ({ kind: "texts", texts: each });

test("reads a List of texts and a Tensor row by row, and says why any other can't be listed", () => {
  expect(instancesColumnOf({ message: "records_message", record: { value: ["car 0.97", 2] } })).toEqual(texts("car 0.97", "2"));
  const attribute = { name: "values", dtype: "float32", shape: [2, 3], residency: "cpu", statistics: null } as const;
  expect(instancesColumnOf({ message: "array_frame", attributes: [{ ...attribute, shape: [2, 3], row_numbers: new Float32Array(6) }] })).toEqual({ kind: "numbers", numbers: new Float32Array(6), numbers_each: 3 });
  expect(instancesColumnOf({ message: "array_frame", attributes: [{ ...attribute, shape: [2, 3], residency: "gpu", row_numbers: null }] })).toEqual({ kind: "not_listed", because: "on the GPU" });
  expect(instancesColumnOf({ message: "bytes", byte_length: 3 })).toEqual({ kind: "not_listed", because: "not a list" });
});

test("counts the most any wire holds, none where the texts are empty, and gives every instance the only value of a wire holding one", () => {
  const places = numbers([[0, 0, 0], [1.005, 2, -0.001]]);
  expect(instancesCountOf([places, texts("a", "b")])).toBe(2);
  expect(instancesCountOf([numbers([[0, 0, 0]]), texts()]), "a Tensor of none holds one of no size").toBe(0);
  expect(instancesCountOf([places, { kind: "not_listed", because: "on the GPU" }])).toBe(2);
  expect(instanceCellWords(places, 1)).toBe("1.00, 2.00, 0.00");
  expect(instanceCellWords(texts("car"), 7)).toBe("car");
  expect(instanceCellWords(texts("car", "dog"), 7)).toBe("");
  expect(numbersOfTheInstance(numbers([[0.5, 0.5, 0.5]]), 3)).toEqual([0.5, 0.5, 0.5]);
});

test("sees instances on a floor from above, and on a wall from the front, both axes at one scale", () => {
  const floor = instancesSeenFlat(numbers([[-2, 0, 0], [2, 0, 1]]), 2);
  expect([floor?.across_axis, floor?.up_axis]).toEqual(["X", "Z"]);
  expect([...(floor?.places ?? [])], "the farther along Z, the lower").toEqual([0, 0.625, 1, 0.375]);
  const wall = instancesSeenFlat(numbers([[0, 0, 5], [1, 4, 5]]), 2);
  expect([wall?.across_axis, wall?.up_axis]).toEqual(["X", "Y"]);
  expect(instancesSeenFlat(numbers([[1], [2]]), 2)).toBeNull();
});

test("finds the instance nearest a click, and none out of its reach", () => {
  const floor = instancesSeenFlat(numbers([[-2, 0, 0], [2, 0, 0]]), 2);
  if (floor === null) throw new Error("nothing is seen");
  expect(instanceNearest(floor, 0.98, 0.5, 0.05)).toBe(1);
  expect(instanceNearest(floor, 0.5, 0.5, 0.05)).toBeNull();
});
