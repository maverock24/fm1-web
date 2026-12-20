// Deterministic DX7-style 4-rate / 4-level envelope generator.
// Pure TypeScript: no Web Audio, no DOM, no Math.random.
//
// Rates and levels are 0..99. Levels are normalised to 0..1 (level / 99).
// A rate r sets the time to traverse the whole 0..1 range:
//   secondsForFullScale(r) = 0.001 + 8 * ((99 - r) / 99)^3
// so rate 99 traverses full scale in 1 ms (48 samples at 48 kHz) and rate 0
// in 8.001 s. A segment from a to b is a linear ramp that takes
// |b - a| * secondsForFullScale(r), and it snaps exactly onto its target.
//
// Stages: 0 = R1 -> L1, 1 = R2 -> L2, 2 = R3 -> L3 (held until note-off),
// 3 = R4 -> release target. The release target defaults to 0 (operator EGs,
// finishing on exact +0.0); pass releaseTarget 50 for the pitch envelope,
// where level 50 is neutral.

export interface EgOptions {
  /** Level (0..99) the release stage R4 aims for. Defaults to 0. */
  releaseTarget?: number;
}

function clamp99(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(99, Math.max(0, Math.round(value)));
}

/** Seconds to traverse the full 0..1 level range at `rate` (0..99). */
export function egRateSeconds(rate: number): number {
  const t = (99 - clamp99(rate)) / 99;
  return 0.001 + 8 * t * t * t;
}

export class Eg {
  private readonly levels: number[];
  private readonly increment: number[];
  private readonly releaseTarget: number;
  private readonly sampleRate: number;
  private stage = 0;
  private current = 0;
  private target = 0;
  private started = false;
  private _finished = false;

  constructor(
    rates: readonly [number, number, number, number],
    levels: readonly [number, number, number, number],
    sampleRate: number,
    options: EgOptions = {},
  ) {
    this.sampleRate = sampleRate;
    this.levels = levels.map((l) => clamp99(l) / 99);
    this.increment = rates.map(
      (r) => 1 / (egRateSeconds(r) * sampleRate),
    );
    this.releaseTarget = clamp99(options.releaseTarget ?? 0) / 99;
  }

  /**
   * Replace rates and levels without resetting the stage or current level, so
   * a live voice picks up patch edits mid-envelope.
   */
  setConfig(
    rates: readonly [number, number, number, number],
    levels: readonly [number, number, number, number],
  ): void {
    for (let i = 0; i < 4; i++) {
      this.levels[i] = clamp99(levels[i]) / 99;
      this.increment[i] = 1 / (egRateSeconds(rates[i]) * this.sampleRate);
    }
    if (this.started) this.prepareStage();
  }

  /** True once a note-off release has landed on its target (exact 0 by default). */
  get finished(): boolean {
    return this._finished;
  }

  /** Last emitted level, 0..1. */
  get value(): number {
    return this.current;
  }

  /** Start the attack stage from level 0. */
  noteOn(): void {
    this.stage = 0;
    this.started = true;
    this._finished = false;
    this.current = 0;
    this.prepareStage();
  }

  /** Enter the release stage (R4) towards the release target. */
  noteOff(): void {
    if (!this.started || this.stage === 3) return;
    this.stage = 3;
    this.prepareStage();
  }

  nextSample(): number {
    if (!this.started || this._finished) return 0;
    if (this.current === this.target) {
      this.reachedTarget();
      return this.current;
    }
    const step = this.increment[this.stage];
    if (this.target > this.current) {
      this.current = Math.min(this.target, this.current + step);
    } else {
      this.current = Math.max(this.target, this.current - step);
    }
    if (this.current === this.target) {
      this.reachedTarget();
    }
    return this.current;
  }

  private prepareStage(): void {
    if (this.stage === 0) this.target = this.levels[0];
    else if (this.stage === 1) this.target = this.levels[1];
    else if (this.stage === 2) this.target = this.levels[2];
    else this.target = this.releaseTarget;
  }

  private reachedTarget(): void {
    // Stage 2 (R3 -> L3) is the sustain plateau: hold L3 until note-off.
    if (this.stage === 2) return;
    if (this.stage === 3) {
      this.current = this.target === 0 ? 0 : this.target;
      this._finished = true;
      return;
    }
    this.stage += 1;
    this.prepareStage();
  }
}

/** Render `frames` samples of an EG into a Float32Array. */
export function renderEg(eg: Eg, frames: number): Float32Array {
  const out = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    out[i] = eg.nextSample();
  }
  return out;
}
