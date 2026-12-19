import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import type {
  FanZoneApi,
  League,
  Matchup,
  MatchupInput,
  Overview,
  Pick,
  Prediction,
  PredictionInput,
  Score,
  User,
} from './model';
import {
  accuracy,
  leagues,
  localDateInput,
  parseScore,
  pickName,
  sortedStandings,
  status,
  winner,
} from './model';
import './fanzone.css';

type Tab = 'matchups' | 'history' | 'standings' | 'admin';
const labels: Record<Tab, string> = {
  matchups: 'Matchups',
  history: 'My picks',
  standings: 'Leaderboard',
  admin: 'Admin console',
};
const leagueMark: Record<League, string> = {
  NFL: 'FB',
  NBA: 'BB',
  NCAAF: 'CF',
  NCAAB: 'CB',
  MLB: 'BS',
  NHL: 'HK',
  Esports: 'GG',
};
const fmt = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
const errorText = (error: unknown) =>
  error instanceof Error ? error.message : 'Something went wrong. Try again.';
const mark = (name: string) =>
  name
    .split(/\s+/)
    .slice(-2)
    .map((word) => word[0]?.toUpperCase())
    .join('');

function Empty({ children }: { children: ReactNode }) {
  return <div className="fz-empty">{children}</div>;
}
function Pill({ match, now }: { match: Matchup; now: number }) {
  const s = status(match, now);
  return (
    <span className={`fz-pill fz-${s}`}>
      <i />
      {s === 'open'
        ? 'Open for picks'
        : s === 'locked'
          ? 'Picks locked'
          : 'Final'}
    </span>
  );
}
function ScoreInputs({
  away,
  home,
  setAway,
  setHome,
  match,
  required = false,
}: {
  away: string;
  home: string;
  setAway: (v: string) => void;
  setHome: (v: string) => void;
  match: Matchup;
  required?: boolean;
}) {
  return (
    <div className="fz-score-inputs">
      <label>
        <span>{match.away}</span>
        <input
          type="number"
          inputMode="numeric"
          min="0"
          max="999"
          step="1"
          placeholder="0"
          required={required}
          value={away}
          onChange={(e) => setAway(e.target.value)}
        />
      </label>
      <span className="fz-score-dash">:</span>
      <label>
        <span>{match.home}</span>
        <input
          type="number"
          inputMode="numeric"
          min="0"
          max="999"
          step="1"
          placeholder="0"
          required={required}
          value={home}
          onChange={(e) => setHome(e.target.value)}
        />
      </label>
    </div>
  );
}
function Community({ match }: { match: Matchup }) {
  if (!match.counts || !match.predictionCount) return null;
  const rows: Pick[] = ['away', 'home', 'tie'];
  return (
    <div className="fz-community">
      <div className="fz-small fz-muted">COMMUNITY PICKS</div>
      <div className="fz-distribution" aria-label="Community pick distribution">
        {rows.map((p) => (
          <span
            key={p}
            className={`fz-bar-${p}`}
            style={{
              width: `${(100 * (match.counts?.[p] ?? 0)) / match.predictionCount}%`,
            }}
          />
        ))}
      </div>
      <div className="fz-community-labels">
        {rows.map((p) => (
          <span key={p}>
            {pickName(match, p)}{' '}
            <b>
              {Math.round(
                (100 * (match.counts?.[p] ?? 0)) / match.predictionCount,
              )}
              %
            </b>
          </span>
        ))}
      </div>
    </div>
  );
}
function MatchCard({
  match,
  prediction,
  now,
  busy,
  onSave,
}: {
  match: Matchup;
  prediction?: Prediction;
  now: number;
  busy: boolean;
  onSave: (input: PredictionInput) => Promise<boolean>;
}) {
  const [pick, setPick] = useState<Pick | null>(prediction?.pick ?? null);
  const [away, setAway] = useState(prediction?.score?.away.toString() ?? '');
  const [home, setHome] = useState(prediction?.score?.home.toString() ?? '');
  const [error, setError] = useState('');
  const open = status(match, now) === 'open';
  const dirty =
    pick !== (prediction?.pick ?? null) ||
    away !== (prediction?.score?.away.toString() ?? '') ||
    home !== (prediction?.score?.home.toString() ?? '');
  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (!pick) {
      setError('Select an outcome first.');
      return;
    }
    const score = parseScore(away, home);
    if ((away !== '' || home !== '') && !score) {
      setError(
        'Enter both scores as whole numbers from 0 to 999, or leave both empty.',
      );
      return;
    }
    if (score && winner(score) !== pick) {
      setError('Your score must match your selected outcome.');
      return;
    }
    await onSave({ pick, score });
  }
  return (
    <article className="fz-match">
      <div className="fz-match-top">
        <span className="fz-league">
          <span className="fz-league-mark">{leagueMark[match.league]}</span>
          {match.league}
        </span>
        <Pill match={match} now={now} />
      </div>
      <div className="fz-match-time">
        {fmt(match.startsAt)} · {match.predictionCount}{' '}
        {match.predictionCount === 1 ? 'pick' : 'picks'}
      </div>
      <div className="fz-teams">
        {(['away', 'home'] as const).map((side) => (
          <div className="fz-team" key={side}>
            <div className={`fz-team-mark fz-team-${side}`}>
              {mark(match[side])}
            </div>
            <div>
              <div className="fz-team-name">{match[side]}</div>
              <div className="fz-small fz-muted">
                {side === 'away' ? 'AWAY' : 'HOME'}
              </div>
            </div>
            {match.result && (
              <strong className="fz-final-score">{match.result[side]}</strong>
            )}
          </div>
        ))}
      </div>
      {open ? (
        <form onSubmit={(e) => void submit(e)} className="fz-pick-form">
          <div className="fz-field-title">
            YOUR PICK <span>10 pts</span>
          </div>
          <div
            className="fz-pick-options"
            role="group"
            aria-label={`Predict ${match.away} versus ${match.home}`}
          >
            {(['away', 'home', 'tie'] as const).map((p) => (
              <button
                type="button"
                key={p}
                className={pick === p ? 'fz-choice fz-selected' : 'fz-choice'}
                aria-pressed={pick === p}
                onClick={() => setPick(p)}
                disabled={busy}
              >
                {pickName(match, p)}
              </button>
            ))}
          </div>
          <div className="fz-field-title">
            EXACT SCORE <span>+5 pts · optional</span>
          </div>
          <ScoreInputs
            match={match}
            away={away}
            home={home}
            setAway={setAway}
            setHome={setHome}
          />
          {error && (
            <p role="alert" className="fz-error-inline">
              {error}
            </p>
          )}
          <button
            type="submit"
            className="fz-primary fz-wide"
            disabled={busy || !pick || (!!prediction && !dirty)}
          >
            {busy
              ? 'Saving…'
              : prediction && !dirty
                ? '✓ Pick saved'
                : prediction
                  ? 'Update prediction'
                  : 'Lock in prediction'}
          </button>
          {prediction && dirty && (
            <small className="fz-muted">
              You can edit your pick until the start time.
            </small>
          )}
        </form>
      ) : (
        <div className="fz-closed">
          <span className="fz-muted">YOUR PICK</span>
          <strong>
            {prediction
              ? pickName(match, prediction.pick)
              : 'No prediction submitted'}
          </strong>
          {prediction?.score && (
            <span>
              {prediction.score.away} – {prediction.score.home}
            </span>
          )}
          {prediction?.points != null && (
            <span className={prediction.points ? 'fz-earned' : 'fz-muted'}>
              {prediction.points ? '+' : ''}
              {prediction.points} pts
            </span>
          )}
          {!match.result && (
            <span className="fz-muted">Awaiting official result</span>
          )}
        </div>
      )}
      <Community match={match} />
    </article>
  );
}
function MatchForm({
  match,
  now,
  busy,
  onSave,
  onCancel,
}: {
  match?: Matchup;
  now: number;
  busy: boolean;
  onSave: (input: MatchupInput) => Promise<boolean>;
  onCancel?: () => void;
}) {
  const [league, setLeague] = useState<League>(match?.league ?? 'NFL');
  const [away, setAway] = useState(match?.away ?? '');
  const [home, setHome] = useState(match?.home ?? '');
  const [startsAt, setStartsAt] = useState(
    match ? localDateInput(match.startsAt) : '',
  );
  const [error, setError] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    const start = new Date(startsAt);
    if (
      !away.trim() ||
      !home.trim() ||
      away.trim().toLowerCase() === home.trim().toLowerCase()
    ) {
      setError('Enter two different teams.');
      return;
    }
    if (!Number.isFinite(start.getTime()) || start.getTime() <= now) {
      setError('Choose a future start time.');
      return;
    }
    if (
      await onSave({
        league,
        away: away.trim(),
        home: home.trim(),
        startsAt: start.toISOString(),
      })
    ) {
      if (!match) {
        setAway('');
        setHome('');
        setStartsAt('');
      }
    }
  }
  return (
    <form className="fz-admin-form" onSubmit={(e) => void submit(e)}>
      <label>
        League
        <select
          value={league}
          onChange={(e) => setLeague(e.target.value as League)}
        >
          {leagues.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
      </label>
      <label>
        Visiting team
        <input
          required
          maxLength={80}
          value={away}
          placeholder="Philadelphia Eagles"
          onChange={(e) => setAway(e.target.value)}
        />
      </label>
      <label>
        Home team
        <input
          required
          maxLength={80}
          value={home}
          placeholder="Dallas Cowboys"
          onChange={(e) => setHome(e.target.value)}
        />
      </label>
      <label>
        Start time (local)
        <input
          required
          type="datetime-local"
          value={startsAt}
          onChange={(e) => setStartsAt(e.target.value)}
        />
      </label>
      {error && (
        <p className="fz-error-inline" role="alert">
          {error}
        </p>
      )}
      <div className="fz-actions">
        <button className="fz-primary" disabled={busy}>
          {busy ? 'Saving…' : match ? 'Save changes' : 'Publish matchup'}
        </button>
        {onCancel && (
          <button className="fz-secondary" type="button" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
function ResultForm({
  match,
  busy,
  onSave,
}: {
  match: Matchup;
  busy: boolean;
  onSave: (score: Score) => Promise<boolean>;
}) {
  const [away, setAway] = useState('');
  const [home, setHome] = useState('');
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    const score = parseScore(away, home);
    if (!score) {
      setError('Enter two valid whole-number scores.');
      return;
    }
    if (!confirm) {
      setError('Confirm that the result is official.');
      return;
    }
    setError('');
    await onSave(score);
  }
  return (
    <form onSubmit={(e) => void submit(e)} className="fz-result-form">
      <ScoreInputs
        match={match}
        away={away}
        home={home}
        setAway={(v) => {
          setAway(v);
          setConfirm(false);
        }}
        setHome={(v) => {
          setHome(v);
          setConfirm(false);
        }}
        required
      />
      <label className="fz-confirm">
        <input
          type="checkbox"
          checked={confirm}
          onChange={(e) => setConfirm(e.target.checked)}
        />{' '}
        I confirm these are the official final scores.
      </label>
      {error && (
        <p className="fz-error-inline" role="alert">
          {error}
        </p>
      )}
      <button className="fz-primary" disabled={busy || !confirm}>
        Finalize & award points
      </button>
    </form>
  );
}

export default function FanZoneDashboard({
  api,
  user,
  demo = false,
}: {
  api: FanZoneApi;
  user: User;
  demo?: boolean;
}) {
  const [tab, setTab] = useState<Tab>('matchups');
  const [league, setLeague] = useState<League | 'All'>('All');
  const [filter, setFilter] = useState<'all' | 'open' | 'locked' | 'final'>(
    'all',
  );
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [clock, setClock] = useState(Date.now());
  const [offset, setOffset] = useState(0);
  const [editing, setEditing] = useState<string | null>(null);
  const requestVersion = useRef(0);
  const saving = useRef(false);
  const refresh = useCallback(async () => {
    const version = ++requestVersion.current;
    try {
      const next = await api.overview();
      if (version !== requestVersion.current) return;
      const time = Date.parse(next.serverNow);
      setOffset(Number.isFinite(time) ? time - Date.now() : 0);
      setData(next);
      setError('');
    } catch (e) {
      if (version === requestVersion.current) setError(errorText(e));
    }
  }, [api]);
  useEffect(() => {
    void refresh();
    const id = window.setInterval(() => {
      if (!document.hidden && !saving.current) void refresh();
    }, 10000);
    return () => {
      ++requestVersion.current;
      window.clearInterval(id);
    };
  }, [refresh]);
  useEffect(() => {
    const id = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const now = clock + offset;
  async function mutate(
    key: string,
    action: () => Promise<void>,
    notice: string,
  ) {
    if (saving.current) return false;
    saving.current = true;
    ++requestVersion.current;
    setBusy(key);
    setError('');
    setMessage('');
    try {
      await action();
      setMessage(notice);
      await refresh();
      return true;
    } catch (e) {
      setError(errorText(e));
      return false;
    } finally {
      saving.current = false;
      setBusy(null);
    }
  }
  const matches = data?.matchups ?? [];
  const predictions = data?.predictions ?? [];
  const ranks = sortedStandings(data?.standings ?? []);
  const me = ranks.find((r) => r.username === user.username);
  const rank = ranks.findIndex((r) => r.username === user.username);
  const open = matches.filter((m) => status(m, now) === 'open');
  const pending = open.filter(
    (m) => !predictions.some((p) => p.matchupId === m.id),
  ).length;
  const shown = matches
    .filter(
      (m) =>
        (league === 'All' || m.league === league) &&
        (filter === 'all' || status(m, now) === filter),
    )
    .sort((a, b) => {
      const order = { open: 0, locked: 1, final: 2 };
      return (
        order[status(a, now)] - order[status(b, now)] ||
        (status(a, now) === 'final'
          ? Date.parse(b.startsAt) - Date.parse(a.startsAt)
          : Date.parse(a.startsAt) - Date.parse(b.startsAt))
      );
    });
  const tabs: Tab[] = user.admin
    ? ['matchups', 'history', 'standings', 'admin']
    : ['matchups', 'history', 'standings'];
  return (
    <div className="fz-shell">
      <div className="fz-top">
        <div className="fz-brand">
          <span className="fz-logo">
            F<span>Z</span>
          </span>
          <div>
            FAN<span>ZONE</span>
            <small>THE PICK'EM CLUB</small>
          </div>
        </div>
        <div className="fz-user">
          <span className="fz-avatar">
            {mark(user.fullname || user.username)}
          </span>
          <span>
            {user.fullname || user.username}
            <small>{user.admin ? 'Commissioner' : 'Competitor'}</small>
          </span>
        </div>
      </div>
      {demo && (
        <div className="fz-demo">
          LOCAL DEMO · Fictional schedule · Changes are not saved to the server
        </div>
      )}
      <div className="fz-hero">
        <div>
          <div className="fz-eyebrow">
            <span /> THE PREDICTION LEAGUE
          </div>
          <h1>
            Make the call.
            <br />
            <em>Own the scoreboard.</em>
          </h1>
          <p>Pick the winners. Predict the score. Climb the leaderboard.</p>
          <button
            className="fz-primary"
            onClick={() => {
              setTab('matchups');
              setFilter('open');
              setLeague('All');
            }}
          >
            Browse open matchups <span aria-hidden="true">↗</span>
          </button>
        </div>
        <div className="fz-hero-art" aria-hidden="true">
          <div className="fz-field-line" />
          <div className="fz-hero-badge">
            <small>YOUR POINTS</small>
            <strong>{me?.points ?? 0}</strong>
            <span>SEASON TOTAL</span>
          </div>
          <div className="fz-hero-caption">10 WINNER / 5 BONUS</div>
        </div>
      </div>
      <div className="fz-stats">
        {[
          {
            title: 'Total points',
            value: me?.points ?? 0,
            foot: 'Season score',
            icon: '★',
          },
          {
            title: 'League rank',
            value: rank >= 0 ? `#${rank + 1}` : '—',
            foot: `${ranks.length} competitors`,
            icon: '↗',
          },
          {
            title: 'Pick accuracy',
            value: accuracy(me?.correct ?? 0, me?.settled ?? 0),
            foot: `${me?.correct ?? 0} correct / ${me?.settled ?? 0} final`,
            icon: '◎',
          },
          {
            title: 'Open picks',
            value: pending,
            foot: 'Ready for your prediction',
            icon: '◷',
          },
        ].map((s) => (
          <div className="fz-stat" key={s.title}>
            <div>
              <span>{s.title}</span>
              <span className="fz-stat-icon">{s.icon}</span>
            </div>
            <strong>{s.value}</strong>
            <small>{s.foot}</small>
          </div>
        ))}
      </div>
      <nav className="fz-tabs" aria-label="FanZone pages">
        {tabs.map((t) => (
          <button
            key={t}
            className={tab === t ? 'fz-tab-active' : ''}
            aria-current={tab === t ? 'page' : undefined}
            onClick={() => {
              setTab(t);
              setMessage('');
            }}
          >
            {labels[t]}
          </button>
        ))}
        <button
          className="fz-refresh"
          onClick={() => void refresh()}
          disabled={busy !== null}
          aria-label="Refresh data"
        >
          ↻ Refresh
        </button>
      </nav>
      {error && (
        <div role="alert" className="fz-alert fz-alert-error">
          {error} <button onClick={() => void refresh()}>Retry</button>
        </div>
      )}
      {message && (
        <div role="status" className="fz-alert">
          ✓ {message}
        </div>
      )}
      {!data ? (
        <Empty>
          {error
            ? 'Unable to load FanZone. Check that the prediction API is running.'
            : 'Loading the competition…'}
        </Empty>
      ) : (
        <>
          {tab === 'matchups' && (
            <>
              <div className="fz-section-head">
                <div>
                  <div className="fz-eyebrow">THE GAME BOARD</div>
                  <h2>Matchups</h2>
                  <p>
                    Predictions lock automatically at the scheduled start time.
                  </p>
                </div>
                <span className="fz-live">
                  <i /> Auto-refresh · 10 sec
                </span>
              </div>
              <div className="fz-filters">
                <div className="fz-leagues" aria-label="Filter league">
                  {(['All', ...leagues] as const).map((l) => (
                    <button
                      aria-pressed={league === l}
                      className={league === l ? 'fz-active-filter' : ''}
                      key={l}
                      onClick={() => setLeague(l)}
                    >
                      {l === 'All' ? 'All sports' : l}
                    </button>
                  ))}
                </div>
                <label className="fz-status-filter">
                  <span>Show</span>
                  <select
                    value={filter}
                    onChange={(e) => setFilter(e.target.value as typeof filter)}
                  >
                    <option value="all">All games</option>
                    <option value="open">Open</option>
                    <option value="locked">Locked</option>
                    <option value="final">Final</option>
                  </select>
                </label>
              </div>
              <div className="fz-match-grid">
                {shown.map((m) => {
                  const p = predictions.find((x) => x.matchupId === m.id);
                  return (
                    <MatchCard
                      key={`${m.id}:${p?.pick ?? ''}:${p?.score?.away ?? ''}:${p?.score?.home ?? ''}`}
                      match={m}
                      prediction={p}
                      now={now}
                      busy={busy !== null}
                      onSave={(input) =>
                        mutate(
                          m.id,
                          () => api.predict(m.id, input),
                          'Prediction saved.',
                        )
                      }
                    />
                  );
                })}
              </div>
              {!shown.length && <Empty>No matchups match these filters.</Empty>}
            </>
          )}
          {tab === 'history' && (
            <>
              <div className="fz-section-head">
                <div>
                  <div className="fz-eyebrow">YOUR TRACK RECORD</div>
                  <h2>My picks</h2>
                  <p>
                    See your saved predictions, final scores, and earned points.
                  </p>
                </div>
              </div>
              {!predictions.length ? (
                <Empty>
                  No predictions yet.{' '}
                  <button
                    className="fz-secondary"
                    onClick={() => setTab('matchups')}
                  >
                    Make your first pick
                  </button>
                </Empty>
              ) : (
                <div className="fz-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Matchup</th>
                        <th>Your prediction</th>
                        <th>Result</th>
                        <th>Status</th>
                        <th>Points</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...predictions]
                        .sort(
                          (a, b) =>
                            Date.parse(
                              matches.find((m) => m.id === b.matchupId)
                                ?.startsAt ?? '',
                            ) -
                            Date.parse(
                              matches.find((m) => m.id === a.matchupId)
                                ?.startsAt ?? '',
                            ),
                        )
                        .map((p) => {
                          const m = matches.find((x) => x.id === p.matchupId);
                          if (!m) return null;
                          return (
                            <tr key={p.matchupId}>
                              <td>
                                <small>
                                  {m.league} · {fmt(m.startsAt)}
                                </small>
                                <strong>
                                  {m.away} @ {m.home}
                                </strong>
                              </td>
                              <td>
                                {pickName(m, p.pick)}
                                {p.score && (
                                  <small>
                                    {p.score.away} – {p.score.home}
                                  </small>
                                )}
                              </td>
                              <td>
                                {m.result
                                  ? `${m.result.away} – ${m.result.home}`
                                  : '—'}
                              </td>
                              <td>
                                <Pill match={m} now={now} />
                              </td>
                              <td className={p.points ? 'fz-earned' : ''}>
                                {p.points == null ? '—' : `+${p.points}`}
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
          {tab === 'standings' && (
            <>
              <div className="fz-section-head">
                <div>
                  <div className="fz-eyebrow">THE COMPETITION</div>
                  <h2>Leaderboard</h2>
                  <p>
                    Ranked by total points, then correct picks, then username.
                  </p>
                </div>
              </div>
              {ranks.length ? (
                <>
                  <div className="fz-podium">
                    {ranks.slice(0, 3).map((r, i) => (
                      <div
                        key={r.username}
                        className={`fz-podium-card fz-place-${i + 1}`}
                      >
                        <span>#{i + 1}</span>
                        <div className="fz-avatar">
                          {mark(r.fullname || r.username)}
                        </div>
                        <strong>{r.fullname || r.username}</strong>
                        <b>
                          {r.points} <small>PTS</small>
                        </b>
                      </div>
                    ))}
                  </div>
                  <div className="fz-table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Rank</th>
                          <th>Competitor</th>
                          <th>Correct</th>
                          <th>Accuracy</th>
                          <th>Total picks</th>
                          <th>Points</th>
                        </tr>
                      </thead>
                      <tbody>
                        {ranks.map((r, i) => (
                          <tr
                            key={r.username}
                            className={
                              r.username === user.username ? 'fz-me' : ''
                            }
                          >
                            <td>#{i + 1}</td>
                            <td>
                              <strong>
                                {r.fullname || r.username}{' '}
                                {r.username === user.username && (
                                  <span className="fz-you">YOU</span>
                                )}
                              </strong>
                              <small>@{r.username}</small>
                            </td>
                            <td>
                              {r.correct}/{r.settled}
                            </td>
                            <td>{accuracy(r.correct, r.settled)}</td>
                            <td>{r.total}</td>
                            <td className="fz-earned">{r.points}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <Empty>No competitors yet.</Empty>
              )}
            </>
          )}
          {tab === 'admin' && user.admin && (
            <>
              <div className="fz-section-head">
                <div>
                  <div className="fz-eyebrow">COMMISSIONER ACCESS</div>
                  <h2>Manage competition</h2>
                  <p>
                    Publish matchups and finalize official results. Scoring is
                    automatic.
                  </p>
                </div>
              </div>
              <div className="fz-admin-grid">
                <section className="fz-panel">
                  <h3>New matchup</h3>
                  <p className="fz-muted">
                    Add a game to the prediction board.
                  </p>
                  <MatchForm
                    now={now}
                    busy={busy !== null}
                    onSave={(input) =>
                      mutate(
                        'create',
                        () => api.create(input),
                        'Matchup published.',
                      )
                    }
                  />
                </section>
                <section className="fz-panel">
                  <h3>Manage matchups</h3>
                  <p className="fz-muted">
                    Edit unplayed games with no picks, or settle locked games.
                  </p>
                  {!matches.length && <Empty>No matchups yet.</Empty>}
                  {[...matches]
                    .sort(
                      (a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt),
                    )
                    .map((m) => (
                      <div className="fz-admin-row" key={m.id}>
                        <div className="fz-admin-row-head">
                          <div>
                            <strong>
                              {m.away} @ {m.home}
                            </strong>
                            <small>
                              {m.league} · {fmt(m.startsAt)} ·{' '}
                              {m.predictionCount} picks
                            </small>
                          </div>
                          <Pill match={m} now={now} />
                        </div>
                        {status(m, now) === 'locked' && (
                          <ResultForm
                            match={m}
                            busy={busy !== null}
                            onSave={(score) =>
                              mutate(
                                m.id,
                                () => api.settle(m.id, score),
                                'Result finalized. Standings updated.',
                              )
                            }
                          />
                        )}
                        {status(m, now) === 'open' &&
                          !m.predictionCount &&
                          (editing === m.id ? (
                            <MatchForm
                              key={m.id}
                              match={m}
                              now={now}
                              busy={busy !== null}
                              onCancel={() => setEditing(null)}
                              onSave={async (input) => {
                                const ok = await mutate(
                                  m.id,
                                  () => api.edit(m.id, input),
                                  'Matchup updated.',
                                );
                                if (ok) setEditing(null);
                                return ok;
                              }}
                            />
                          ) : (
                            <button
                              className="fz-secondary"
                              onClick={() => setEditing(m.id)}
                            >
                              Edit matchup
                            </button>
                          ))}
                        {m.result && (
                          <p className="fz-earned">
                            Official: {m.result.away} – {m.result.home}
                          </p>
                        )}
                      </div>
                    ))}
                </section>
              </div>
            </>
          )}
        </>
      )}
      <footer className="fz-footer">
        <strong>
          FAN<span>ZONE</span>
        </strong>
        <span>Play for points. No money or wagers.</span>
        <span>Correct outcome +10 · Exact score +5</span>
      </footer>
    </div>
  );
}
