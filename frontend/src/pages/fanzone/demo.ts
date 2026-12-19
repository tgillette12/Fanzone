// Local-only fixture for frontend development. Never imported by the production route.
import type {
  FanZoneApi,
  Matchup,
  MatchupInput,
  Overview,
  PredictionInput,
  Score,
  User,
} from './model';
import { scorePrediction, status, validScore, winner } from './model';
export const demoUsers: User[] = [
  { username: 'demo-admin', fullname: 'Demo Admin', admin: true },
  { username: 'demo-player', fullname: 'Demo Player', admin: false },
  { username: 'hokiefan', fullname: 'Hokie Fan', admin: false },
  { username: 'courtside', fullname: 'Courtside', admin: false },
];
type Entry = PredictionInput & { username: string; matchupId: string };
export function createDemoStore() {
  const date = (hours: number) =>
    new Date(Date.now() + hours * 3600000).toISOString();
  const make = (
    id: string,
    league: Matchup['league'],
    away: string,
    home: string,
    hours: number,
    result: Score | null = null,
  ): Matchup => ({
    id,
    league,
    away,
    home,
    startsAt: date(hours),
    result,
    predictionCount: 0,
    counts: null,
  });
  let matches = [
    make('1', 'NFL', 'Philadelphia Eagles', 'Dallas Cowboys', 2),
    make('2', 'NBA', 'Boston Celtics', 'Los Angeles Lakers', 5),
    make('3', 'NCAAF', 'Virginia Tech', 'Virginia', 26),
    make('4', 'NFL', 'Buffalo Bills', 'Kansas City Chiefs', -1),
    make('5', 'NBA', 'New York Knicks', 'Miami Heat', -24, {
      away: 108,
      home: 101,
    }),
  ];
  let entries: Entry[] = [
    { username: 'demo-player', matchupId: '5', pick: 'away', score: null },
    {
      username: 'hokiefan',
      matchupId: '5',
      pick: 'away',
      score: { away: 108, home: 101 },
    },
    { username: 'courtside', matchupId: '5', pick: 'home', score: null },
    { username: 'hokiefan', matchupId: '1', pick: 'away', score: null },
    { username: 'courtside', matchupId: '1', pick: 'home', score: null },
    { username: 'demo-player', matchupId: '4', pick: 'home', score: null },
  ];
  let nextId = 6;
  function find(id: string) {
    const m = matches.find((x) => x.id === id);
    if (!m) throw new Error('Matchup not found.');
    return m;
  }
  function validate(input: MatchupInput) {
    if (
      !input.away.trim() ||
      !input.home.trim() ||
      input.away.trim().toLowerCase() === input.home.trim().toLowerCase()
    )
      throw new Error('Enter two different teams.');
    if (
      !Number.isFinite(Date.parse(input.startsAt)) ||
      Date.parse(input.startsAt) <= Date.now()
    )
      throw new Error('Choose a future start time.');
  }
  return {
    apiFor(user: User): FanZoneApi {
      function admin() {
        if (!user.admin) throw new Error('Administrator access required.');
      }
      return {
        async overview(): Promise<Overview> {
          return {
            serverNow: new Date().toISOString(),
            matchups: matches.map((m) => {
              const picks = entries.filter((p) => p.matchupId === m.id);
              const counts = { away: 0, home: 0, tie: 0 };
              picks.forEach((p) => counts[p.pick]++);
              return {
                ...m,
                predictionCount: picks.length,
                counts: status(m, Date.now()) === 'open' ? null : counts,
              };
            }),
            predictions: entries
              .filter((p) => p.username === user.username)
              .map((p) => ({
                matchupId: p.matchupId,
                pick: p.pick,
                score: p.score,
                points: find(p.matchupId).result
                  ? scorePrediction(p, find(p.matchupId).result!)
                  : null,
              })),
            standings: demoUsers
              .filter(
                (u) =>
                  !u.admin || entries.some((p) => p.username === u.username),
              )
              .map((u) => {
                const picks = entries.filter((p) => p.username === u.username);
                const finished = picks.filter(
                  (p) => find(p.matchupId).result !== null,
                );
                const points = finished.map((p) =>
                  scorePrediction(p, find(p.matchupId).result!),
                );
                return {
                  username: u.username,
                  fullname: u.fullname,
                  points: points.reduce((a, b) => a + b, 0),
                  correct: points.filter((p) => p > 0).length,
                  settled: finished.length,
                  total: picks.length,
                };
              }),
          };
        },
        async predict(id, prediction) {
          if (status(find(id), Date.now()) !== 'open')
            throw new Error('Predictions are locked.');
          if (!['away', 'home', 'tie'].includes(prediction.pick))
            throw new Error('Invalid prediction.');
          if (
            prediction.score &&
            (!validScore(prediction.score) ||
              winner(prediction.score) !== prediction.pick)
          )
            throw new Error('Score must match selected outcome.');
          entries = [
            ...entries.filter(
              (p) => p.matchupId !== id || p.username !== user.username,
            ),
            { ...prediction, matchupId: id, username: user.username },
          ];
        },
        async create(input) {
          admin();
          validate(input);
          matches.push({
            ...input,
            id: String(nextId++),
            result: null,
            predictionCount: 0,
            counts: null,
          });
        },
        async edit(id, input) {
          admin();
          validate(input);
          const m = find(id);
          if (
            status(m, Date.now()) !== 'open' ||
            entries.some((p) => p.matchupId === id)
          )
            throw new Error('This matchup cannot be edited.');
          matches = matches.map((x) => (x.id === id ? { ...x, ...input } : x));
        },
        async settle(id, result) {
          admin();
          const m = find(id);
          if (status(m, Date.now()) !== 'locked' || !validScore(result))
            throw new Error('Only locked matchups may be finalized.');
          matches = matches.map((x) => (x.id === id ? { ...x, result } : x));
        },
      };
    },
  };
}
