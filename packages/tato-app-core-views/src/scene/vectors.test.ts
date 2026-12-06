import { expect, test } from "vitest";
import { eulerAnglesNearest, eulerAnglesOfTheRotation, inverseOf, matrixTimes, rotationOfTheEulerAngles, times, type Matrix, type Vector } from "./vectors";

function expectTheSameMatrix(actual: Matrix, expected: Matrix): void {
  for (const row of [0, 1, 2] as const) for (const column of [0, 1, 2] as const) expect(actual[row][column]).toBeCloseTo(expected[row][column], 9);
}

test("reads back the angles of a rotateXYZ rotation as angles making the same rotation, a quarter turn about Y among them", () => {
  const angles: Vector[] = [
    [0, 0, 0],
    [30, -45, 60],
    [-170, 10, 95],
    [12, 90, -40],
    [5, -90, 33],
  ];
  for (const each of angles) expectTheSameMatrix(rotationOfTheEulerAngles(eulerAnglesOfTheRotation(rotationOfTheEulerAngles(each))), rotationOfTheEulerAngles(each));
  expect(eulerAnglesOfTheRotation(rotationOfTheEulerAngles([30, -45, 60])).map((each) => Number(each.toFixed(9)))).toEqual([30, -45, 60]);
});

test("reads a turn about Y past a quarter as that turn, nearest the angles before, not as X and Z half turns", () => {
  const turned = eulerAnglesNearest(rotationOfTheEulerAngles([0, 126.872, 0]), [0, 90, 0]);
  expect(turned.map((each) => Number(each.toFixed(6)) + 0)).toEqual([0, 126.872, 0]);
  expect(eulerAnglesNearest(rotationOfTheEulerAngles([0, 0, 190]), [0, 0, 170]).map((each) => Number(each.toFixed(6)) + 0)).toEqual([0, 0, 190]);
});

test("turns about X before Y before Z, as USD's rotateXYZ does", () => {
  // Y turned a quarter about X points along Z, which a quarter about Z leaves where it is; turned about Z first it would point along -X.
  expect(times(rotationOfTheEulerAngles([90, 0, 90]), [0, 1, 0]).map((each) => Number(each.toFixed(9)) + 0)).toEqual([0, 0, 1]);
});

test("inverts a matrix, and has no inverse for one flattening space", () => {
  const matrix: Matrix = [
    [2, 0, 1],
    [0, 3, 0],
    [1, 0, 1],
  ];
  const inverse = inverseOf(matrix);
  expect(inverse).not.toBeNull();
  if (inverse !== null)
    expectTheSameMatrix(matrixTimes(matrix, inverse), [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ]);
  expect(
    inverseOf([
      [1, 2, 3],
      [2, 4, 6],
      [0, 0, 1],
    ]),
  ).toBeNull();
});
