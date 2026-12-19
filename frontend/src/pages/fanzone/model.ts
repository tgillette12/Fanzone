export type League =
  | 'NFL'
  | 'NBA'
  | 'NCAAF'
  | 'NCAAB'
  | 'MLB'
  | 'NHL'
  | 'Esports';
export const leagues: League[] = [
  'NFL',
  'NBA',
  'NCAAF',
  'NCAAB',
  'MLB',
  'NHL',
  'Esports',
];
export type Pick = 'away' | 'home' | 'tie';
export type Score = { away: number; home: number };
export type MatchupInput = {
  league: League;
  away: string;
  home: string;
  startsAt: string;
};
export type Matchup = MatchupInput & {
  id: string;
  result: Score | null;
  predictionCount: number;
  counts: Record<Pick, number> | null;
};
export type PredictionInput = { pick: Pick; score: Score | null };
export type Prediction = PredictionInput & {
  matchupId: string;
  points: number | null;
};
export type Standing = {
  username: string;
  fullname: string;
  points: number;
  correct: number;
  settled: number;
  total: number;
};
export type Overview = {
  matchups: Matchup[];
  predictions: Prediction[];
  standings: Standing[];
  serverNow: string;
};
export type User = { username: string; fullname: string; admin: boolean };
export type Status = 'open' | 'locked' | 'final';
export interface FanZoneApi {
  overview(): Promise<Overview>;
  predict(id: string, prediction: PredictionInput): Promise<void>;
  create(input: MatchupInput): Promise<void>;
  edit(id: string, input: MatchupInput): Promise<void>;
  settle(id: string, result: Score): Promise<void>;
}
export function status(matchup: Matchup, now: number): Status {
  return matchup.result
    ? 'final'
    : Date.parse(matchup.startsAt) <= now
      ? 'locked'
      : 'open';
}
export function winner(score: Score): Pick {
  return score.away === score.home
    ? 'tie'
    : score.away > score.home
      ? 'away'
      : 'home';
}
export function scorePrediction(
  prediction: PredictionInput,
  result: Score,
): number {
  if (prediction.pick !== winner(result)) return 0;
  return (
    10 +
    (prediction.score?.away === result.away &&
    prediction.score.home === result.home
      ? 5
      : 0)
  );
}
export function validScore(score: Score): boolean {
  return [score.away, score.home].every(
    (n) => Number.isInteger(n) && n >= 0 && n <= 999,
  );
}
export function parseScore(away: string, home: string): Score | null {
  if (away.trim() === '' || home.trim() === '') return null;
  const value = { away: Number(away), home: Number(home) };
  return validScore(value) ? value : null;
}
export function pickName(match: Matchup, pick: Pick): string {
  return pick === 'tie' ? 'Tie' : match[pick];
}
export function accuracy(correct: number, total: number): string {
  return total ? `${Math.round((correct / total) * 100)}%` : '—';
}
export function sortedStandings(standings: Standing[]): Standing[] {
  return [...standings].sort(
    (a, b) =>
      b.points - a.points ||
      b.correct - a.correct ||
      a.username.localeCompare(b.username),
  );
}
export function localDateInput(iso: string): string {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
