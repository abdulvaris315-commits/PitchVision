import { useMemo, useState } from 'react';
import { ArrowUpDown, ChevronRight, ShieldCheck, Flame, Trophy, TrendingUp, Radio } from 'lucide-react';
import type { Club, Competition, LiveMatchCard, PlayerSummary, StandingRow } from '../types';
import { ClubCrest, PlayerPortrait } from './EntityMedia';
import { AttackDefenseScatter } from './Charts';
import { MatchStatusBadge } from './LiveMatchDetailView';
import { formatCurrencyEUR, formatNumber, shortPositionLabel } from '../utils/format';

interface OverviewSectionProps {
  competitions: Competition[];
  selectedCompId: string;
  selectedSeasonId: number;
  onSelectComp: (compId: string) => void;
  onSelectSeason: (seasonId: number) => void;
  standings: StandingRow[];
  clubsById: Map<string, Club>;
  players: PlayerSummary[];
  onInspectClub: (clubId: string) => void;
  onInspectPlayer: (playerId: string) => void;
  liveMatches: LiveMatchCard[];
  onOpenLiveMatch: (leagueId: string, matchId: string) => void;
  onOpenMatchCentre: () => void;
}

type SortKey = 'rank' | 'pts' | 'gf' | 'ga' | 'gd' | 'wins' | 'ppg';

export function OverviewSection({
  competitions,
  selectedCompId,
  selectedSeasonId,
  onSelectComp,
  onSelectSeason,
  standings,
  clubsById,
  players,
  onInspectClub,
  onInspectPlayer,
  liveMatches,
  onOpenLiveMatch,
  onOpenMatchCentre,
}: OverviewSectionProps) {
  const [sortKey, setSortKey] = useState<SortKey>('rank');
  const [sortAsc, setSortAsc] = useState(true);

  const activeComp = useMemo(
    () => competitions.find((c) => c.id === selectedCompId) || competitions[0],
    [competitions, selectedCompId]
  );

  const seasonRows = useMemo(
    () => standings.filter((r) => r.compId === selectedCompId && r.seasonId === selectedSeasonId),
    [standings, selectedCompId, selectedSeasonId]
  );

  const sortedRows = useMemo(() => {
    const arr = [...seasonRows];
    arr.sort((a, b) => {
      const valA =
        sortKey === 'rank'
          ? a.rank ?? 999
          : sortKey === 'ppg'
            ? a.matches
              ? a.pts / a.matches
              : 0
            : a[sortKey];
      const valB =
        sortKey === 'rank'
          ? b.rank ?? 999
          : sortKey === 'ppg'
            ? b.matches
              ? b.pts / b.matches
              : 0
            : b[sortKey];
      return sortAsc ? valA - valB : valB - valA;
    });
    return arr;
  }, [seasonRows, sortKey, sortAsc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((v) => !v);
    } else {
      setSortKey(key);
      setSortAsc(key === 'rank' || key === 'ga');
    }
  };

  const summary = useMemo(() => {
    if (!seasonRows.length) return null;
    const byRank = [...seasonRows].sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));
    const leader = byRank[0];
    const bestAttack = [...seasonRows].sort((a, b) => b.gf - a.gf || b.gd - a.gd)[0];
    const validDefense = seasonRows.filter((r) => r.matches > 0);
    const bestDefense = [...validDefense].sort((a, b) => a.ga / a.matches - b.ga / b.matches)[0];
    const totalGoals = seasonRows.reduce((s, r) => s + r.gf, 0);
    const totalTeamMatches = seasonRows.reduce((s, r) => s + r.matches, 0);
    // Each match involves 2 teams, so total fixtures ≈ totalTeamMatches / 2
    const goalsPerFixture = totalTeamMatches > 0 ? ((totalGoals * 2) / totalTeamMatches).toFixed(2) : '—';
    const leagueClubValue = seasonRows.reduce(
      (s, r) => s + (clubsById.get(r.clubId)?.totalMarketValue || 0),
      0
    );
    return { leader, bestAttack, bestDefense, totalGoals, goalsPerFixture, leagueClubValue };
  }, [seasonRows, clubsById]);

  const topPlayersInComp = useMemo(
    () => players.filter((p) => p.compId === selectedCompId).slice(0, 6),
    [players, selectedCompId]
  );

  return (
    <div className="space-y-8">
      {/* Live & Matchday Pulse Strip */}
      {liveMatches.length > 0 && (
        <div className="data-surface rounded-xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
              <Radio className="w-3.5 h-3.5" />
              <span>Real-Time Matchday Pulse</span>
            </div>
            <button
              onClick={onOpenMatchCentre}
              className="text-xs text-slate-300 hover:text-emerald-300 inline-flex items-center gap-1 cursor-pointer"
            >
              Open Live Match Centre <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {liveMatches.slice(0, 4).map((m) => (
              <button
                key={m.id}
                onClick={() => onOpenLiveMatch(m.leagueId, m.id)}
                className="bg-[#090C10] hover:border-emerald-500/40 border border-white/[0.07] rounded-lg p-3 text-left transition-colors cursor-pointer space-y-2"
              >
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="text-slate-400 truncate">{m.leagueName}</span>
                  <MatchStatusBadge status={m.status} clock={m.clock} />
                </div>
                <div className="space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-white font-medium truncate">{m.home.name}</span>
                    <span className="font-mono-num font-bold text-white">{m.home.score ?? '—'}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-white font-medium truncate">{m.away.name}</span>
                    <span className="font-mono-num font-bold text-white">{m.away.score ?? '—'}</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Competition & Season Command Bar */}
      <div className="data-surface-elevated rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="text-[11px] uppercase tracking-wider text-emerald-400 font-semibold">
            Competition Overview
          </div>
          <h2 className="font-display text-2xl font-bold text-white tracking-tight mt-0.5">
            {activeComp?.name}{' '}
            <span className="text-slate-400 font-normal text-lg">· {activeComp?.country}</span>
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-slate-400">
            Competition
            <select
              value={selectedCompId}
              onChange={(e) => onSelectComp(e.target.value)}
              className="bg-[#090C10] border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500/60"
            >
              {competitions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.country})
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-slate-400">
            Season
            <select
              value={selectedSeasonId}
              onChange={(e) => onSelectSeason(Number(e.target.value))}
              className="bg-[#090C10] border border-white/10 rounded-lg px-3 py-2 text-sm text-white font-mono-num focus:outline-none focus:border-emerald-500/60"
            >
              {activeComp?.seasons.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label} ({s.maxMatches} MP)
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Key KPI Cards */}
      {summary ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <button
            onClick={() => onInspectClub(summary.leader.clubId)}
            className="data-surface rounded-xl p-5 text-left hover:border-emerald-500/35 transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="uppercase tracking-wider font-medium">Table Leader</span>
              <Trophy className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="flex items-center gap-3 mt-3">
              <ClubCrest
                src={clubsById.get(summary.leader.clubId)?.logo}
                name={summary.leader.clubName}
                size="md"
              />
              <div className="min-w-0">
                <div className="font-display font-semibold text-white truncate group-hover:text-emerald-300 transition-colors">
                  {clubsById.get(summary.leader.clubId)?.cleanName || summary.leader.clubName}
                </div>
                <div className="text-xs text-slate-400 truncate">
                  {summary.leader.manager ? `Mgr: ${summary.leader.manager}` : 'Active Season'}
                </div>
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-white/[0.06] flex items-baseline justify-between">
              <span className="font-mono-num text-2xl font-bold text-white">{summary.leader.pts} pts</span>
              <span className="font-mono-num text-xs text-emerald-400">
                {summary.leader.wins}W · {summary.leader.draws}D · {summary.leader.losses}L
              </span>
            </div>
          </button>

          <button
            onClick={() => onInspectClub(summary.bestAttack.clubId)}
            className="data-surface rounded-xl p-5 text-left hover:border-emerald-500/35 transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="uppercase tracking-wider font-medium">Leading Attack</span>
              <Flame className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="flex items-center gap-3 mt-3">
              <ClubCrest
                src={clubsById.get(summary.bestAttack.clubId)?.logo}
                name={summary.bestAttack.clubName}
                size="md"
              />
              <div className="min-w-0">
                <div className="font-display font-semibold text-white truncate group-hover:text-emerald-300 transition-colors">
                  {clubsById.get(summary.bestAttack.clubId)?.cleanName || summary.bestAttack.clubName}
                </div>
                <div className="text-xs text-slate-400">
                  GD: {summary.bestAttack.gd >= 0 ? `+${summary.bestAttack.gd}` : summary.bestAttack.gd}
                </div>
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-white/[0.06] flex items-baseline justify-between">
              <span className="font-mono-num text-2xl font-bold text-emerald-400">
                {summary.bestAttack.gf} goals
              </span>
              <span className="font-mono-num text-xs text-slate-300">
                {summary.bestAttack.matches
                  ? (summary.bestAttack.gf / summary.bestAttack.matches).toFixed(2)
                  : '0.00'}{' '}
                / match
              </span>
            </div>
          </button>

          {summary.bestDefense && (
            <button
              onClick={() => onInspectClub(summary.bestDefense.clubId)}
              className="data-surface rounded-xl p-5 text-left hover:border-emerald-500/35 transition-colors cursor-pointer group"
            >
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="uppercase tracking-wider font-medium">Tightest Defense</span>
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="flex items-center gap-3 mt-3">
                <ClubCrest
                  src={clubsById.get(summary.bestDefense.clubId)?.logo}
                  name={summary.bestDefense.clubName}
                  size="md"
                />
                <div className="min-w-0">
                  <div className="font-display font-semibold text-white truncate group-hover:text-emerald-300 transition-colors">
                    {clubsById.get(summary.bestDefense.clubId)?.cleanName || summary.bestDefense.clubName}
                  </div>
                  <div className="text-xs text-slate-400">Rank #{summary.bestDefense.rank ?? '—'}</div>
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-white/[0.06] flex items-baseline justify-between">
                <span className="font-mono-num text-2xl font-bold text-white">
                  {summary.bestDefense.ga} conceded
                </span>
                <span className="font-mono-num text-xs text-emerald-400">
                  {(summary.bestDefense.ga / summary.bestDefense.matches).toFixed(2)} / match
                </span>
              </div>
            </button>
          )}

          <div className="data-surface rounded-xl p-5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="uppercase tracking-wider font-medium">League Output</span>
              <TrendingUp className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="mt-3">
              <div className="font-mono-num text-2xl font-bold text-white">
                {formatNumber(summary.totalGoals)} Goals
              </div>
              <div className="text-xs text-slate-400 mt-1">
                {summary.goalsPerFixture} goals per match across {seasonRows.length} clubs
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-white/[0.06] flex items-baseline justify-between">
              <span className="text-xs text-slate-400">Active Squad Value</span>
              <span className="font-mono-num text-sm font-semibold text-emerald-400">
                {formatCurrencyEUR(summary.leagueClubValue)}
              </span>
            </div>
          </div>
        </div>
      ) : (
        <div className="data-surface rounded-xl p-10 text-center text-slate-400">
          No standings data available for this competition and season combination.
        </div>
      )}

      {/* Main Split: Standings Table + Attack/Defense Scatter + Top Valued Stars */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Standings Table (7 cols) */}
        <div className="xl:col-span-7 data-surface rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.07] flex items-center justify-between">
            <div>
              <h3 className="font-display font-semibold text-base text-white">League Standings</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Click any club to inspect squad, multi-season trend, and tactical profile
              </p>
            </div>
            <span className="text-xs font-mono-num text-slate-400">{sortedRows.length} clubs</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-white/[0.07] text-[11px] uppercase tracking-wider text-slate-400 bg-white/[0.02]">
                  <th className="py-3 pl-4 pr-2 w-10">
                    <button onClick={() => toggleSort('rank')} className="inline-flex items-center gap-1 hover:text-white cursor-pointer">
                      # <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-2">Club</th>
                  <th className="py-3 px-2 text-right font-mono-num">MP</th>
                  <th className="py-3 px-2 text-right font-mono-num">
                    <button onClick={() => toggleSort('wins')} className="inline-flex items-center gap-1 hover:text-white cursor-pointer">
                      W
                    </button>
                  </th>
                  <th className="py-3 px-2 text-right font-mono-num">D</th>
                  <th className="py-3 px-2 text-right font-mono-num">L</th>
                  <th className="py-3 px-2 text-right font-mono-num hidden sm:table-cell">
                    <button onClick={() => toggleSort('gf')} className="hover:text-white cursor-pointer">
                      GF
                    </button>
                  </th>
                  <th className="py-3 px-2 text-right font-mono-num hidden sm:table-cell">
                    <button onClick={() => toggleSort('ga')} className="hover:text-white cursor-pointer">
                      GA
                    </button>
                  </th>
                  <th className="py-3 px-2 text-right font-mono-num">
                    <button onClick={() => toggleSort('gd')} className="hover:text-white cursor-pointer">
                      GD
                    </button>
                  </th>
                  <th className="py-3 px-2 text-right font-mono-num hidden md:table-cell">
                    <button onClick={() => toggleSort('ppg')} className="hover:text-white cursor-pointer">
                      PPG
                    </button>
                  </th>
                  <th className="py-3 pl-2 pr-4 text-right font-mono-num">
                    <button onClick={() => toggleSort('pts')} className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 cursor-pointer">
                      Pts
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {sortedRows.map((r) => {
                  const club = clubsById.get(r.clubId);
                  const ppg = r.matches ? (r.pts / r.matches).toFixed(2) : '0.00';
                  const isTop4 = r.rank !== null && r.rank <= 4;
                  return (
                    <tr
                      key={r.clubId}
                      onClick={() => onInspectClub(r.clubId)}
                      className="hover:bg-white/[0.04] transition-colors cursor-pointer group"
                    >
                      <td className="py-2.5 pl-4 pr-2 font-mono-num text-xs">
                        <span
                          className={`inline-flex items-center justify-center w-6 h-6 rounded ${
                            isTop4 ? 'bg-emerald-500/15 text-emerald-300 font-semibold' : 'text-slate-400'
                          }`}
                        >
                          {r.rank ?? '—'}
                        </span>
                      </td>
                      <td className="py-2.5 px-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ClubCrest src={club?.logo} name={r.clubName} size="xs" />
                          <div className="min-w-0">
                            <div className="font-medium text-slate-100 group-hover:text-emerald-300 transition-colors truncate">
                              {club?.cleanName || r.clubName}
                            </div>
                            {r.manager && (
                              <div className="text-[11px] text-slate-500 truncate hidden sm:block">
                                {r.manager}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num text-slate-300">{r.matches}</td>
                      <td className="py-2.5 px-2 text-right font-mono-num text-slate-300">{r.wins}</td>
                      <td className="py-2.5 px-2 text-right font-mono-num text-slate-400">{r.draws}</td>
                      <td className="py-2.5 px-2 text-right font-mono-num text-slate-400">{r.losses}</td>
                      <td className="py-2.5 px-2 text-right font-mono-num text-slate-300 hidden sm:table-cell">
                        {r.gf}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num text-slate-400 hidden sm:table-cell">
                        {r.ga}
                      </td>
                      <td
                        className={`py-2.5 px-2 text-right font-mono-num ${
                          r.gd > 0 ? 'text-emerald-400' : r.gd < 0 ? 'text-rose-400' : 'text-slate-400'
                        }`}
                      >
                        {r.gd > 0 ? `+${r.gd}` : r.gd}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num text-xs text-slate-400 hidden md:table-cell">
                        {ppg}
                      </td>
                      <td className="py-2.5 pl-2 pr-4 text-right font-mono-num font-bold text-white">
                        {r.pts}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Column: Attack vs Defense Scatter + Top Market Value Stars (5 cols) */}
        <div className="xl:col-span-5 space-y-6">
          <div className="data-surface rounded-xl p-5">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="font-display font-semibold text-base text-white">
                  Attack vs. Defense Profile
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Goals scored vs. goals conceded relative to league average
                </p>
              </div>
              <span className="text-[11px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-medium">
                Top 4 highlighted
              </span>
            </div>
            <AttackDefenseScatter
              rows={seasonRows}
              clubsById={clubsById}
              onSelectClub={onInspectClub}
            />
          </div>

          <div className="data-surface rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-display font-semibold text-base text-white">
                  Highest Valued Players
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Current active squad leaders in {activeComp?.name}
                </p>
              </div>
            </div>

            {topPlayersInComp.length ? (
              <div className="divide-y divide-white/[0.06]">
                {topPlayersInComp.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => onInspectPlayer(p.id)}
                    className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.03] px-2 -mx-2 rounded-lg transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <PlayerPortrait src={p.img} name={p.cleanName} size="sm" />
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-white group-hover:text-emerald-300 transition-colors truncate">
                          {p.cleanName}
                        </div>
                        <div className="text-xs text-slate-400 truncate flex items-center gap-1.5">
                          <span className="text-emerald-400/90 font-mono-num text-[11px]">
                            {shortPositionLabel(p.pos)}
                          </span>
                          <span>·</span>
                          <span className="truncate">{p.clubName}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono-num text-sm font-semibold text-white">
                        {formatCurrencyEUR(p.marketValue)}
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-emerald-400" />
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-slate-400">
                No active players mapped to this competition.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
