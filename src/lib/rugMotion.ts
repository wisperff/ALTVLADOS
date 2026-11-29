export type RugBandMotion = {
  offset: number;
  velocity: number;
  accent: number;
};

export type RugMotion = {
  readonly bands: readonly RugBandMotion[];
  strike(index: number, strength: number, direction: number): void;
  step(dt: number): boolean;
  reset(): void;
  wakeWave(): void;
};

const MAX_OFFSET = 10;
const MAX_VELOCITY = 140;
const MAX_FRAME_TIME = 1 / 30;
const SUBSTEP_TIME = 1 / 120;
const SPRING = 170;
const COUPLING = 95;
const DAMPING = 12;
const ACCENT_DECAY = 3.2;

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

/** SVG-unit springs; the caller owns requestAnimationFrame and passes seconds. */
export function createRugMotion(count: number): RugMotion {
  const size = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  const bands: RugBandMotion[] = Array.from({ length: size }, () => ({
    offset: 0,
    velocity: 0,
    accent: 0,
  }));
  const acceleration = new Float64Array(size);

  function reset() {
    for (const band of bands) {
      band.offset = 0;
      band.velocity = 0;
      band.accent = 0;
    }
  }

  function active() {
    return bands.some(band =>
      Math.abs(band.offset) > 0.015 || Math.abs(band.velocity) > 0.06 || band.accent > 0.01,
    );
  }

  function strike(index: number, strength: number, direction: number) {
    if (!Number.isInteger(index) || index < 0 || index >= size || !Number.isFinite(strength)) return;
    const power = clamp(strength, 0, 1);
    if (power === 0) return;
    const sign = Number.isFinite(direction) && direction < 0 ? -1 : 1;

    for (let neighbor = Math.max(0, index - 3); neighbor <= Math.min(size - 1, index + 3); neighbor += 1) {
      const falloff = (1 - Math.abs(neighbor - index) / 4) ** 2;
      const impulse = power * falloff;
      const band = bands[neighbor];
      band.offset = clamp(band.offset + sign * impulse * 1.6, -MAX_OFFSET, MAX_OFFSET);
      band.velocity = clamp(band.velocity + sign * impulse * 96, -MAX_VELOCITY, MAX_VELOCITY);
      band.accent = Math.max(band.accent, impulse);
    }
  }

  function step(dt: number) {
    const elapsed = Number.isFinite(dt) ? clamp(dt, 0, MAX_FRAME_TIME) : 0;
    if (elapsed > 0) {
      const substeps = Math.ceil(elapsed / SUBSTEP_TIME);
      const h = elapsed / substeps;
      const damping = Math.exp(-DAMPING * h);
      const accentDamping = Math.exp(-ACCENT_DECAY * h);

      for (let substep = 0; substep < substeps; substep += 1) {
        // Read every old position before moving any band, keeping waves symmetric.
        for (let index = 0; index < size; index += 1) {
          const offset = bands[index].offset;
          const left = index > 0 ? bands[index - 1].offset : offset;
          const right = index + 1 < size ? bands[index + 1].offset : offset;
          acceleration[index] = -SPRING * offset + COUPLING * (left + right - 2 * offset);
        }
        for (let index = 0; index < size; index += 1) {
          const band = bands[index];
          band.velocity = clamp((band.velocity + acceleration[index] * h) * damping, -MAX_VELOCITY, MAX_VELOCITY);
          const nextOffset = band.offset + band.velocity * h;
          band.offset = clamp(nextOffset, -MAX_OFFSET, MAX_OFFSET);
          // A hard limit absorbs energy instead of feeding a rebound loop.
          if (Math.abs(nextOffset) > MAX_OFFSET && band.velocity * nextOffset > 0) band.velocity = 0;
          band.accent *= accentDamping;
        }
      }
    }

    if (active()) return true;
    reset();
    return false;
  }

  function wakeWave() {
    for (let index = 0; index < size; index += 1) {
      const band = bands[index];
      const phase = index * 0.43;
      const envelope = 0.55 + 0.45 * Math.sin(size > 1 ? index / (size - 1) * Math.PI : 0);
      band.offset = clamp(band.offset + Math.cos(phase) * 2.5 * envelope, -MAX_OFFSET, MAX_OFFSET);
      band.velocity = clamp(band.velocity + Math.sin(phase) * 54 * envelope, -MAX_VELOCITY, MAX_VELOCITY);
      band.accent = Math.max(band.accent, 0.55 + Math.abs(Math.sin(phase)) * 0.45);
    }
  }

  return { bands, strike, step, reset, wakeWave };
}
