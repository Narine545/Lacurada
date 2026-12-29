export interface HandSlot { x: number; y: number; z: number; angle: number; lift: number; forward: number; straighten: number }

/** Camera-local fan in card-width units. The collider uses restingHandSlot;
 * only the visual moves towards the reader. Neither layout consumes game RNG. */
export function restingHandSlot(index: number, count: number, availableWidths = 6): HandSlot {
  const t = index - (count - 1) / 2;
  const spacing = Math.min(.62, Math.max(.13, (availableWidths - 1) / Math.max(1, count - 1)));
  return { x: t * spacing, y: -t * t * .034, z: -index * .009, angle: -t * .095, lift: 0, forward: 0, straighten: 0 };
}
export function handSlot(index: number, count: number, hovered: number, selected: number, availableWidths = 6): HandSlot {
  const slot = restingHandSlot(index, count, availableWidths), raised = index === hovered || index === selected;
  if (hovered >= 0 && index !== hovered) slot.x += Math.sign(index - hovered) * .19;
  return { ...slot, lift: raised ? .64 : 0, forward: raised ? -.23 : 0, straighten: raised ? -slot.angle : 0 };
}

/** Exact critically damped spring step, stable at 30/60/144Hz and after a slow
 * frame. dt is seconds; velocity is units/second (not a per-frame lerp). */
export function springStep(value: number, velocity: number, target: number, dt: number, response = 18): [number, number] {
  if (dt <= 0) return [value, velocity];
  const delta = value - target, c = velocity + response * delta, decay = Math.exp(-response * Math.max(0, dt));
  return [target + (delta + c * dt) * decay, (velocity - response * c * dt) * decay];
}
