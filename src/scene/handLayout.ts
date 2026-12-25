/** Scene-space card poses. Babylon's printed plane faces local -Z; increasing
 * X pitch past PI/2 tips that normal towards the Reader at positive Z.
 * Hit areas use ONLY the resting slot, never these animated lift offsets.
 */
export const CARD_REST_PITCH = Math.PI / 2;
export const CARD_READER_PITCH = Math.PI / 2 + 0.34;
export const CARD_LIFT = 0.16;
export const CARD_ADVANCE = 0.075;

export function physicalHandSlot(index: number, count: number): { x: number; y: number; z: number; angle: number } {
  const offset = index - (count - 1) / 2;
  const spacing = Math.min(0.50, 2.55 / Math.max(1, count - 1));
  // The left-handed camera looks down -Z: screen-right is world -X.
  return { x: -offset * spacing, y: 0.435 + Math.abs(offset) * 0.008, z: 1.35 + Math.abs(offset) * 0.07, angle: offset * 0.07 };
}
