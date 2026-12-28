export interface Point { x: number; y: number }
export type Quad = [Point, Point, Point, Point];

/** Map the four corners of a DOM leaf onto the projected physical tabletop.
 * This keeps accessible DOM lanes exactly on the Babylon plane, including
 * camera parallax, resize and high-DPI rendering. Column-major CSS matrix3d. */
export function projectiveMatrix(width: number, height: number, [a, b, c, d]: Quad): number[] {
  const dx1 = b.x - c.x, dx2 = d.x - c.x, dx3 = a.x - b.x + c.x - d.x;
  const dy1 = b.y - c.y, dy2 = d.y - c.y, dy3 = a.y - b.y + c.y - d.y;
  const determinant = dx1 * dy2 - dx2 * dy1;
  const g = Math.abs(determinant) < 1e-9 ? 0 : (dx3 * dy2 - dx2 * dy3) / determinant;
  const h = Math.abs(determinant) < 1e-9 ? 0 : (dx1 * dy3 - dx3 * dy1) / determinant;
  const m11 = (b.x - a.x + g * b.x) / width;
  const m12 = (b.y - a.y + g * b.y) / width;
  const m21 = (d.x - a.x + h * d.x) / height;
  const m22 = (d.y - a.y + h * d.y) / height;
  return [m11, m12, 0, g / width, m21, m22, 0, h / height, 0, 0, 1, 0, a.x, a.y, 0, 1];
}

/** Project a local point through the same homogeneous matrix as CSS / WebGL. */
export function transformPoint(matrix: readonly number[], { x, y }: Point): Point {
  const w = matrix[3] * x + matrix[7] * y + matrix[15];
  return { x: (matrix[0] * x + matrix[4] * y + matrix[12]) / w, y: (matrix[1] * x + matrix[5] * y + matrix[13]) / w };
}
