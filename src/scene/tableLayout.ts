import type { DrawPile } from "../game/types";
import type { Point, Quad } from "../ui/projective";

/** Shared physical dimensions. The DOM stock, meshes, deal origins and camera
 * tests all refer to this one table, rather than independent screen mockups. */
export const BOARD_SIZE = { width: 760, height: 855 } as const;
export const BOARD_CORNERS: readonly (readonly [number, number, number])[] = [
  [2.7, .714, -3.05], [-2.7, .714, -3.05], [-2.7, .714, 3.025], [2.7, .714, 3.025],
];
export const PILE_SIZE = { width: 1.06, depth: 1.59 } as const;
export const PILE_POSITIONS = { main: [3.72, .72, 1.85], side: [3.72, .72, -.35] } as const;
export const PILE_ANGLES = { main: -.08, side: .07 } as const;
export const SCALE_PLAQUE = { x: -3.65, y: .73, z: .52, width: 1.55, depth: .74 };
export const BELL_AREA = { x: -3.65, y: .84, z: 2.1, width: 1.65, depth: 1.7 };
export interface TableProjection {
  board: Quad;
  piles: Record<DrawPile, Quad>;
  scale: Quad;
  bell: Quad;
  opponent: Point;
}
export const handHeight = (windowHeight: number): number => Math.min(244, Math.max(114, windowHeight * .24));

/** Fit a seated / leaning-over view, keeping all three rows and the physical
 * draw stacks reachable. Off-axis projection reserves the foreground for the
 * ONE bottom-centred hand without moving the table out into the distance. */
export function tableCameraFrame(width: number, height: number, windowHeight: number, leaning: number) {
  const t = Math.min(1, Math.max(0, leaning));
  // On portrait screens a slightly higher chair keeps three rows legible;
  // the spatial layout is unchanged. Placement still leans right over them.
  const seated = width / height < 1.05 ? 1.02 : .75;
  const elevation = seated + (1.35 - seated) * t;
  const fov = .66, focal = height / (2 * Math.tan(fov / 2));
  const stock = handHeight(windowHeight);
  const top = (height < 400 ? 18 : 30) * (1 - t) + 24 * t;
  const bottom = height - stock * (1 - .48 * t) - (height < 400 ? 24 : 42);
  const availableHeight = Math.max(90, bottom - top);
  const availableWidth = Math.max(260, width - Math.min(60, width * .08));
  const project = ([x, y, z]: readonly number[], distance: number) => {
    const depth = distance - (y - .714) * Math.sin(elevation) - z * Math.cos(elevation);
    return { x: -x * focal / depth, y: -((y - .714) * Math.cos(elevation) - z * Math.sin(elevation)) * focal / depth };
  };
  const bounds = (distance: number) => {
    const board = BOARD_CORNERS.map(p => project(p, distance));
    const props = [
      [4.38, 1, 2.7], [4.38, 1, -1.15], [-4.48, .9, 2.95], [-4.48, 1.5, -1.85],
    ].map(p => project(p, distance));
    const boardTop=Math.min(...board.map(p=>p.y));
    const eyeTop=project([0,1.65,-4.35],distance).y;
    return { top: Math.min(boardTop,eyeTop*(1-t)+boardTop*t), bottom: Math.max(...board.map(p => p.y)), width: Math.max(...props.map(p => p.x), ...board.map(p=>p.x)) - Math.min(...props.map(p => p.x), ...board.map(p=>p.x)) };
  };
  let lo = 5.8, hi = 60;
  for (let i = 0; i < 28; i++) {
    const mid = (lo + hi) / 2, b = bounds(mid);
    if (b.bottom - b.top > availableHeight || b.width > availableWidth) lo = mid; else hi = mid;
  }
  const distance = hi, b = bounds(distance);
  const rawCenter = height / 2 + (b.top + b.bottom) / 2;
  const desiredCenter = (top + bottom) / 2;
  return { distance, elevation, fov, offsetY: (rawCenter - desiredCenter) * 2 / height };
}
