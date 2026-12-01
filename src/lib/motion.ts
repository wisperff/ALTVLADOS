// Keep these exit delays in sync with the transitions in globals.css.
export const TICKET_EXIT_MS = 250;
export const MENU_EXIT_MS = 200;
export const REDUCED_EXIT_MS = 80;

export type MotionPoint = { x: number; y: number };

/** Seconds between animation frames, with a bounded step after a long pause. */
export function motionDelta(now: number, previous: number): number {
  if (!Number.isFinite(now) || !Number.isFinite(previous)) return 0;
  if (previous === 0) return 1 / 60;
  return Math.max(0, Math.min(.05, (now - previous) / 1000));
}

/** Frame-rate-independent damping; callers own the RAF and can sleep when settled. */
export function dampPoint(
  current: MotionPoint,
  target: MotionPoint,
  dt: number,
  speed = 10,
  epsilon = .02,
): boolean {
  const factor = 1 - Math.exp(-Math.max(0, speed) * (Number.isFinite(dt) ? Math.max(0, dt) : 0));
  current.x += (target.x - current.x) * factor;
  current.y += (target.y - current.y) * factor;
  if (Math.hypot(target.x - current.x, target.y - current.y) < epsilon) {
    current.x = target.x;
    current.y = target.y;
    return false;
  }
  return true;
}
