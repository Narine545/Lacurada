import type { DrawPile } from "../game/types";
import type { Point, Quad } from "../ui/projective";
import type { HandCardProjection } from "./TableHand";

/** One domestic-sized table. The player sits at +Z; their right is world -X. */
export const TABLE = { width: 9.7, depth: 8.1, y: 0, centerZ: -.55 } as const;
export const BOARD_SIZE = { width: 760, height: 855 } as const;
export const BOARD_CORNERS: readonly (readonly [number, number, number])[] = [
  [2.4, .035, -3.55], [-2.4, .035, -3.55], [-2.4, .035, 1.85], [2.4, .035, 1.85],
];
export const PILE_SIZE = { width: .92, depth: 1.38 } as const;
export const PILE_POSITIONS = { main: [-2.96, .025, 2.16], side: [-4.02, .025, 1.96] } as const;
export const PILE_TOP = .05;
export const PILE_ANGLES = { main: -.09, side: .08 } as const;
export const CANDLE_POSITIONS = { player: [3.12, 0, 1.05], enemy: [3.30, 0, -1.18] } as const;
// Retained projection names keep the archived director interoperable. There is
// no balance or graph in the scene: this quad only locates the candle labels.
export const SCALE_POSITION = { x: 3.2, z: -.05 } as const;
export const SCALE_PLAQUE = { x: 3.2, y: .03, z: -.05, width: 1.1, depth: 1.0 };
export const BELL_AREA = { x: 3.85, y: 1.40, z: -.45, width: .95, depth: 1.0 };
export type TableView = "seated" | "field" | "queue" | "decks" | "balance";
export interface CameraPose { position: [number, number, number]; target: [number, number, number]; fov: number }
export interface BoardCardProjection {uid:number;row:"queue"|"enemy"|"player";lane:number;face:Quad;airborne:boolean}
export interface TableProjection {
  board: Quad; piles: Record<DrawPile, Quad>; scale: Quad; bell: Quad;
  resources?:{bones:Quad;ash:Quad};
  opponent: Point; hand: HandCardProjection[]; cards?:BoardCardProjection[]; view: TableView; boardReady?: boolean;
}
export function tableCameraPose(width: number, height: number, view: TableView): CameraPose {
  const portrait = width / Math.max(1, height) < .9;
  const poses: Record<TableView, CameraPose> = {
    seated: { position: [0, 3.25, 4.9], target: [0, .15, -.45], fov: 1.1 },
    field: { position: [0, 3.9, 3.9], target: [0, 0, .4], fov: .66 },
    queue: { position: [0, 3.9, 3.9], target: [0, 0, -3.75], fov: .65 },
    decks: { position: [0, 3.25, 4.9], target: [-1.9, .12, .65], fov: 1.03 },
    balance: { position: [0, 3.25, 4.9], target: [1.65, .6, -.1], fov: 1.03 },
  };
  const pose = poses[view];
  if (portrait && view === "seated") {
    // A narrow window must not turn the near edge into a floating dashboard.
    // Lean over the same fixed wood; dedicated glances keep all lanes usable.
    pose.position[2] = 3.1; pose.target[2] = -1.6;
  }
  const horizontalFov = view === "queue" && width / height > 1.2 ? 1.0 : view === "field" ? (portrait ? 1.16 : 1.0) : portrait && view === "seated" ? 1.44 : 1.20;
  const focal = Math.min(height / (2 * Math.tan(pose.fov / 2)), width / (2 * Math.tan(horizontalFov / 2)));
  pose.fov = 2 * Math.atan(height / (2 * Math.max(1, focal)));
  return pose;
}
export function mixCameraPose(from: CameraPose, to: CameraPose, t: number): CameraPose {
  const mix = (a: number, b: number) => t <= 0 ? a : t >= 1 ? b : a + (b - a) * t;
  return { position: from.position.map((n, i) => mix(n, to.position[i])) as CameraPose["position"],
    target: from.target.map((n, i) => mix(n, to.target[i])) as CameraPose["target"], fov: mix(from.fov, to.fov) };
}
/** CSS board grid coordinates, shared with the real ink/stock meshes. */
export function laneRect(row: "queue" | "enemy" | "player", lane: number): { x: number; y: number; width: number; height: number } {
  return { x: 35 + lane * 177, y: row === "queue" ? 44 : row === "enemy" ? 303 : 592, width: 159, height: 239 };
}
export function boardPoint(x: number, y: number, above = 0): [number, number, number] {
  return [2.4 - x / BOARD_SIZE.width * 4.8, .035 + above, -3.55 + y / BOARD_SIZE.height * 5.4];
}
