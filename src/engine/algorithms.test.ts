import { describe, expect, it } from 'vitest';
import { ALGORITHM_TABLE, carriersOf, feedbackOp } from './algorithms.ts';

describe('ALGORITHM_TABLE', () => {
  it('has 32 rows of 6 flag bytes', () => {
    expect(ALGORITHM_TABLE).toHaveLength(32);
    for (const row of ALGORITHM_TABLE) {
      expect(row).toHaveLength(6);
      for (const flags of row) {
        expect(Number.isInteger(flags)).toBe(true);
        expect(flags).toBeGreaterThanOrEqual(0);
        expect(flags).toBeLessThanOrEqual(0xff);
      }
    }
  });

  it('matches the msfa/Dexed bytes on the spot-checked rows', () => {
    expect(ALGORITHM_TABLE[2]).toEqual([0xc1, 0x11, 0x14, 0x01, 0x11, 0x14]);
    expect(ALGORITHM_TABLE[5]).toEqual([0xc1, 0x94, 0x01, 0x14, 0x01, 0x14]);
    expect(ALGORITHM_TABLE[8]).toEqual([0x01, 0x11, 0x05, 0x14, 0xc1, 0x14]);
    expect(ALGORITHM_TABLE[17]).toEqual([0x01, 0x11, 0x11, 0xc5, 0x05, 0x14]);
    expect(ALGORITHM_TABLE[31]).toEqual([0xc4, 0x04, 0x04, 0x04, 0x04, 0x04]);
  });

  it('gives every algorithm at least one carrier', () => {
    for (let algo = 0; algo < 32; algo++) {
      const carriers = carriersOf(algo);
      expect(
        carriers.length,
        `carriers of algorithm ${algo}`,
      ).toBeGreaterThanOrEqual(1);
      for (const k of carriers) {
        expect(k, `carrier index of algorithm ${algo}`).toBeGreaterThanOrEqual(
          0,
        );
        expect(k, `carrier index of algorithm ${algo}`).toBeLessThanOrEqual(5);
        expect((ALGORITHM_TABLE[algo][k] & 3) === 0).toBe(true);
      }
    }
  });

  it('gives every algorithm exactly one feedback op', () => {
    for (let algo = 0; algo < 32; algo++) {
      const matches = ALGORITHM_TABLE[algo].filter((f) => (f & 0xc0) === 0xc0);
      expect(matches, `feedback ops of algorithm ${algo}`).toHaveLength(1);
      expect(feedbackOp(algo), `feedback op of algorithm ${algo}`).toBe(
        ALGORITHM_TABLE[algo].indexOf(matches[0]),
      );
    }
  });

  it('gives algorithm 0 two carriers and algorithm 31 six', () => {
    expect(carriersOf(0)).toHaveLength(2);
    expect(carriersOf(0)).toEqual([3, 5]);
    expect(carriersOf(31)).toHaveLength(6);
    expect(carriersOf(31)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('spot-checks routing literals for algorithms 2, 5, 8, 17 and 31', () => {
    expect(carriersOf(2)).toEqual([2, 5]);
    expect(feedbackOp(2)).toBe(0);
    expect(carriersOf(5)).toEqual([1, 3, 5]);
    expect(feedbackOp(5)).toBe(0);
    expect(carriersOf(8)).toEqual([3, 5]);
    expect(feedbackOp(8)).toBe(4);
    expect(carriersOf(17)).toEqual([5]);
    expect(feedbackOp(17)).toBe(3);
    expect(carriersOf(31)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(feedbackOp(31)).toBe(0);
  });

  it('rejects an algorithm index outside the integers 0..31', () => {
    expect(() => carriersOf(-1)).toThrow(RangeError);
    expect(() => carriersOf(32)).toThrow(RangeError);
    expect(() => carriersOf(1.5)).toThrow(RangeError);
    expect(() => feedbackOp(32)).toThrow(RangeError);
  });
});
