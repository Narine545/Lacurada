export const HAND_LIFT = 1.03;
/** Painter order is a property of the held stack, NEVER of animation height. */
export const handPaintOrder = (index: number): number => index * 4;

export interface HandSlot { x: number; y: number; z: number; angle: number; lift: number; forward: number; straighten: number }

/** Camera-local fan in card-width units. The collider uses restingHandSlot;
 * only the visual moves towards the reader. Neither layout consumes game RNG. */
export function restingHandSlot(index: number, count: number, availableWidths = 6): HandSlot {
  const t = index - (count - 1) / 2;
  const spacing = Math.min(.62, Math.max(0, (availableWidths - 1) / Math.max(1, count - 1))), x = t * spacing;
  // Curvature follows the physical span, not an unbounded card index. A long
  // match may accumulate a large hand: its edges must never spiral around the
  // camera or slide behind the near plane as the collection/deck grows.
  const depth = Math.min(.22, Math.max(0, count - 1) * .018);
  return { x, y: -x * x * (.034 / (.62 * .62)), z: -index / Math.max(1, count - 1) * depth, angle: -x * (.095 / .62), lift: 0, forward: 0, straighten: 0 };
}
export function handSlot(index: number, count: number, hovered: number, selected: number, availableWidths = 6): HandSlot {
  const slot = restingHandSlot(index, count, availableWidths), focus = hovered >= 0 ? hovered : selected, raised = index === focus;
  if (focus >= 0 && index !== focus) slot.x += Math.sign(index - focus) * .24;
  return { ...slot, lift: raised ? HAND_LIFT - slot.y : 0, forward: raised ? -.18 : 0, straighten: raised ? -slot.angle : 0 };
}

/** Project the held plane's vertical coordinate in camera space. Keeping this
 * calculation independent of CSS lets a reading pose reserve real clear space
 * above the fan even in a tall, horizontally framed portrait camera. */
export interface ReadingSpace {
  height: number; halfY: number; cardWidth: number; rootY: number;
  depth: number; localZ: number; tilt: number;
}
export function handScreenY(y: number, space: ReadingSpace): number {
  const { height, halfY, cardWidth, rootY, depth, localZ, tilt } = space;
  const c = Math.cos(tilt), s = Math.sin(tilt);
  const cy = rootY + (y * c - localZ * s) * cardWidth;
  const cz = depth + (y * s + localZ * c) * cardWidth;
  return height * (.5 - cy * depth / (2 * halfY * cz));
}
/** Fit the entire print inside the window without clearing the entire fan,
 * including horizontal clearance and pointer tilt at the near end of a deep
 * stack. The static full-face collider never shrinks or changes paint rank. */
export function readingHandPose(space: ReadingSpace, top: number, bottom: number, width = Infinity): { y: number; scale: number } {
  const { height, halfY, cardWidth, rootY, depth, localZ, tilt } = space;
  const c = Math.cos(tilt), s = Math.sin(tilt), k = (1 - 2 * bottom / height) * halfY / depth;
  const centre = (scale: number) => Math.max(HAND_LIFT, .75 * scale +
    (k * depth - rootY + localZ * cardWidth * (s + k * c)) / (cardWidth * (c - k * s)));
  const fits = (scale: number) => {
    const y=centre(scale),z=depth+(y*s+localZ*c)*cardWidth;
    // 1.28 widths reserves the same .64 half-width used by the horizontal
    // clamp, with 12px of real viewport margin on either side.
    const pixels=1.28*scale*cardWidth*height*depth/(2*halfY*z);
    return handScreenY(y+.75*scale,space)>=top && pixels<=width-24;
  };
  let lo = .5, hi = 1;
  if (fits(1)) return { y: centre(1), scale: 1 };
  for (let i = 0; i < 14; i++) {
    const scale = (lo + hi) / 2;
    if (fits(scale)) lo = scale; else hi = scale;
  }
  return { y: centre(lo), scale: lo };
}

/** Exact critically damped spring step, stable at 30/60/144Hz and after a slow
 * frame. dt is seconds; velocity is units/second (not a per-frame lerp). */
export function springStep(value: number, velocity: number, target: number, dt: number, response = 18): [number, number] {
  if (dt <= 0) return [value, velocity];
  const delta = value - target, c = velocity + response * delta, decay = Math.exp(-response * Math.max(0, dt));
  return [target + (delta + c * dt) * decay, (velocity - response * c * dt) * decay];
}
