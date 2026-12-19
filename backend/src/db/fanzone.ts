import { randomUUID } from 'node:crypto';
import pg from 'pg';
import type { PoolClient } from 'pg';
import { config } from '../config.js';
import { isOpen, scorePrediction } from '../lib/fanzone-rules.js';
import type {
  MatchupInput,
  Pick,
  PredictionInput,
  Score,
} from '../lib/fanzone-rules.js';

export class FanZoneError extends Error {
  constructor(
    public statusCode: number,
    message: string,
  ) {
    super(message);
  }
}
type MatchRow = {
  id: string;
  league: MatchupInput['league'];
  away: string;
  home: string;
  starts_at: Date;
  result_away: number | null;
  result_home: number | null;
};
type PickRow = {
  matchup_id: string;
  user_id: number;
  pick: Pick;
  score_away: number | null;
  score_home: number | null;
};
type UserRow = {
  id: number;
  username: string;
  fullname: string | null;
  admin: boolean;
};
type Standing = {
  username: string;
  fullname: string;
  points: number;
  correct: number;
  settled: number;
  total: number;
};
function score(away: number | null, home: number | null): Score | null {
  return away === null || home === null ? null : { away, home };
}
function result(m: MatchRow) {
  return score(m.result_away, m.result_home);
}
function prediction(p: PickRow): PredictionInput {
  return { pick: p.pick, score: score(p.score_away, p.score_home) };
}

// A separate pool keeps the feature isolated from existing ORM code. Each replica
// uses the same configured PostgreSQL database; no state is held in memory.
export function createFanZoneStore(onError: (error: Error) => void) {
  const pool = new pg.Pool({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    database: config.db.dbname,
    max: 4,
  });
  pool.on('error', onError);
  async function transaction<T>(
    fn: (c: PoolClient) => Promise<T>,
    readOnly = false,
  ): Promise<T> {
    const c = await pool.connect();
    try {
      await c.query(
        readOnly ? 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY' : 'BEGIN',
      );
      const value = await fn(c);
      await c.query('COMMIT');
      return value;
    } catch (e) {
      await c.query('ROLLBACK');
      throw e;
    } finally {
      c.release();
    }
  }
  async function clock(c: PoolClient): Promise<Date> {
    const q = await c.query<{ now: Date }>('SELECT clock_timestamp() AS now');
    return q.rows[0].now;
  }
  async function lockedMatch(c: PoolClient, id: string): Promise<MatchRow> {
    const q = await c.query<MatchRow>(
      'SELECT * FROM fanzone_matchups WHERE id=$1 FOR UPDATE',
      [id],
    );
    if (!q.rows[0]) throw new FanZoneError(404, 'Matchup not found.');
    return q.rows[0];
  }
  function requireFuture(input: MatchupInput, now: Date) {
    if (Date.parse(input.startsAt) <= now.getTime())
      throw new FanZoneError(400, 'Choose a future start time.');
  }
  return {
    close: () => pool.end(),
    async overview(userId: number) {
      return transaction(async (c) => {
        const now = await clock(c);
        const matches = (
          await c.query<MatchRow>(
            'SELECT * FROM fanzone_matchups ORDER BY starts_at, id',
          )
        ).rows;
        const picks = (
          await c.query<PickRow>('SELECT * FROM fanzone_predictions')
        ).rows;
        const users = (
          await c.query<UserRow>(
            'SELECT "id" AS id, "username" AS username, "fullname" AS fullname, "admin" AS admin FROM "users"',
          )
        ).rows;
        const matchById = new Map(matches.map((m) => [m.id, m]));
        const counts = new Map<string, Record<Pick, number>>();
        const standings = new Map<number, Standing>();
        for (const u of users) {
          standings.set(u.id, {
            username: u.username,
            fullname: u.fullname || u.username,
            points: 0,
            correct: 0,
            settled: 0,
            total: 0,
          });
        }
        const own = [];
        for (const p of picks) {
          const m = matchById.get(p.matchup_id);
          const row = standings.get(p.user_id);
          if (!m || !row) continue;
          const count = counts.get(m.id) ?? { away: 0, home: 0, tie: 0 };
          count[p.pick]++;
          counts.set(m.id, count);
          const final = result(m);
          const points =
            final === null ? null : scorePrediction(prediction(p), final);
          row.total++;
          if (points !== null) {
            row.points += points;
            row.settled++;
            if (points > 0) row.correct++;
          }
          if (p.user_id === userId)
            own.push({ matchupId: m.id, ...prediction(p), points });
        }
        return {
          serverNow: now.toISOString(),
          matchups: matches.map((m) => {
            const count = counts.get(m.id) ?? { away: 0, home: 0, tie: 0 };
            return {
              id: m.id,
              league: m.league,
              away: m.away,
              home: m.home,
              startsAt: m.starts_at.toISOString(),
              result: result(m),
              predictionCount: count.away + count.home + count.tie,
              counts: isOpen(m.starts_at, result(m), now) ? null : count,
            };
          }),
          predictions: own,
          standings: users
            .filter((u) => !u.admin || (standings.get(u.id)?.total ?? 0) > 0)
            .map((u) => standings.get(u.id)!),
        };
      }, true);
    },
    async create(input: MatchupInput) {
      return transaction(async (c) => {
        requireFuture(input, await clock(c));
        const id = randomUUID();
        await c.query(
          'INSERT INTO fanzone_matchups (id,league,away,home,starts_at) VALUES ($1,$2,$3,$4,$5)',
          [id, input.league, input.away, input.home, input.startsAt],
        );
        return id;
      });
    },
    async edit(id: string, input: MatchupInput) {
      return transaction(async (c) => {
        const m = await lockedMatch(c, id);
        const now = await clock(c);
        requireFuture(input, now);
        if (!isOpen(m.starts_at, result(m), now))
          throw new FanZoneError(409, 'This matchup cannot be edited.');
        const p = await c.query(
          'SELECT 1 FROM fanzone_predictions WHERE matchup_id=$1 LIMIT 1',
          [id],
        );
        if (p.rows.length)
          throw new FanZoneError(409, 'This matchup already has predictions.');
        await c.query(
          'UPDATE fanzone_matchups SET league=$2,away=$3,home=$4,starts_at=$5 WHERE id=$1',
          [id, input.league, input.away, input.home, input.startsAt],
        );
      });
    },
    async predict(id: string, userId: number, p: PredictionInput) {
      return transaction(async (c) => {
        const m = await lockedMatch(c, id);
        if (!isOpen(m.starts_at, result(m), await clock(c)))
          throw new FanZoneError(409, 'Predictions are locked.');
        await c.query(
          `INSERT INTO fanzone_predictions (matchup_id,user_id,pick,score_away,score_home) VALUES ($1,$2,$3,$4,$5)
          ON CONFLICT (matchup_id,user_id) DO UPDATE SET pick=EXCLUDED.pick,score_away=EXCLUDED.score_away,score_home=EXCLUDED.score_home`,
          [id, userId, p.pick, p.score?.away ?? null, p.score?.home ?? null],
        );
      });
    },
    async settle(id: string, final: Score) {
      return transaction(async (c) => {
        const m = await lockedMatch(c, id);
        if (result(m) !== null || isOpen(m.starts_at, null, await clock(c)))
          throw new FanZoneError(409, 'Only locked matchups may be finalized.');
        await c.query(
          'UPDATE fanzone_matchups SET result_away=$2,result_home=$3 WHERE id=$1',
          [id, final.away, final.home],
        );
      });
    },
  };
}
