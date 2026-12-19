import { z } from 'zod';

export const scoreSchema = z
  .object({
    away: z.number().int().min(0).max(999),
    home: z.number().int().min(0).max(999),
  })
  .strict();
export const pickSchema = z.enum(['away', 'home', 'tie']);
export const matchupSchema = z
  .object({
    league: z.enum(['NFL', 'NBA', 'NCAAF', 'NCAAB', 'MLB', 'NHL', 'Esports']),
    away: z.string().trim().min(1).max(80),
    home: z.string().trim().min(1).max(80),
    startsAt: z.iso.datetime({ offset: true }),
  })
  .strict()
  .refine((m) => m.away.toLowerCase() !== m.home.toLowerCase(), {
    message: 'Enter two different teams.',
  });
export type Score = z.infer<typeof scoreSchema>;
export type Pick = z.infer<typeof pickSchema>;
export type MatchupInput = z.infer<typeof matchupSchema>;
export function winner(score: Score): Pick {
  return score.away === score.home
    ? 'tie'
    : score.away > score.home
      ? 'away'
      : 'home';
}
export const predictionSchema = z
  .object({
    pick: pickSchema,
    score: scoreSchema.nullable(),
  })
  .strict()
  .refine((p) => p.score === null || winner(p.score) === p.pick, {
    message: 'Score must match selected outcome.',
  });
export type PredictionInput = z.infer<typeof predictionSchema>;
export function scorePrediction(p: PredictionInput, result: Score): number {
  if (p.pick !== winner(result)) return 0;
  return (
    10 + (p.score?.away === result.away && p.score.home === result.home ? 5 : 0)
  );
}
export function isOpen(
  startsAt: Date,
  result: Score | null,
  now: Date,
): boolean {
  return result === null && startsAt.getTime() > now.getTime();
}
