export interface BellState { angle: number; velocity: number; clapper: number; clapperVelocity: number; stretch: number; stretchVelocity: number; remainder: number }
export const restingBell = (): BellState => ({ angle: 0, velocity: 0, clapper: 0, clapperVelocity: 0, stretch: 0, stretchVelocity: 0, remainder: 0 });
export function pullBell(state: BellState): void {
  state.velocity = Math.min(1.35, state.velocity + .82);
  state.clapperVelocity -= 1.8; state.stretchVelocity += .85;
}
/** Fixed-step damped pendulum + a separately suspended striking tongue. No
 * elapsed-time sine animation: pulling applies an impulse and energy decays. */
export function advanceBell(s: BellState, elapsed: number): void {
  const step = 1 / 120; s.remainder += Math.max(0, Math.min(.25, elapsed));
  while (s.remainder + 1e-10 >= step) {
    const acceleration = -9.81 / 2.55 * Math.sin(s.angle) - 1.05 * s.velocity;
    s.velocity += acceleration * step; s.angle += s.velocity * step;
    s.clapperVelocity += (-28 * Math.sin(s.clapper) - 1.35 * s.clapperVelocity - acceleration * 1.8) * step;
    s.clapper += s.clapperVelocity * step;
    if (Math.abs(s.clapper) > .42) { s.clapper = Math.sign(s.clapper) * .42; s.clapperVelocity *= -.48; }
    s.stretchVelocity += (-100 * s.stretch - 10 * s.stretchVelocity) * step;
    s.stretch += s.stretchVelocity * step; s.remainder -= step;
  }
}
