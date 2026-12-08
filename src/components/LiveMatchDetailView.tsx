import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  Clock,
  RefreshCw,
  Shield,
  Target,
  Video,
} from 'lucide-react';
import type { LiveMatchStatus, LiveTimelineEvent } from '../types';
import { useLiveMatchDetail } from '../data/useLiveFootball';
import { ClubCrest } from './EntityMedia';

interface LiveMatchDetailViewProps {
  leagueId: string;
  matchId: string;
  onBack: () => void;
}

export function MatchStatusBadge({ status, clock }: { status: LiveMatchStatus; clock: string }) {
  if (status === 'live') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/45 text-emerald-300 text-xs font-mono-num font-semibold">
        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
        LIVE {clock || ''}
      </span>
    );
  }
  if (status === 'halftime') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-mono-num font-semibold">
        HT
      </span>
    );
  }
  if (status === 'completed') {
    return (
      <span className="px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/10 text-slate-300 text-xs font-mono-num font-medium">
        FT · Final
      </span>
    );
  }
  if (status === 'postponed') {
    return (
      <span className="px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-300 text-xs font-medium">
        Postponed
      </span>
    );
  }
  if (status === 'cancelled') {
    return (
      <span className="px-2.5 py-1 rounded-full bg-rose-500/15 border border-rose-500/35 text-rose-300 text-xs font-medium">
        Cancelled
      </span>
    );
  }
  if (status === 'interrupted') {
    return (
      <span className="px-2.5 py-1 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300 text-xs font-medium">
        Interrupted
      </span>
    );
  }
  return (
    <span className="px-2.5 py-1 rounded-full bg-sky-500/15 border border-sky-500/30 text-sky-300 text-xs font-mono-num">
      Scheduled
    </span>
  );
}

function EventIcon({ kind }: { kind: string }) {
  if (kind === 'goal') {
    return (
      <span className="w-5 h-5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 flex items-center justify-center text-[10px] font-bold">
        G
      </span>
    );
  }
  if (kind === 'yellow_card') {
    return <span className="w-3.5 h-4.5 rounded-[2px] bg-amber-400 inline-block" title="Yellow Card" />;
  }
  if (kind === 'red_card') {
    return <span className="w-3.5 h-4.5 rounded-[2px] bg-rose-500 inline-block" title="Red Card" />;
  }
  if (kind === 'substitution') {
    return <ArrowLeftRight className="w-4 h-4 text-sky-400" />;
  }
  if (kind === 'var') {
    return <Video className="w-4 h-4 text-purple-400" />;
  }
  return <Clock className="w-3.5 h-3.5 text-slate-500" />;
}

export function LiveMatchDetailView({ leagueId, matchId, onBack }: LiveMatchDetailViewProps) {
  const { match, loading, error, stale, lastFetched, refresh } = useLiveMatchDetail(leagueId, matchId);
  const prevScoreRef = useRef<string | null>(null);
  const [scoreFlash, setScoreFlash] = useState(false);

  // Trigger subtle highlight animation ONLY when actual score transitions
  useEffect(() => {
    if (!match) return;
    const key = `${match.home.score}-${match.away.score}`;
    if (prevScoreRef.current !== null && prevScoreRef.current !== key) {
      setScoreFlash(true);
      const t = setTimeout(() => setScoreFlash(false), 3500);
      prevScoreRef.current = key;
      return () => clearTimeout(t);
    }
    prevScoreRef.current = key;
  }, [match?.home.score, match?.away.score]);

  if (loading && !match) {
    return (
      <div className="space-y-4">
        <button onClick={onBack} className="inline-flex items-center gap-2 text-xs text-slate-300 hover:text-white cursor-pointer">
          <ArrowLeft className="w-4 h-4" /> Back to Match Centre
        </button>
        <div className="data-surface rounded-xl p-12 text-center space-y-3">
          <div className="w-8 h-8 rounded-full border-2 border-emerald-500/30 border-t-emerald-400 animate-spin mx-auto" />
          <div className="text-sm text-slate-300">Loading live match telemetry...</div>
        </div>
      </div>
    );
  }

  if (error && !match) {
    return (
      <div className="space-y-4">
        <button onClick={onBack} className="inline-flex items-center gap-2 text-xs text-slate-300 hover:text-white cursor-pointer">
          <ArrowLeft className="w-4 h-4" /> Back to Match Centre
        </button>
        <div className="data-surface rounded-xl p-8 text-center space-y-3">
          <AlertTriangle className="w-7 h-7 text-rose-400 mx-auto" />
          <div className="text-sm text-white font-semibold">Match Details Unavailable</div>
          <p className="text-xs text-slate-400">{error}</p>
          <button
            onClick={refresh}
            className="px-4 py-2 rounded-lg bg-emerald-500 text-[#05120C] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Retry
          </button>
        </div>
      </div>
    );
  }

  if (!match) return null;

  const hStats = match.home.stats;
  const aStats = match.away.stats;
  const statRows =
    hStats && aStats
      ? [
          { label: 'Possession %', h: hStats.possessionPct, a: aStats.possessionPct, suffix: '%' },
          { label: 'Total Shots', h: hStats.totalShots, a: aStats.totalShots },
          { label: 'Shots on Target', h: hStats.shotsOnTarget, a: aStats.shotsOnTarget },
          { label: 'Corners', h: hStats.corners, a: aStats.corners },
          { label: 'Pass Accuracy %', h: hStats.passAccuracyPct, a: aStats.passAccuracyPct, suffix: '%' },
          { label: 'Fouls Committed', h: hStats.fouls, a: aStats.fouls },
          { label: 'Yellow Cards', h: hStats.yellowCards, a: aStats.yellowCards },
          { label: 'Red Cards', h: hStats.redCards, a: aStats.redCards },
          ...(hStats.expectedGoals !== null && aStats.expectedGoals !== null
            ? [{ label: 'Expected Goals (xG)', h: hStats.expectedGoals, a: aStats.expectedGoals }]
            : []),
        ].filter((r) => r.h !== null || r.a !== null)
      : [];

  const goalShots = match.timeline.filter((e): e is LiveTimelineEvent & { shotCoords: NonNullable<LiveTimelineEvent['shotCoords']> } => Boolean(e.shotCoords));

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={onBack}
          className="px-3 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-xs text-slate-200 inline-flex items-center gap-2 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Match Centre
        </button>

        <div className="flex items-center gap-3 text-xs text-slate-400">
          {stale && (
            <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-amber-300">
              Stale Cache (Provider degraded)
            </span>
          )}
          {lastFetched && (
            <span className="font-mono-num">
              Updated {new Date(lastFetched).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </span>
          )}
          <button
            onClick={refresh}
            className="p-1.5 rounded-md bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-slate-300 cursor-pointer"
            title="Refresh match telemetry"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Broadcast Match Header */}
      <div className="glass-panel rounded-xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 border-b border-white/[0.08] pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-emerald-400 font-semibold">{match.leagueName}</span>
            {match.venue && <span>· {match.venue}</span>}
            {match.attendance && <span className="font-mono-num">· {match.attendance.toLocaleString()} att.</span>}
            {match.referee && <span>· Ref: {match.referee}</span>}
          </div>
          <MatchStatusBadge status={match.status} clock={match.clock} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
          {/* Home Team */}
          <div className="flex items-center gap-4">
            <ClubCrest src={match.home.logo} name={match.home.name} size="xl" />
            <div>
              <div className="text-[11px] uppercase tracking-wider text-slate-400">Home</div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white">{match.home.name}</h2>
              {match.home.lineup?.formation && (
                <div className="text-xs font-mono-num text-emerald-400 mt-0.5">
                  Formation: {match.home.lineup.formation}
                </div>
              )}
            </div>
          </div>

          {/* Scoreboard */}
          <div className="text-center space-y-1.5">
            <div
              className={`inline-flex items-center gap-4 px-6 py-3 rounded-xl border transition-colors duration-500 ${
                scoreFlash
                  ? 'bg-emerald-500/20 border-emerald-400'
                  : 'bg-[#090C10]/90 border-white/10'
              }`}
            >
              <span className="font-mono-num text-4xl sm:text-5xl font-bold text-white">
                {match.home.score !== null ? match.home.score : '—'}
              </span>
              <span className="text-slate-500 text-2xl font-mono-num">:</span>
              <span className="font-mono-num text-4xl sm:text-5xl font-bold text-white">
                {match.away.score !== null ? match.away.score : '—'}
              </span>
            </div>
            <div className="text-xs text-slate-400 font-mono-num">
              {match.date ? new Date(match.date).toLocaleString() : match.statusDetail}
            </div>
          </div>

          {/* Away Team */}
          <div className="flex items-center md:justify-end gap-4 md:text-right">
            <div className="order-2 md:order-1">
              <div className="text-[11px] uppercase tracking-wider text-slate-400">Away</div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white">{match.away.name}</h2>
              {match.away.lineup?.formation && (
                <div className="text-xs font-mono-num text-sky-400 mt-0.5">
                  Formation: {match.away.lineup.formation}
                </div>
              )}
            </div>
            <ClubCrest src={match.away.logo} name={match.away.name} size="xl" className="order-1 md:order-2" />
          </div>
        </div>
      </div>

      {/* Main Content Split: Stats + Timeline + Shot Map */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Team Statistics (5 cols) */}
        <div className="xl:col-span-5 space-y-6">
          <div className="data-surface rounded-xl p-5 space-y-4">
            <h3 className="font-display font-semibold text-base text-white border-b border-white/[0.07] pb-3">
              Team Match Statistics
            </h3>
            {statRows.length ? (
              <div className="space-y-3">
                {statRows.map((row) => {
                  const hv = row.h ?? 0;
                  const av = row.a ?? 0;
                  const tot = hv + av;
                  return (
                    <div key={row.label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono-num font-semibold text-white">
                          {row.h ?? '—'}
                          {row.h !== null && row.suffix ? row.suffix : ''}
                        </span>
                        <span className="text-slate-400">{row.label}</span>
                        <span className="font-mono-num font-semibold text-white">
                          {row.a ?? '—'}
                          {row.a !== null && row.suffix ? row.suffix : ''}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/[0.05] overflow-hidden flex">
                        <div
                          className="bg-emerald-500/85 h-full"
                          style={{ width: `${tot > 0 ? (hv / tot) * 100 : 50}%` }}
                        />
                        <div
                          className="bg-sky-400/80 h-full"
                          style={{ width: `${tot > 0 ? (av / tot) * 100 : 50}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-6 text-center text-xs text-slate-400">
                Match team statistics are published once kickoff is underway or boxscore telemetry becomes available.
              </div>
            )}
          </div>

          {/* Recorded Goal Shot Locations (ONLY if provider supplies shotCoords) */}
          {goalShots.length > 0 && (
            <div className="data-surface rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Target className="w-4 h-4 text-emerald-400" />
                  <h3 className="font-display font-semibold text-sm text-white">Recorded Goal Shot Locations</h3>
                </div>
                <span className="text-[11px] font-mono-num text-emerald-400">{goalShots.length} goals</span>
              </div>
              <svg viewBox="50 0 54 70" className="w-full h-auto rounded-lg border border-white/10 bg-[#0B1310]">
                <g transform="translate(2,1)" stroke="rgba(167,243,208,0.22)" strokeWidth="0.35" fill="none">
                  <rect x="50" y="0" width="50" height="68" />
                  <rect x="83.5" y="13.84" width="16.5" height="40.32" />
                  <rect x="94.5" y="24.84" width="5.5" height="18.32" />
                  <path d="M 83.5 26.6 A 9.15 9.15 0 0 0 83.5 41.4" />
                </g>
                <g transform="translate(2,1)">
                  {goalShots.map((g) => {
                    const yScaled = (g.shotCoords.y / 100) * 68;
                    const tyScaled = (g.shotCoords.targetY / 100) * 68;
                    const isHome = g.teamId === match.home.id;
                    return (
                      <g key={g.id}>
                        <line
                          x1={g.shotCoords.x}
                          y1={yScaled}
                          x2={g.shotCoords.targetX}
                          y2={tyScaled}
                          stroke={isHome ? '#34D399' : '#38BDF8'}
                          strokeWidth="0.5"
                          strokeDasharray="1 0.8"
                        />
                        <circle
                          cx={g.shotCoords.x}
                          cy={yScaled}
                          r="1.35"
                          fill={isHome ? '#10B981' : '#38BDF8'}
                          stroke="#FFFFFF"
                          strokeWidth="0.35"
                        >
                          <title>{`${g.clock} ${g.primaryPlayer || ''} (${g.teamName})`}</title>
                        </circle>
                      </g>
                    );
                  })}
                </g>
              </svg>
            </div>
          )}

          {/* Recent 5-Match Form */}
          {(match.home.form.length > 0 || match.away.form.length > 0) && (
            <div className="data-surface rounded-xl p-5 space-y-4">
              <h3 className="font-display font-semibold text-sm text-white">Recent 5-Match Form</h3>
              <div className="space-y-3 text-xs">
                {[
                  { label: match.home.name, items: match.home.form },
                  { label: match.away.name, items: match.away.form },
                ].map((side) => (
                  <div key={side.label} className="space-y-1.5">
                    <div className="text-slate-300 font-medium">{side.label}</div>
                    <div className="flex flex-wrap gap-1.5">
                      {side.items.map((f, i) => (
                        <span
                          key={i}
                          className={`px-2 py-1 rounded font-mono-num text-[11px] border ${
                            f.result === 'W'
                              ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                              : f.result === 'L'
                                ? 'bg-rose-500/15 border-rose-500/35 text-rose-300'
                                : 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                          }`}
                        >
                          {f.result} {f.score} vs {f.opponentAbbr}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Event Timeline (7 cols) */}
        <div className="xl:col-span-7 space-y-6">
          <div className="data-surface rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-white/[0.07] flex items-center justify-between">
              <h3 className="font-display font-semibold text-base text-white">Match Event Timeline</h3>
              <span className="font-mono-num text-xs text-slate-400">{match.timeline.length} events</span>
            </div>
            {match.timeline.length ? (
              <div className="divide-y divide-white/[0.05] max-h-[460px] overflow-y-auto">
                {match.timeline.map((ev) => (
                  <div key={ev.id} className="px-5 py-3 flex items-start gap-3.5 text-xs">
                    <span className="font-mono-num font-semibold text-emerald-400 w-10 shrink-0 pt-0.5">
                      {ev.clock || '—'}
                    </span>
                    <div className="pt-0.5 shrink-0">
                      <EventIcon kind={ev.kind} />
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-white">{ev.typeText}</span>
                        {ev.teamName && <span className="text-slate-400">· {ev.teamName}</span>}
                      </div>
                      <p className="text-slate-300 leading-relaxed">{ev.text}</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-8 text-center text-xs text-slate-400">
                No match events recorded yet. Events stream here as kickoff and play unfold.
              </div>
            )}
          </div>

          {/* Recorded Starting Lineups & Individual Player Stats */}
          <div className="data-surface rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-3">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-emerald-400" />
                <h3 className="font-display font-semibold text-base text-white">
                  Recorded Starting Lineups &amp; Player Stats
                </h3>
              </div>
              <span className="text-[11px] text-slate-400">Official matchday rosters</span>
            </div>

            {match.home.lineup || match.away.lineup ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {[
                  { team: match.home.name, lineup: match.home.lineup, accent: 'text-emerald-400' },
                  { team: match.away.name, lineup: match.away.lineup, accent: 'text-sky-400' },
                ].map((side) => (
                  <div key={side.team} className="space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-white">{side.team}</span>
                      {side.lineup?.formation && (
                        <span className={`font-mono-num font-semibold ${side.accent}`}>
                          {side.lineup.formation}
                        </span>
                      )}
                    </div>
                    {side.lineup?.starters.length ? (
                      <div className="divide-y divide-white/[0.05] text-xs">
                        {side.lineup.starters.map((p) => (
                          <div key={p.id} className="py-1.5 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-mono-num text-slate-500 w-5">{p.jersey || '—'}</span>
                              <span className="px-1 py-0.5 rounded bg-white/[0.05] text-[10px] font-mono-num text-slate-300">
                                {p.position}
                              </span>
                              <span className="text-slate-100 truncate">{p.name}</span>
                              {p.subbedOut && <span className="text-[10px] text-amber-400">↓</span>}
                            </div>
                            <div className="font-mono-num text-[11px] text-slate-400 shrink-0 flex gap-2">
                              {p.stats.goals ? <span className="text-emerald-400">{p.stats.goals}G</span> : null}
                              {p.stats.assists ? <span className="text-sky-400">{p.stats.assists}A</span> : null}
                              {p.stats.shots ? <span>{p.stats.shots}sh</span> : null}
                              {p.stats.yellowCards ? <span className="text-amber-400">YC</span> : null}
                              {p.stats.redCards ? <span className="text-rose-400">RC</span> : null}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-xs text-slate-400 py-3">Lineup not yet announced.</div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-6 text-center text-xs text-slate-400">
                Lineups and formations are typically released 60 minutes prior to kickoff.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
