import { describe, expect, it } from 'vitest';
import {
  isOpen,
  matchupSchema,
  predictionSchema,
  scorePrediction,
  scoreSchema,
  winner,
} from '../src/lib/fanzone-rules.js';
describe('FanZone scoring and validation', () => {
  const result = { away: 28, home: 21 };
  it('awards ten for a correct winner without a score', () =>
    expect(scorePrediction({ pick: 'away', score: null }, result)).toBe(10));
  it('awards fifteen for an exact score', () =>
    expect(scorePrediction({ pick: 'away', score: result }, result)).toBe(15));
  it('awards zero for an incorrect pick', () =>
    expect(scorePrediction({ pick: 'home', score: null }, result)).toBe(0));
  it('handles ties', () => {
    expect(winner({ away: 2, home: 2 })).toBe('tie');
    expect(
      scorePrediction(
        { pick: 'tie', score: { away: 2, home: 2 } },
        { away: 2, home: 2 },
      ),
    ).toBe(15);
  });
  it('rejects contradictory scores', () =>
    expect(
      predictionSchema.safeParse({ pick: 'home', score: result }).success,
    ).toBe(false));
  it('rejects out-of-range or noninteger scores', () => {
    for (const away of [-1, 1000, 1.5, '1'])
      expect(scoreSchema.safeParse({ away, home: 0 }).success).toBe(false);
  });
  it('locks at the exact deadline', () => {
    const now = new Date('2026-12-07T12:00:00Z');
    expect(isOpen(now, null, now)).toBe(false);
    expect(isOpen(new Date(now.getTime() + 1), null, now)).toBe(true);
    expect(isOpen(new Date(now.getTime() + 1), result, now)).toBe(false);
  });
  it('rejects duplicate team names and unsupported leagues', () => {
    const m = {
      league: 'NFL',
      away: 'A',
      home: ' a ',
      startsAt: '2026-12-08T12:00:00Z',
    };
    expect(matchupSchema.safeParse(m).success).toBe(false);
    expect(
      matchupSchema.safeParse({ ...m, home: 'B', league: 'invalid' }).success,
    ).toBe(false);
    expect(matchupSchema.safeParse({ ...m, home: 'B' }).success).toBe(true);
  });
});
