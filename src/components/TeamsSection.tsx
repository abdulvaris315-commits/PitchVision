import { useMemo, useState } from 'react';
import { Calendar, Check, ChevronRight, Layers, Search, Share2, Shield, Users } from 'lucide-react';
import type { Club, Competition, PlayerSummary, SavedReport, StandingRow } from '../types';
import { ClubCrest, PlayerPortrait } from './EntityMedia';
import { SeasonTrendChart } from './Charts';
import { formatCurrencyEUR, shortPositionLabel } from '../utils/format';

interface TeamsSectionProps {
  competitions: Competition[];
  clubs: Club[];
  clubsById: Map<string, Club>;
  standings: StandingRow[];
  players: PlayerSummary[];
  selectedClubId: string;
  onSelectClub: (clubId: string) => void;
  onInspectPlayer: (playerId: string) => void;
  onSaveReport: (report: {
    kind: SavedReport['kind'];
    title: string;
    summary: string;
    payload: Record<string, unknown>;
  }) => Promise<SavedReport | null>;
}

export function TeamsSection({
  competitions,
  clubs,
  clubsById,
  standings,
  players,
  selectedClubId,
  onSelectClub,
  onInspectPlayer,
  onSaveReport,
}: TeamsSectionProps) {
  const [compFilter, setCompFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [trendMetric, setTrendMetric] = useState<'pts' | 'rank' | 'gd'>('pts');
  const [posFilter, setPosFilter] = useState<string>('ALL');
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  const activeClubs = useMemo(
    () => clubs.filter((c) => c.isActiveTarget).sort((a, b) => b.totalMarketValue - a.totalMarketValue),
    [clubs]
  );

  const clubChooserList = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return activeClubs.filter((c) => {
      if (compFilter !== 'ALL' && c.competitionId !== compFilter) return false;
      if (q && !c.cleanName.toLowerCase().includes(q) && !(c.country || '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [activeClubs, compFilter, searchTerm]);

  const club = clubsById.get(selectedClubId) || activeClubs[0];

  const clubHistory = useMemo(() => {
    if (!club) return [];
    return standings
      .filter((s) => s.clubId === club.id)
      .sort((a, b) => b.seasonId - a.seasonId);
  }, [standings, club]);

  const latestSeason = clubHistory[0] || null;

  const squad = useMemo(() => {
    if (!club) return [];
    return players
      .filter((p) => p.clubId === club.id)
      .sort((a, b) => b.marketValue - a.marketValue);
  }, [players, club]);

  const filteredSquad = useMemo(() => {
    if (posFilter === 'ALL') return squad;
    return squad.filter((p) => p.mainPos === posFilter);
  }, [squad, posFilter]);

  const lineBreakdown = useMemo(() => {
    const groups = ['Attack', 'Midfield', 'Defender', 'Goalkeeper'];
    return groups.map((g) => {
      const list = squad.filter((p) => p.mainPos === g);
      const val = list.reduce((s, p) => s + p.marketValue, 0);
      return { group: g, count: list.length, val };
    });
  }, [squad]);

  if (!club) {
    return (
      <div className="data-surface rounded-xl p-10 text-center text-slate-400">
        No club records found in the dataset.
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Selector Bar */}
      <div className="data-surface-elevated rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search 244 active clubs..."
              className="w-full bg-[#090C10] border border-white/10 rounded-lg pl-9 pr-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/60"
            />
          </div>

          <select
            value={compFilter}
            onChange={(e) => setCompFilter(e.target.value)}
            className="bg-[#090C10] border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500/60"
          >
            <option value="ALL">All 12 Leagues</option>
            {competitions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={club.id}
            onChange={(e) => onSelectClub(e.target.value)}
            className="bg-[#090C10] border border-emerald-500/35 rounded-lg px-3 py-2 text-sm text-white font-medium min-w-[220px] focus:outline-none focus:border-emerald-500"
          >
            {clubChooserList.map((c) => (
              <option key={c.id} value={c.id}>
                {c.cleanName} ({formatCurrencyEUR(c.totalMarketValue)})
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-400 font-mono-num">
            {clubChooserList.length} matching clubs
          </span>
          <button
            onClick={async () => {
              if (!club) return;
              const saved = await onSaveReport({
                kind: 'team_report',
                title: `Team Dossier: ${club.cleanName} (${club.competitionName || 'Club'})`,
                summary: `Squad Value ${formatCurrencyEUR(club.totalMarketValue)} · ${club.squadCount} active players (Avg Age ${club.avgAge ?? '—'}y)${latestSeason ? ` · Latest ${latestSeason.seasonLabel}: Rank #${latestSeason.rank ?? '—'}, ${latestSeason.pts} pts (${latestSeason.wins}W-${latestSeason.draws}D-${latestSeason.losses}L)` : ''}.`,
                payload: { clubId: club.id, latestSeason },
              });
              if (saved) {
                setSaveMsg(`Saved #${saved.id}`);
                setTimeout(() => setSaveMsg(null), 3500);
              }
            }}
            className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            {saveMsg ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
            {saveMsg || 'Save Team Report'}
          </button>
        </div>
      </div>

      {/* Club Dossier Header */}
      <div className="data-surface rounded-xl p-6 sm:p-7">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <div className="w-20 h-20 rounded-xl bg-white/[0.03] border border-white/10 flex items-center justify-center p-2.5 shrink-0">
              <ClubCrest src={club.logo} name={club.cleanName} size="xl" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-400 font-medium">
                <span>{club.competitionName || 'Club Profile'}</span>
                {club.country && (
                  <>
                    <span className="text-slate-600">·</span>
                    <span className="text-slate-300">{club.country}</span>
                  </>
                )}
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight mt-1">
                {club.cleanName}
              </h2>
              <div className="text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-3">
                {latestSeason?.manager && (
                  <span>
                    Manager: <strong className="text-slate-200 font-medium">{latestSeason.manager}</strong>
                  </span>
                )}
                {latestSeason && (
                  <span className="font-mono-num">
                    Latest ({latestSeason.seasonLabel}): Rank #{latestSeason.rank ?? '—'} · {latestSeason.pts} pts
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-6 border-t md:border-t-0 pt-4 md:pt-0 border-white/[0.07]">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-slate-400">Squad Value</div>
              <div className="font-mono-num text-xl font-bold text-emerald-400 mt-0.5">
                {formatCurrencyEUR(club.totalMarketValue)}
              </div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-slate-400">Active Squad</div>
              <div className="font-mono-num text-xl font-bold text-white mt-0.5">{club.squadCount}</div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-slate-400">Avg Age</div>
              <div className="font-mono-num text-xl font-bold text-white mt-0.5">
                {club.avgAge ? `${club.avgAge} yrs` : '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-slate-400">Injury Days</div>
              <div className="font-mono-num text-xl font-bold text-amber-300 mt-0.5">
                {club.totalDaysMissed.toLocaleString()}d
              </div>
            </div>
          </div>
        </div>

        {/* Positional Value Distribution Bar */}
        <div className="mt-6 pt-5 border-t border-white/[0.07] grid grid-cols-2 sm:grid-cols-4 gap-3">
          {lineBreakdown.map((lb) => (
            <div key={lb.group} className="bg-white/[0.02] border border-white/[0.05] rounded-lg px-3.5 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-slate-400">
                <span className="font-medium">{lb.group}</span>
                <span className="font-mono-num text-[11px] text-slate-300">{lb.count} players</span>
              </div>
              <div className="font-mono-num text-sm font-semibold text-white mt-1">
                {formatCurrencyEUR(lb.val)}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Multi-Season Trend + Season History Table */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-6 data-surface rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-semibold text-base text-white">
                Multi-Season Trajectory
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Verified league performance across recorded seasons (2015–2025/26)
              </p>
            </div>
            <div className="flex items-center gap-1 bg-white/[0.03] border border-white/[0.07] rounded-lg p-1 text-xs">
              {(
                [
                  ['pts', 'Points'],
                  ['rank', 'Rank'],
                  ['gd', 'Goal Diff'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  onClick={() => setTrendMetric(k)}
                  className={`px-2.5 py-1 rounded transition-colors cursor-pointer ${
                    trendMetric === k ? 'bg-emerald-500/20 text-emerald-300 font-medium' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <SeasonTrendChart
            seriesA={{ label: club.cleanName, color: '#10B981', rows: clubHistory }}
            metric={trendMetric}
          />

          {/* Academy / Feeder Teams Pathway */}
          {club.children.length > 0 && (
            <div className="pt-4 border-t border-white/[0.07]">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-300 mb-2">
                <Layers className="w-3.5 h-3.5 text-emerald-400" />
                Affiliated Youth & Reserve Pathway ({club.children.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {club.children.slice(0, 10).map((ch) => (
                  <span
                    key={ch.id}
                    className="px-2.5 py-1 rounded bg-white/[0.03] border border-white/[0.07] text-[11px] text-slate-300"
                  >
                    {ch.name}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Season Record & Manager Timeline */}
        <div className="xl:col-span-6 data-surface rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.07] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-emerald-400" />
              <h3 className="font-display font-semibold text-base text-white">
                Season & Manager Ledger
              </h3>
            </div>
            <span className="text-xs font-mono-num text-slate-400">{clubHistory.length} seasons</span>
          </div>
          <div className="overflow-x-auto max-h-[360px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-[#0E1217] border-b border-white/[0.07] text-[10px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="py-2.5 pl-4 pr-2">Season</th>
                  <th className="py-2.5 px-2">Competition</th>
                  <th className="py-2.5 px-2">Manager</th>
                  <th className="py-2.5 px-2 text-right font-mono-num">Rank</th>
                  <th className="py-2.5 px-2 text-right font-mono-num">W-D-L</th>
                  <th className="py-2.5 px-2 text-right font-mono-num">GD</th>
                  <th className="py-2.5 pl-2 pr-4 text-right font-mono-num">Pts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {clubHistory.map((s) => (
                  <tr key={`${s.compId}-${s.seasonId}`} className="hover:bg-white/[0.03]">
                    <td className="py-2.5 pl-4 pr-2 font-mono-num font-semibold text-white">{s.seasonLabel}</td>
                    <td className="py-2.5 px-2 text-slate-300">{s.compName}</td>
                    <td className="py-2.5 px-2 text-slate-400 truncate max-w-[140px]">{s.manager || '—'}</td>
                    <td className="py-2.5 px-2 text-right font-mono-num text-emerald-400">#{s.rank ?? '—'}</td>
                    <td className="py-2.5 px-2 text-right font-mono-num text-slate-300">
                      {s.wins}-{s.draws}-{s.losses}
                    </td>
                    <td className={`py-2.5 px-2 text-right font-mono-num ${s.gd >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {s.gd > 0 ? `+${s.gd}` : s.gd}
                    </td>
                    <td className="py-2.5 pl-2 pr-4 text-right font-mono-num font-bold text-white">{s.pts}</td>
                  </tr>
                ))}
                {!clubHistory.length && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      No league history recorded for this club in target competitions.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Full Squad Roster */}
      <div className="data-surface rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.07] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-400" />
            <div>
              <h3 className="font-display font-semibold text-base text-white">
                First-Team Squad ({filteredSquad.length})
              </h3>
              <p className="text-xs text-slate-400">Click any player to open their full Player Analysis dossier</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {['ALL', 'Attack', 'Midfield', 'Defender', 'Goalkeeper'].map((pos) => (
              <button
                key={pos}
                onClick={() => setPosFilter(pos)}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  posFilter === pos
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                    : 'bg-white/[0.03] text-slate-400 hover:text-white border border-white/[0.07]'
                }`}
              >
                {pos === 'ALL' ? 'All Lines' : pos}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-px bg-white/[0.05]">
          {filteredSquad.map((p) => (
            <button
              key={p.id}
              onClick={() => onInspectPlayer(p.id)}
              className="bg-[#0E1217] hover:bg-[#141A22] p-4 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <PlayerPortrait src={p.img} name={p.cleanName} size="md" />
                <div className="min-w-0">
                  <div className="font-medium text-sm text-white group-hover:text-emerald-300 transition-colors truncate">
                    {p.cleanName}
                  </div>
                  <div className="text-xs text-slate-400 flex items-center gap-1.5 mt-0.5">
                    <span className="px-1.5 py-0.5 rounded bg-white/[0.05] text-emerald-300 font-mono-num text-[10px]">
                      {shortPositionLabel(p.pos)}
                    </span>
                    <span className="truncate">{p.citizenship || '—'}</span>
                    {p.age && <span>· {p.age}y</span>}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 font-mono-num">
                    {p.intlCaps > 0 ? `${p.intlCaps} caps (${p.intlGoals}g)` : 'No senior caps'}
                    {p.daysMissed > 0 ? ` · ${p.daysMissed}d missed` : ''}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="font-mono-num text-sm font-semibold text-white">
                  {formatCurrencyEUR(p.marketValue)}
                </span>
                <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-emerald-400" />
              </div>
            </button>
          ))}
        </div>

        {!filteredSquad.length && (
          <div className="p-10 text-center text-sm text-slate-400 flex flex-col items-center gap-2">
            <Shield className="w-6 h-6 text-slate-500" />
            No players match this position filter for {club.cleanName}.
          </div>
        )}
      </div>
    </div>
  );
}
