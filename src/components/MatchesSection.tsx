import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Calendar,
  ChevronRight,
  Info,
  Radio,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trophy,
  WifiOff,
} from 'lucide-react';
import type {
  Club,
  Competition,
  LiveLeague,
  LiveMatchCard,
  LiveMetaState,
  StandingRow,
} from '../types';
import { useLiveLeagueHub } from '../data/useLiveFootball';
import { ClubCrest } from './EntityMedia';
import { LiveMatchDetailView, MatchStatusBadge } from './LiveMatchDetailView';
import { PHOTOS, formatPct } from '../utils/format';

interface MatchesSectionProps {
  competitions: Competition[];
  selectedCompId: string;
  selectedSeasonId: number;
  onSelectComp: (compId: string) => void;
  onSelectSeason: (seasonId: number) => void;
  standings: StandingRow[];
  clubsById: Map<string, Club>;
  onInspectClub: (clubId: string) => void;
  liveLeagues: LiveLeague[];
  liveMatches: LiveMatchCard[];
  liveMeta: LiveMetaState | null;
  sseStatus: 'connecting' | 'connected' | 'offline';
  liveStale: boolean;
  recentlyChangedIds: Set<string>;
  fetchFilteredMatches: (league?: string, status?: string) => Promise<{
    matches: LiveMatchCard[];
    stale: boolean;
    offline: boolean;
    meta: LiveMetaState;
  }>;
  selectedLiveMatch: { leagueId: string; matchId: string } | null;
  onSelectLiveMatch: (sel: { leagueId: string; matchId: string } | null) => void;
}

type MatchTab = 'live_centre' | 'live_league' | 'historical';
type LiveStatusFilter = 'all' | 'live' | 'upcoming' | 'completed' | 'disrupted';
type HistFilter = 'all' | 'top4' | 'positive_gd' | 'high_scoring' | 'tight_defense';

export function MatchesSection({
  competitions,
  selectedCompId,
  selectedSeasonId,
  onSelectComp,
  onSelectSeason,
  standings,
  clubsById,
  onInspectClub,
  liveLeagues,
  liveMatches,
  liveMeta,
  sseStatus,
  liveStale,
  recentlyChangedIds,
  fetchFilteredMatches,
  selectedLiveMatch,
  onSelectLiveMatch,
}: MatchesSectionProps) {
  const [tab, setTab] = useState<MatchTab>('live_centre');
  const [liveLeagueFilter, setLiveLeagueFilter] = useState<string>('all');
  const [liveStatusFilter, setLiveStatusFilter] = useState<LiveStatusFilter>('all');
  const [customMatches, setCustomMatches] = useState<LiveMatchCard[] | null>(null);
  const [loadingFilter, setLoadingFilter] = useState(false);
  const [filterError, setFilterError] = useState<string | null>(null);

  // Live League Hub state
  const [hubLeagueId, setHubLeagueId] = useState<string>('eng.1');
  const [hubSeason, setHubSeason] = useState<string | null>(null);
  const leagueHub = useLiveLeagueHub(hubLeagueId, hubSeason);

  // Historical ledger state
  const [query, setQuery] = useState('');
  const [histFilter, setHistFilter] = useState<HistFilter>('all');

  useEffect(() => {
    if (liveLeagueFilter === 'all' && liveStatusFilter === 'all') {
      setCustomMatches(null);
      setFilterError(null);
      return;
    }
    let cancelled = false;
    setLoadingFilter(true);
    setFilterError(null);
    fetchFilteredMatches(liveLeagueFilter, liveStatusFilter)
      .then((res) => {
        if (!cancelled) setCustomMatches(res.matches);
      })
      .catch((err) => {
        if (!cancelled) setFilterError(err instanceof Error ? err.message : 'Unable to fetch fixtures');
      })
      .finally(() => {
        if (!cancelled) setLoadingFilter(false);
      });
    return () => {
      cancelled = true;
    };
  }, [liveLeagueFilter, liveStatusFilter, fetchFilteredMatches]);

  const displayedMatches = customMatches ?? liveMatches;
  const liveCount = liveMatches.filter((m) => m.status === 'live' || m.status === 'halftime').length;

  const activeComp = useMemo(
    () => competitions.find((c) => c.id === selectedCompId) || competitions[0],
    [competitions, selectedCompId]
  );
  const seasonRows = useMemo(
    () =>
      standings
        .filter((r) => r.compId === selectedCompId && r.seasonId === selectedSeasonId)
        .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999)),
    [standings, selectedCompId, selectedSeasonId]
  );
  const filteredHistRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return seasonRows.filter((r) => {
      const clubName = (clubsById.get(r.clubId)?.cleanName || r.clubName).toLowerCase();
      const mgr = (r.manager || '').toLowerCase();
      if (q && !clubName.includes(q) && !mgr.includes(q)) return false;
      if (histFilter === 'top4') return r.rank !== null && r.rank <= 4;
      if (histFilter === 'positive_gd') return r.gd > 0;
      if (histFilter === 'high_scoring') return r.matches > 0 && r.gf / r.matches >= 1.75;
      if (histFilter === 'tight_defense') return r.matches > 0 && r.ga / r.matches <= 1.1;
      return true;
    });
  }, [seasonRows, query, histFilter, clubsById]);

  // If a dedicated match detail page is open, render LiveMatchDetailView
  if (selectedLiveMatch) {
    return (
      <LiveMatchDetailView
        leagueId={selectedLiveMatch.leagueId}
        matchId={selectedLiveMatch.matchId}
        onBack={() => onSelectLiveMatch(null)}
      />
    );
  }

  return (
    <div className="space-y-8">
      {/* Real-Time Editorial Banner + Status Telemetry */}
      <div className="relative rounded-xl overflow-hidden border border-white/[0.08]">
        <img
          src={PHOTOS.madridPitch}
          alt="Stadium pitch under matchday lighting"
          className="w-full h-48 sm:h-52 object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#080A0D] via-[#080A0D]/88 to-[#080A0D]/60" />
        <div className="absolute inset-0 p-5 sm:p-8 flex flex-col justify-between gap-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2.5 text-[11px] uppercase tracking-wider font-semibold">
                <span className="text-emerald-400">Real-Time Football Experience</span>
                <span className="text-slate-600">·</span>
                {sseStatus === 'connected' ? (
                  <span className="inline-flex items-center gap-1.5 text-emerald-300">
                    <Radio className="w-3.5 h-3.5 text-emerald-400" />
                    SSE Connected
                  </span>
                ) : sseStatus === 'connecting' ? (
                  <span className="text-amber-300">Connecting Stream...</span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-rose-300">
                    <WifiOff className="w-3.5 h-3.5" />
                    Offline / Disconnected
                  </span>
                )}
                {liveStale && (
                  <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300">
                    Stale Cache
                  </span>
                )}
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight mt-1">
                Live Match Centre &amp; League Hub
              </h2>
            </div>

            {/* Sub-tab Switcher */}
            <div className="flex flex-wrap items-center gap-1 bg-[#090C10]/90 border border-white/10 rounded-lg p-1 text-xs self-start">
              {(
                [
                  ['live_centre', `Match Centre (${liveCount} Live)`],
                  ['live_league', 'Live Standings & Leaders'],
                  ['historical', 'Historical Ledger (2015–26)'],
                ] as [MatchTab, string][]
              ).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setTab(id)}
                  className={`px-3 py-1.5 rounded-md font-medium cursor-pointer transition-colors ${
                    tab === id ? 'bg-emerald-500/20 text-emerald-300' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
            <div className="glass-panel rounded-lg px-3 py-1.5 inline-flex items-center gap-2">
              <Info className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>
                Provider: <strong className="text-white">{liveMeta?.provider || 'espn-public-soccer'}</strong> · Poll interval:{' '}
                <span className="font-mono-num">{liveMeta?.pollingIntervalSec ?? 90}s</span>
                {liveMeta?.lastSuccessfulUpdate && (
                  <>
                    {' '}
                    · Last sync:{' '}
                    <span className="font-mono-num text-emerald-300">
                      {new Date(liveMeta.lastSuccessfulUpdate).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </span>
                  </>
                )}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* TAB 1: LIVE MATCH CENTRE */}
      {tab === 'live_centre' && (
        <div className="space-y-6">
          {/* Filters */}
          <div className="data-surface-elevated rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['all', 'All Matches'],
                  ['live', `Live Now (${liveCount})`],
                  ['upcoming', 'Upcoming'],
                  ['completed', 'Completed'],
                  ['disrupted', 'Postponed / Disrupted'],
                ] as [LiveStatusFilter, string][]
              ).map(([st, lbl]) => (
                <button
                  key={st}
                  onClick={() => setLiveStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer border transition-colors ${
                    liveStatusFilter === st
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : 'bg-[#090C10] border-white/[0.07] text-slate-400 hover:text-white'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <select
              value={liveLeagueFilter}
              onChange={(e) => setLiveLeagueFilter(e.target.value)}
              className="bg-[#090C10] border border-white/15 rounded-lg px-3 py-2 text-xs text-white"
            >
              <option value="all">All Flagship Competitions</option>
              {liveLeagues.map((lg) => (
                <option key={lg.id} value={lg.id}>
                  {lg.name} ({lg.country})
                </option>
              ))}
            </select>
          </div>

          {/* Honest Fallback Banner when 0 matches are currently live */}
          {liveCount === 0 && liveStatusFilter === 'all' && !loadingFilter && (
            <div className="data-surface rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs text-slate-300">
              <Calendar className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>
                <strong>No matches currently in play across monitored leagues.</strong> Showing real upcoming fixtures and recently completed matches—click any fixture to inspect lineups, stats, and timelines.
              </span>
            </div>
          )}

          {filterError && (
            <div className="data-surface rounded-xl p-6 text-center space-y-2">
              <AlertTriangle className="w-6 h-6 text-amber-400 mx-auto" />
              <div className="text-sm text-white font-medium">External Football Provider Unavailable</div>
              <p className="text-xs text-slate-400">{filterError}</p>
            </div>
          )}

          {loadingFilter ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="data-surface rounded-xl p-5 h-44 animate-pulse bg-white/[0.02]" />
              ))}
            </div>
          ) : displayedMatches.length ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {displayedMatches.map((m) => {
                const flashed = recentlyChangedIds.has(m.id);
                return (
                  <button
                    key={m.id}
                    onClick={() => onSelectLiveMatch({ leagueId: m.leagueId, matchId: m.id })}
                    className={`data-surface rounded-xl p-5 text-left hover:border-emerald-500/45 transition-all cursor-pointer group flex flex-col justify-between gap-4 ${
                      flashed ? 'border-emerald-400 bg-emerald-500/10' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-400 font-medium truncate">{m.leagueName}</span>
                      <MatchStatusBadge status={m.status} clock={m.clock} />
                    </div>

                    <div className="space-y-2.5">
                      {[m.home, m.away].map((team) => (
                        <div key={team.id || team.name} className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <ClubCrest src={team.logo} name={team.name} size="sm" />
                            <div className="min-w-0">
                              <div className="font-display font-semibold text-sm text-white group-hover:text-emerald-300 transition-colors truncate">
                                {team.name}
                              </div>
                              {team.form && (
                                <div className="text-[10px] font-mono-num text-slate-500">{team.form}</div>
                              )}
                            </div>
                          </div>
                          <span className="font-mono-num text-xl font-bold text-white shrink-0">
                            {team.score !== null ? team.score : '—'}
                          </span>
                        </div>
                      ))}
                    </div>

                    {m.keyMoments.length > 0 && (
                      <div className="text-[11px] text-slate-400 border-t border-white/[0.06] pt-2.5 space-y-1">
                        {m.keyMoments.slice(0, 2).map((km) => (
                          <div key={km.id} className="flex items-center justify-between gap-2 truncate">
                            <span className="truncate">
                              <span className="font-mono-num text-emerald-400 mr-1.5">{km.clock}</span>
                              {km.kind === 'goal' ? '⚽' : km.kind === 'red_card' ? '🟥' : '🟨'}{' '}
                              {km.player || km.text}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-between text-[11px] text-slate-500 border-t border-white/[0.06] pt-2.5">
                      <span className="truncate">
                        {m.status === 'scheduled'
                          ? new Date(m.date).toLocaleString([], {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : m.venue || m.statusDetail}
                      </span>
                      <span className="inline-flex items-center gap-1 text-emerald-400 font-medium shrink-0">
                        Match Intel <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="data-surface rounded-xl p-10 text-center space-y-2 text-sm text-slate-400">
              <div>No matches matched the selected status or league filter.</div>
              <button
                onClick={() => {
                  setLiveLeagueFilter('all');
                  setLiveStatusFilter('all');
                }}
                className="text-xs text-emerald-400 hover:underline cursor-pointer"
              >
                Reset match filters
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: LIVE LEAGUE STANDINGS, TOP SCORERS & ASSIST LEADERS */}
      {tab === 'live_league' && (
        <div className="space-y-6">
          <div className="data-surface-elevated rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-lg font-bold text-white">
                {leagueHub.data?.league.name || 'Live League Hub'}
              </h3>
              <p className="text-xs text-slate-400">
                {leagueHub.data?.seasonName || 'Current Season'} · Live standings, top scorers, assist leaders &amp; schedule
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={hubLeagueId}
                onChange={(e) => {
                  setHubLeagueId(e.target.value);
                  setHubSeason(null);
                }}
                className="bg-[#090C10] border border-white/15 rounded-lg px-3 py-2 text-xs text-white"
              >
                {liveLeagues.map((lg) => (
                  <option key={lg.id} value={lg.id}>
                    {lg.name}
                  </option>
                ))}
              </select>

              {leagueHub.data?.availableSeasons && leagueHub.data.availableSeasons.length > 0 && (
                <select
                  value={hubSeason || String(leagueHub.data.availableSeasons[0]?.year || '')}
                  onChange={(e) => setHubSeason(e.target.value)}
                  className="bg-[#090C10] border border-white/15 rounded-lg px-3 py-2 text-xs font-mono-num text-white"
                >
                  {leagueHub.data.availableSeasons.map((s) => (
                    <option key={s.year} value={String(s.year)}>
                      {s.displayName}
                    </option>
                  ))}
                </select>
              )}

              <button
                onClick={leagueHub.refresh}
                className="p-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-slate-300 cursor-pointer"
                title="Refresh league standings"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {leagueHub.loading ? (
            <div className="data-surface rounded-xl p-10 text-center text-sm text-slate-400">
              Loading live league standings and statistical leaders...
            </div>
          ) : leagueHub.error ? (
            <div className="data-surface rounded-xl p-8 text-center text-sm text-rose-300">
              {leagueHub.error}
            </div>
          ) : (
            leagueHub.data && (
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                {/* Live Standings (7 cols) */}
                <div className="xl:col-span-7 data-surface rounded-xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-white/[0.07] flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Trophy className="w-4 h-4 text-emerald-400" />
                      <h4 className="font-display font-semibold text-base text-white">Live Standings</h4>
                    </div>
                    {leagueHub.data.stale && (
                      <span className="text-[11px] text-amber-300">Cached (Stale)</span>
                    )}
                  </div>
                  {leagueHub.data.standings.length ? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-white/[0.07] text-[10px] uppercase tracking-wider text-slate-400 bg-white/[0.02]">
                            <th className="py-2.5 pl-4 pr-2">#</th>
                            <th className="py-2.5 px-2">Club</th>
                            <th className="py-2.5 px-2 text-right font-mono-num">MP</th>
                            <th className="py-2.5 px-2 text-right font-mono-num">W</th>
                            <th className="py-2.5 px-2 text-right font-mono-num">D</th>
                            <th className="py-2.5 px-2 text-right font-mono-num">L</th>
                            <th className="py-2.5 px-2 text-right font-mono-num hidden sm:table-cell">GF:GA</th>
                            <th className="py-2.5 px-2 text-right font-mono-num">GD</th>
                            <th className="py-2.5 pl-2 pr-4 text-right font-mono-num text-emerald-400">Pts</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05]">
                          {leagueHub.data.standings.map((row) => (
                            <tr key={row.teamId} className="hover:bg-white/[0.03]">
                              <td className="py-2.5 pl-4 pr-2 font-mono-num text-slate-300">{row.rank}</td>
                              <td className="py-2.5 px-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <ClubCrest src={row.logo} name={row.teamName} size="xs" />
                                  <span className="font-medium text-white truncate">{row.teamName}</span>
                                </div>
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono-num text-slate-300">{row.matches}</td>
                              <td className="py-2.5 px-2 text-right font-mono-num text-slate-300">{row.wins}</td>
                              <td className="py-2.5 px-2 text-right font-mono-num text-slate-400">{row.draws}</td>
                              <td className="py-2.5 px-2 text-right font-mono-num text-slate-400">{row.losses}</td>
                              <td className="py-2.5 px-2 text-right font-mono-num text-slate-400 hidden sm:table-cell">
                                {row.gf}:{row.ga}
                              </td>
                              <td
                                className={`py-2.5 px-2 text-right font-mono-num ${
                                  row.gd > 0 ? 'text-emerald-400' : row.gd < 0 ? 'text-rose-400' : 'text-slate-400'
                                }`}
                              >
                                {row.gd > 0 ? `+${row.gd}` : row.gd}
                              </td>
                              <td className="py-2.5 pl-2 pr-4 text-right font-mono-num font-bold text-white">
                                {row.pts}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="p-8 text-center text-xs text-slate-400">
                      Standings unavailable for this season/format.
                    </div>
                  )}
                </div>

                {/* Top Scorers, Assist Leaders & League Fixtures (5 cols) */}
                <div className="xl:col-span-5 space-y-6">
                  {/* Top Scorers */}
                  <div className="data-surface rounded-xl overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-white/[0.07] flex items-center gap-2">
                      <Award className="w-4 h-4 text-emerald-400" />
                      <h4 className="font-display font-semibold text-sm text-white">Top Scorers</h4>
                    </div>
                    {leagueHub.data.topScorers.length ? (
                      <div className="divide-y divide-white/[0.05]">
                        {leagueHub.data.topScorers.slice(0, 8).map((sc) => (
                          <div key={sc.playerId || sc.rank} className="px-5 py-2.5 flex items-center justify-between text-xs">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="font-mono-num text-slate-500 w-4">{sc.rank}</span>
                              <ClubCrest src={sc.teamLogo} name={sc.teamName} size="xs" />
                              <div className="min-w-0">
                                <div className="font-medium text-white truncate">{sc.name}</div>
                                <div className="text-[11px] text-slate-400 truncate">
                                  {sc.teamName} · {sc.appearances} apps
                                </div>
                              </div>
                            </div>
                            <span className="font-mono-num text-sm font-bold text-emerald-400 shrink-0">
                              {sc.goals} G
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="p-6 text-center text-xs text-slate-400">
                        Top scorer leaderboard unavailable for this competition.
                      </div>
                    )}
                  </div>

                  {/* Assist Leaders */}
                  <div className="data-surface rounded-xl overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-white/[0.07] flex items-center gap-2">
                      <Award className="w-4 h-4 text-sky-400" />
                      <h4 className="font-display font-semibold text-sm text-white">Assist Leaders</h4>
                    </div>
                    {leagueHub.data.assistLeaders.length ? (
                      <div className="divide-y divide-white/[0.05]">
                        {leagueHub.data.assistLeaders.slice(0, 8).map((as) => (
                          <div key={as.playerId || as.rank} className="px-5 py-2.5 flex items-center justify-between text-xs">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="font-mono-num text-slate-500 w-4">{as.rank}</span>
                              <ClubCrest src={as.teamLogo} name={as.teamName} size="xs" />
                              <div className="min-w-0">
                                <div className="font-medium text-white truncate">{as.name}</div>
                                <div className="text-[11px] text-slate-400 truncate">
                                  {as.teamName} · {as.appearances} apps
                                </div>
                              </div>
                            </div>
                            <span className="font-mono-num text-sm font-bold text-sky-400 shrink-0">
                              {as.assists} A
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="p-6 text-center text-xs text-slate-400">
                        Assist leaderboard unavailable for this competition.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )
          )}
        </div>
      )}

      {/* TAB 3: HISTORICAL REFERENCE LEDGER */}
      {tab === 'historical' && (
        <div className="space-y-6">
          <div className="data-surface-elevated rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display font-semibold text-base text-white">
                {activeComp?.name} Historical Season Match Ledger
              </h3>
              <p className="text-xs text-slate-400">
                Transfermarkt reference archive (2015/16–2025/26 verified club season aggregates)
              </p>
            </div>
            <div className="flex gap-2">
              <select
                value={selectedCompId}
                onChange={(e) => onSelectComp(e.target.value)}
                className="bg-[#090C10] border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white"
              >
                {competitions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={selectedSeasonId}
                onChange={(e) => onSelectSeason(Number(e.target.value))}
                className="bg-[#090C10] border border-white/10 rounded-lg px-3 py-1.5 text-xs font-mono-num text-white"
              >
                {activeComp?.seasons.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter clubs or managers..."
                className="w-full bg-[#0E1217] border border-white/10 rounded-lg pl-9 pr-3 py-2 text-sm text-white"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400 mr-1" />
              {(
                [
                  ['all', 'All Clubs'],
                  ['top4', 'Top 4'],
                  ['positive_gd', 'Positive GD'],
                  ['high_scoring', '≥1.75 GF/G'],
                  ['tight_defense', '≤1.10 GA/G'],
                ] as [HistFilter, string][]
              ).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setHistFilter(id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer border ${
                    histFilter === id
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                      : 'bg-[#0E1217] text-slate-400 border-white/[0.07]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredHistRows.map((r) => {
              const club = clubsById.get(r.clubId);
              const wPct = r.matches ? (r.wins / r.matches) * 100 : 0;
              const dPct = r.matches ? (r.draws / r.matches) * 100 : 0;
              const lPct = r.matches ? (r.losses / r.matches) * 100 : 0;
              return (
                <div
                  key={r.clubId}
                  onClick={() => onInspectClub(r.clubId)}
                  className="data-surface rounded-xl p-5 hover:border-emerald-500/35 cursor-pointer group space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <ClubCrest src={club?.logo} name={r.clubName} size="md" />
                      <div className="min-w-0">
                        <div className="font-display font-semibold text-white group-hover:text-emerald-300 truncate">
                          {club?.cleanName || r.clubName}
                        </div>
                        <div className="text-xs text-slate-400 truncate">
                          {r.manager || 'Manager unlisted'} · Rank #{r.rank ?? '—'}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono-num text-sm font-bold text-white">{r.pts} pts</span>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-mono-num">
                      <span className="text-emerald-400">{r.wins}W ({formatPct(r.wins, r.matches, 0)})</span>
                      <span className="text-amber-300">{r.draws}D</span>
                      <span className="text-rose-400">{r.losses}L</span>
                    </div>
                    <div className="h-1.5 rounded-full overflow-hidden bg-white/[0.05] flex">
                      <div className="bg-emerald-500" style={{ width: `${wPct}%` }} />
                      <div className="bg-amber-400/75" style={{ width: `${dPct}%` }} />
                      <div className="bg-rose-500/80" style={{ width: `${lPct}%` }} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
