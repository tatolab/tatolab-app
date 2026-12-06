// The few sums of three-number vectors and 3 by 3 matrices the Scene view's camera and gizmo do. A matrix is held
// row by row and multiplies a column vector, as a Transform pin's numbers do.

export type Vector = readonly [number, number, number];

/** A 3 by 3 matrix, row by row, multiplying a column vector. */
export type Matrix = readonly [Vector, Vector, Vector];

function isAFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** `value` read as three finite numbers; `null` for a value of any other form. */
export function vectorOfTheJson(value: unknown): Vector | null {
  if (!Array.isArray(value) || value.length !== 3) return null;
  const [x, y, z]: unknown[] = value;
  return isAFiniteNumber(x) && isAFiniteNumber(y) && isAFiniteNumber(z) ? [x, y, z] : null;
}

export function added(a: Vector, b: Vector): Vector {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function scaledBy(a: Vector, factor: number): Vector {
  return [a[0] * factor, a[1] * factor, a[2] * factor];
}

export function dot(a: Vector, b: Vector): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function cross(a: Vector, b: Vector): Vector {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export function lengthOf(a: Vector): number {
  return Math.hypot(a[0], a[1], a[2]);
}

/** `a` scaled to length 1; `a` itself where it has no length to scale. */
export function normalized(a: Vector): Vector {
  const length = lengthOf(a);
  return length > 0 ? scaledBy(a, 1 / length) : a;
}

export function times(matrix: Matrix, vector: Vector): Vector {
  return [dot(matrix[0], vector), dot(matrix[1], vector), dot(matrix[2], vector)];
}

export function matrixTimes(a: Matrix, b: Matrix): Matrix {
  const [x, y, z] = columnsOf(b);
  const row = (each: Vector): Vector => [dot(each, x), dot(each, y), dot(each, z)];
  return [row(a[0]), row(a[1]), row(a[2])];
}

/** The matrix whose columns are `columns`. */
export function matrixOfTheColumns(columns: readonly [Vector, Vector, Vector]): Matrix {
  const [x, y, z] = columns;
  return [
    [x[0], y[0], z[0]],
    [x[1], y[1], z[1]],
    [x[2], y[2], z[2]],
  ];
}

/** The columns of `matrix`. */
export function columnsOf(matrix: Matrix): [Vector, Vector, Vector] {
  const column = (index: 0 | 1 | 2): Vector => [matrix[0][index], matrix[1][index], matrix[2][index]];
  return [column(0), column(1), column(2)];
}

export function diagonal(entries: Vector): Matrix {
  return [
    [entries[0], 0, 0],
    [0, entries[1], 0],
    [0, 0, entries[2]],
  ];
}

/** The inverse of `matrix`; `null` for one that flattens space, which has none. */
export function inverseOf(matrix: Matrix): Matrix | null {
  const [a, b, c] = matrix;
  const firstColumnTimesTheDeterminant = cross(b, c);
  const determinant = dot(a, firstColumnTimesTheDeterminant);
  if (Math.abs(determinant) < 1e-12) return null;
  const factor = 1 / determinant;
  return matrixOfTheColumns([scaledBy(firstColumnTimesTheDeterminant, factor), scaledBy(cross(c, a), factor), scaledBy(cross(a, b), factor)]);
}

const RADIANS_PER_DEGREE = Math.PI / 180;

/** The rotation by `degrees` about the axis `axis` names, right-handed. */
export function rotationAbout(axis: 0 | 1 | 2, degrees: number): Matrix {
  const cosine = Math.cos(degrees * RADIANS_PER_DEGREE);
  const sine = Math.sin(degrees * RADIANS_PER_DEGREE);
  if (axis === 0)
    return [
      [1, 0, 0],
      [0, cosine, -sine],
      [0, sine, cosine],
    ];
  if (axis === 1)
    return [
      [cosine, 0, sine],
      [0, 1, 0],
      [-sine, 0, cosine],
    ];
  return [
    [cosine, -sine, 0],
    [sine, cosine, 0],
    [0, 0, 1],
  ];
}

/** The rotation USD's `xformOp:rotateXYZ` holds for `degrees`: about X first, then Y, then Z. */
export function rotationOfTheEulerAngles(degrees: Vector): Matrix {
  return matrixTimes(rotationAbout(2, degrees[2]), matrixTimes(rotationAbout(1, degrees[1]), rotationAbout(0, degrees[0])));
}

/**
 * Of the two sets of angles `xformOp:rotateXYZ` can hold for `rotation`, each turned by whole turns, the one nearest `near`, so a
 * turn about one axis from `near` reads as that turn and not as the same rotation written another way.
 */
export function eulerAnglesNearest(rotation: Matrix, near: Vector): Vector {
  const [x, y, z] = eulerAnglesOfTheRotation(rotation);
  const towardNear = (angle: number, axis: 0 | 1 | 2) => angle + 360 * Math.round((near[axis] - angle) / 360);
  const nearestOf = (angles: Vector): Vector => [towardNear(angles[0], 0), towardNear(angles[1], 1), towardNear(angles[2], 2)];
  const apart = (angles: Vector) => Math.abs(angles[0] - near[0]) + Math.abs(angles[1] - near[1]) + Math.abs(angles[2] - near[2]);
  const first = nearestOf([x, y, z]);
  const second = nearestOf([x + 180, 180 - y, z + 180]);
  return apart(second) < apart(first) ? second : first;
}

/** The angles, in degrees, `xformOp:rotateXYZ` holds for the rotation `rotation`; at a quarter turn about Y, where X and Z turn alike, all of the turn is X's. */
export function eulerAnglesOfTheRotation(rotation: Matrix): Vector {
  const sineOfY = Math.max(-1, Math.min(1, -rotation[2][0]));
  const aboutY = Math.asin(sineOfY);
  if (Math.abs(sineOfY) > 1 - 1e-9) {
    const aboutX = Math.atan2(sineOfY * rotation[0][1], rotation[1][1]);
    return [aboutX / RADIANS_PER_DEGREE, aboutY / RADIANS_PER_DEGREE, 0];
  }
  const aboutX = Math.atan2(rotation[2][1], rotation[2][2]);
  const aboutZ = Math.atan2(rotation[1][0], rotation[0][0]);
  return [aboutX / RADIANS_PER_DEGREE, aboutY / RADIANS_PER_DEGREE, aboutZ / RADIANS_PER_DEGREE];
}
