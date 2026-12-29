import type { DrawPile } from "../game/types";
import type { Point, Quad } from "../ui/projective";
import type { HandCardProjection } from "./TableHand";

/** The Reader sits at +Z, looking towards -Z: world -X is screen RIGHT.
 * Everything on the wood stays in world space, including during a glance. */
export const TABLE = { width: 14.2, depth: 15.6, y: 0, centerZ: .2 } as const;
export const BOARD_SIZE = { width: 760, height: 855 } as const;
export const BOARD_CORNERS: readonly (readonly [number, number, number])[] = [
  [2.7, .034, -4.25], [-2.7, .034, -4.25], [-2.7, .034, 1.825], [2.7, .034, 1.825],
];
export const PILE_SIZE = { width: 1.02, depth: 1.53 } as const;
export const PILE_POSITIONS = { main: [-4.15, .035, 1.35], side: [-5.38, .035, 1.08] } as const;
export const PILE_TOP = .05;
export const PILE_ANGLES = { main: -.13, side: .10 } as const;
export const SCALE_POSITION = { x: 3.8, z: -.9 } as const;
export const SCALE_PLAQUE = { x: 3.8, y: .048, z: .42, width: 1.55, depth: .74 };
export const BELL_AREA = { x: 3.75, y: .16, z: 1.65, width: 1.4, depth: 1.65 };
export type TableView = "seated" | "field" | "queue" | "decks" | "balance";
export interface CameraPose { position: [number, number, number]; target: [number, number, number]; fov: number }
export interface TableProjection {
  board: Quad;
  piles: Record<DrawPile, Quad>;
  scale: Quad;
  bell: Quad;
  opponent: Point;
  hand: HandCardProjection[];
  view: TableView;
}

/** Five views of ONE table. No bounding-box fit, orbit, table rotation or
 * mouse-following furniture. Field/queue share an eye position; only gaze pans.
 * A horizontal FOV cap keeps four lanes usable on narrow touch screens. */
export function tableCameraPose(width: number, height: number, view: TableView): CameraPose {
  const portrait = width / Math.max(1, height) < .9;
  const poses: Record<TableView, CameraPose> = {
    seated: { position: [0, 3.2, 5.5], target: [0, .06, -1.05], fov: 1.0 },
    field: { position: [0, 4.8, 3.6], target: [0, 0, .65], fov: .78 },
    queue: { position: [0, 4.8, 3.6], target: [0, 0, -3.5], fov: .62 },
    decks: { position: [0, 3.2, 5.5], target: [-4.35, 0, 1.05], fov: .90 },
    balance: { position: [0, 3.2, 5.5], target: [3.7, .15, .7], fov: .90 },
  };
  const pose = poses[view];
  if (portrait && view === "seated") pose.target[2] = -.25;
  const horizontalFov = view === "queue" && width / height > 1.2 ? .9 : 1.15;
  const focal = Math.min(height / (2 * Math.tan(pose.fov / 2)), width / (2 * Math.tan(horizontalFov / 2)));
  pose.fov = 2 * Math.atan(height / (2 * Math.max(1, focal)));
  return pose;
}

export function mixCameraPose(from: CameraPose, to: CameraPose, t: number): CameraPose {
  const mix = (a: number, b: number) => t <= 0 ? a : t >= 1 ? b : a + (b - a) * t;
  return { position: from.position.map((n, i) => mix(n, to.position[i])) as CameraPose["position"],
    target: from.target.map((n, i) => mix(n, to.target[i])) as CameraPose["target"], fov: mix(from.fov, to.fov) };
}
