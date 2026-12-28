import { describe, expect, it } from "vitest";
import { projectiveMatrix, transformPoint, type Point, type Quad } from "./projective";

function map(m: number[], x: number, y: number): Point {
  const w = m[3] * x + m[7] * y + m[15];
  return { x: (m[0] * x + m[4] * y + m[12]) / w, y: (m[1] * x + m[5] * y + m[13]) / w };
}
function expectPoint(actual: Point, expected: Point): void {
  expect(actual.x).toBeCloseTo(expected.x, 6); expect(actual.y).toBeCloseTo(expected.y, 6);
}

describe("accessible lanes projected onto the physical tabletop", () => {
  it("maps a translated, scaled rectangle without introducing perspective", () => {
    const quad: Quad = [{x:20,y:30},{x:400,y:30},{x:400,y:370},{x:20,y:370}];
    const matrix = projectiveMatrix(760,680,quad);
    expectPoint(map(matrix,0,0),quad[0]); expectPoint(map(matrix,760,0),quad[1]);
    expectPoint(map(matrix,760,680),quad[2]); expectPoint(map(matrix,0,680),quad[3]);
    expectPoint(map(matrix,380,340),{x:210,y:200}); expect(matrix[3]).toBeCloseTo(0); expect(matrix[7]).toBeCloseTo(0);
  });
  it("matches all four corners of a foreshortened, parallax-shifted table", () => {
    const quad: Quad = [{x:281.4,y:185.2},{x:659.1,y:196.5},{x:752.8,y:488.7},{x:193.2,y:476.3}];
    const m = projectiveMatrix(760,680,quad);
    [[0,0],[760,0],[760,680],[0,680]].forEach(([x,y],i) => expectPoint(map(m,x,y),quad[i]));
    // A projected straight row must remain straight, not bilinear interpolation.
    const a=map(m,0,340), b=map(m,760,340), c=map(m,380,340);
    expect((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)).toBeCloseTo(0,6);
  });
  it("keeps correspondence after portrait resize and movement of the canvas", () => {
    const source: Quad = [{x:44,y:153},{x:272,y:153},{x:310,y:296},{x:8,y:296}];
    for (const [scale,dx,dy] of [[1,0,0],[.8,16,55],[2.4,380,76]]) {
      const quad=source.map(p => ({x:p.x*scale+dx,y:p.y*scale+dy})) as Quad;
      const m=projectiveMatrix(760,680,quad);
      [[0,0],[760,0],[760,680],[0,680]].forEach(([x,y],i) => expectPoint(map(m,x,y),quad[i]));
    }
  });
  it("uses the same homogeneous point projection for a flying card and its destination lane", () => {
    const quad: Quad = [{x:281,y:185},{x:659,y:196},{x:753,y:489},{x:193,y:476}];
    const m = projectiveMatrix(760,855,quad);
    for (const [x,y] of [[0,0],[35,580],[379,428],[725,807],[760,855]]) expectPoint(transformPoint(m,{x,y}),map(m,x,y));
  });
  it("never emits NaN or Infinity for a temporarily collapsed resize quad", () => {
    const quad: Quad = [{x:0,y:0},{x:0,y:0},{x:0,y:0},{x:0,y:0}];
    expect(projectiveMatrix(760,680,quad).every(Number.isFinite)).toBe(true);
  });
});
