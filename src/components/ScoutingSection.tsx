import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Award,
  Bookmark,
  BookmarkCheck,
  Briefcase,
  Check,
  Globe,
  HeartPulse,
  Radar,
  Search,
  Share2,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  Club,
  ClubDetailPayload,
  Competition,
  PlayerSummary,
  PositionBenchmark,
  SavedReport,
} from '../types';
import { ClubCrest, PlayerPortrait } from './EntityMedia';
import { MarketValueChart, ScoutingRadarChart } from './Charts';
import {
  formatCurrencyEUR,
  formatDateShort,
  shortPositionLabel,
} from '../utils/format';
import {
  buildPositionPercentileIndex,
  computePlayerPercentiles,
} from '../utils/scouting';

interface ScoutingSectionProps {
  competitions: Competition[];
  clubsById: Map<string, Club>;
  players: PlayerSummary[];
  positionBenchmarks: Record<string, PositionBenchmark>;
  selectedPlayerId: string;
  onSelectPlayer: (playerId: string) => void;
  onInspectClub: (clubId: string) => void;
  clubDetails: Record<string, ClubDetailPayload>;
  loadingClubIds: Set<string>;
  fetchClubDetail: (clubId: string) => Promise<ClubDetailPayload | null>;
  shortlistIds: string[];
  onToggleShortlist: (playerId: string) => void;
  onSaveReport: (report: {
    kind: SavedReport['kind'];
    title: string;
    summary: string;
    payload: Record<string, unknown>;
  }) => Promise<SavedReport | null>;
}

type PlayerSort = 'value' | 'caps' | 'goals' | 'age_asc' | 'ppg' | 'injuries';

export function ScoutingSection({
  competitions,
  clubsById,
  players,
  positionBenchmarks,
  selectedPlayerId,
  onSelectPlayer,
  onInspectClub,
  clubDetails,
  loadingClubIds,
  fetchClubDetail,
  shortlistIds,
  onToggleShortlist,
  onSaveReport,
}: ScoutingSectionProps) {
  const [query, setQuery] = useState('');
  const [compFilter, setCompFilter] = useState('ALL');
  const [posFilter, setPosFilter] = useState('ALL');
  const [footFilter, setFootFilter] = useState('ALL');
  const [maxAgeFilter, setMaxAgeFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<PlayerSort>('value');
  const [comparePlayerId, setComparePlayerId] = useState<string>('');
  const [page, setPage] = useState(0);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  const percentileIndex = useMemo(() => buildPositionPercentileIndex(players), [players]);

  const selectedPlayer = useMemo(
    () => players.find((p) => p.id === selectedPlayerId) || players[0],
    [players, selectedPlayerId]
  );

  useEffect(() => {
    if (selectedPlayer?.clubId) {
      fetchClubDetail(selectedPlayer.clubId);
    }
  }, [selectedPlayer?.clubId, fetchClubDetail]);

  const filteredPlayers = useMemo(() => {
    const q = query.trim().toLowerCase();
    const maxAge = maxAgeFilter === 'ALL' ? null : Number(maxAgeFilter);
    const list = players.filter((p) => {
      if (compFilter !== 'ALL' && p.compId !== compFilter) return false;
      if (posFilter !== 'ALL' && p.mainPos !== posFilter) return false;
      if (footFilter !== 'ALL' && p.foot !== footFilter) return false;
      if (maxAge !== null && (p.age === null || p.age > maxAge)) return false;
      if (
        q &&
        !p.cleanName.toLowerCase().includes(q) &&
        !p.clubName.toLowerCase().includes(q) &&
        !(p.citizenship || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'caps') return b.intlCaps - a.intlCaps;
      if (sortBy === 'goals') return b.intlGoals - a.intlGoals;
      if (sortBy === 'age_asc') return (a.age ?? 99) - (b.age ?? 99);
      if (sortBy === 'ppg') return (b.topPpg ?? 0) - (a.topPpg ?? 0);
      if (sortBy === 'injuries') return b.daysMissed - a.daysMissed;
      return b.marketValue - a.marketValue;
    });

    return list;
  }, [players, query, compFilter, posFilter, footFilter, maxAgeFilter, sortBy]);

  const PAGE_SIZE = 15;
  const totalPages = Math.max(1, Math.ceil(filteredPlayers.length / PAGE_SIZE));
  const pagedPlayers = useMemo(
    () => filteredPlayers.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE),
    [filteredPlayers, page]
  );

  const shortlistPlayers = useMemo(
    () => shortlistIds.map((id) => players.find((p) => p.id === id)).filter((p): p is PlayerSummary => Boolean(p)),
    [shortlistIds, players]
  );

  const compareTarget = useMemo(() => {
    if (comparePlayerId) {
      const found = players.find((p) => p.id === comparePlayerId);
      if (found && found.id !== selectedPlayer?.id) return found;
    }
    const fromShortlist = shortlistPlayers.find((p) => p.id !== selectedPlayer?.id);
    if (fromShortlist) return fromShortlist;
    // Default peer in same position group
    return players.find((p) => p.mainPos === selectedPlayer?.mainPos && p.id !== selectedPlayer?.id) || null;
  }, [comparePlayerId, players, shortlistPlayers, selectedPlayer]);

  const selectedPct = useMemo(
    () => (selectedPlayer ? computePlayerPercentiles(selectedPlayer, percentileIndex) : null),
    [selectedPlayer, percentileIndex]
  );
  const comparePct = useMemo(
    () => (compareTarget ? computePlayerPercentiles(compareTarget, percentileIndex) : null),
    [compareTarget, percentileIndex]
  );

  const radarData = useMemo(() => {
    if (!selectedPlayer || !selectedPct) return null;
    const axes = ['Valuation', 'Intl Caps', 'Intl Goals', 'Teammate PPG', 'Durability'];
    const toValues = (pct: typeof selectedPct) => [
      pct.marketValuePct,
      pct.intlCapsPct,
      pct.intlGoalsPct,
      pct.ppgPct,
      pct.durabilityPct,
    ];
    const series = [
      {
        id: selectedPlayer.id,
        label: selectedPlayer.cleanName,
        color: '#10B981',
        values: toValues(selectedPct),
      },
    ];
    if (compareTarget && comparePct) {
      series.push({
        id: compareTarget.id,
        label: compareTarget.cleanName,
        color: '#38BDF8',
        values: toValues(comparePct),
      });
    }
    return { axes, series };
  }, [selectedPlayer, selectedPct, compareTarget, comparePct]);

  const playerDetail = selectedPlayer
    ? clubDetails[selectedPlayer.clubId]?.players[selectedPlayer.id]
    : undefined;
  const isDetailLoading = selectedPlayer ? loadingClubIds.has(selectedPlayer.clubId) && !playerDetail : false;

  const benchmark = selectedPlayer ? positionBenchmarks[selectedPlayer.mainPos] : undefined;
  const club = selectedPlayer ? clubsById.get(selectedPlayer.clubId) : undefined;
  const isShortlisted = selectedPlayer ? shortlistIds.includes(selectedPlayer.id) : false;

  const handleSavePlayerReport = async () => {
    if (!selectedPlayer || !selectedPct) return;
    const saved = await onSaveReport({
      kind: 'player_report',
      title: `Scouting Dossier: ${selectedPlayer.cleanName} (${selectedPlayer.clubName})`,
      summary: `${selectedPlayer.pos} · Market Value ${formatCurrencyEUR(selectedPlayer.marketValue)} (${selectedPct.marketValuePct}th pct in ${selectedPlayer.mainPos}) · ${selectedPlayer.intlCaps} caps / ${selectedPlayer.intlGoals} goals · ${selectedPlayer.daysMissed}d missed.`,
      payload: {
        playerId: selectedPlayer.id,
        percentiles: selectedPct,
        comparePlayerId: compareTarget?.id || null,
      },
    });
    if (saved) {
      setSaveMsg(`Saved report #${saved.id} to My Analysis`);
      setTimeout(() => setSaveMsg(null), 4000);
    }
  };

  const handleSaveShortlist = async () => {
    if (!shortlistPlayers.length) return;
    const saved = await onSaveReport({
      kind: 'scouting_shortlist',
      title: `Scouting Shortlist (${shortlistPlayers.length} Targets)`,
      summary: shortlistPlayers.map((p) => `${p.cleanName} (${formatCurrencyEUR(p.marketValue)})`).join(' · '),
      payload: { playerIds: shortlistPlayers.map((p) => p.id) },
    });
    if (saved) {
      setSaveMsg(`Saved shortlist #${saved.id} to My Analysis`);
      setTimeout(() => setSaveMsg(null), 4000);
    }
  };

  return (
    <div className="space-y-8">
      {/* Scouting Header & Shortlist Shelf */}
      <div className="data-surface-elevated rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-emerald-400 font-semibold">
              Player Scouting Centre
            </div>
            <h2 className="font-display text-2xl font-bold text-white tracking-tight mt-0.5">
              Discover, Benchmark &amp; Shortlist Talent
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Percentile rankings computed strictly within each position group across all {players.length.toLocaleString()} active profiles
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {shortlistPlayers.length > 0 && (
              <button
                onClick={handleSaveShortlist}
                className="px-3.5 py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                Save Shortlist ({shortlistPlayers.length})
              </button>
            )}
            {saveMsg && (
              <span className="px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 text-xs font-medium inline-flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5" />
                {saveMsg}
              </span>
            )}
          </div>
        </div>

        {/* Shortlist Strip */}
        {shortlistPlayers.length > 0 && (
          <div className="bg-[#090C10] border border-white/[0.07] rounded-lg p-3">
            <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold mb-2">
              Personal Scouting Shortlist ({shortlistPlayers.length})
            </div>
            <div className="flex flex-wrap gap-2">
              {shortlistPlayers.map((sp) => (
                <div
                  key={sp.id}
                  className={`inline-flex items-center gap-2 pl-2 pr-1.5 py-1 rounded-md border text-xs ${
                    sp.id === selectedPlayer?.id
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                      : 'bg-white/[0.03] border-white/10 text-slate-200'
                  }`}
                >
                  <button onClick={() => onSelectPlayer(sp.id)} className="hover:underline cursor-pointer font-medium">
                    {sp.cleanName}
                  </button>
                  <span className="font-mono-num text-[11px] text-slate-400">{formatCurrencyEUR(sp.marketValue)}</span>
                  <button
                    onClick={() => onToggleShortlist(sp.id)}
                    className="p-0.5 text-slate-500 hover:text-rose-400 cursor-pointer"
                    title="Remove from shortlist"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Filter Controls */}
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
              placeholder="Search by player name, club, or nationality..."
              className="w-full bg-[#090C10] border border-white/10 rounded-lg pl-9 pr-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/60"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <select
              value={compFilter}
              onChange={(e) => {
                setCompFilter(e.target.value);
                setPage(0);
              }}
              className="bg-[#090C10] border border-white/10 rounded-lg px-3 py-2 text-xs text-white"
            >
              <option value="ALL">All 12 Leagues</option>
              {competitions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={posFilter}
              onChange={(e) => {
                setPosFilter(e.target.value);
                setPage(0);
              }}
              className="bg-[#090C10] border border-white/10 rounded-lg px-3 py-2 text-xs text-white"
            >
              <option value="ALL">All Positions</option>
              <option value="Attack">Attack</option>
              <option value="Midfield">Midfield</option>
              <option value="Defender">Defender</option>
              <option value="Goalkeeper">Goalkeeper</option>
            </select>

            <select
              value={maxAgeFilter}
              onChange={(e) => {
                setMaxAgeFilter(e.target.value);
                setPage(0);
              }}
              className="bg-[#090C10] border border-white/10 rounded-lg px-3 py-2 text-xs text-white"
            >
              <option value="ALL">All Ages</option>
              <option value="21">U21 (≤ 21)</option>
              <option value="23">U23 (≤ 23)</option>
              <option value="27">Prime (≤ 27)</option>
            </select>

            <select
              value={footFilter}
              onChange={(e) => {
                setFootFilter(e.target.value);
                setPage(0);
              }}
              className="bg-[#090C10] border border-white/10 rounded-lg px-3 py-2 text-xs text-white"
            >
              <option value="ALL">Any Foot</option>
              <option value="right">Right</option>
              <option value="left">Left</option>
              <option value="both">Both</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as PlayerSort);
                setPage(0);
              }}
              className="bg-[#090C10] border border-emerald-500/35 rounded-lg px-3 py-2 text-xs text-white"
            >
              <option value="value">Sort: Market Value</option>
              <option value="caps">Sort: Intl Caps</option>
              <option value="goals">Sort: Intl Goals</option>
              <option value="ppg">Sort: Peak Teammate PPG</option>
              <option value="age_asc">Sort: Youngest</option>
              <option value="injuries">Sort: Days Missed</option>
            </select>
          </div>
        </div>

        {/* Directory Results */}
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>
            <strong className="text-white font-mono-num">{filteredPlayers.length.toLocaleString()}</strong> matching players
          </span>
          <div className="flex items-center gap-2">
            <button
              disabled={page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="px-2.5 py-1 rounded bg-white/[0.04] disabled:opacity-35 hover:bg-white/[0.08] cursor-pointer"
            >
              Prev
            </button>
            <span className="font-mono-num">
              {page + 1} / {totalPages}
            </span>
            <button
              disabled={page + 1 >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              className="px-2.5 py-1 rounded bg-white/[0.04] disabled:opacity-35 hover:bg-white/[0.08] cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {pagedPlayers.map((p) => {
            const isSelected = selectedPlayer?.id === p.id;
            const saved = shortlistIds.includes(p.id);
            return (
              <div
                key={p.id}
                onClick={() => onSelectPlayer(p.id)}
                className={`p-3 rounded-lg border flex items-center justify-between gap-2.5 transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-emerald-500/15 border-emerald-500/50'
                    : 'bg-[#0B0E13] border-white/[0.06] hover:border-white/20'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <PlayerPortrait src={p.img} name={p.cleanName} size="sm" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">{p.cleanName}</div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {shortPositionLabel(p.pos)} · {p.age ? `${p.age}y` : '—'} · {p.clubName}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono-num text-xs font-semibold text-emerald-400">
                    {formatCurrencyEUR(p.marketValue)}
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleShortlist(p.id);
                    }}
                    className={`p-1 rounded hover:bg-white/[0.07] cursor-pointer ${
                      saved ? 'text-emerald-400' : 'text-slate-500 hover:text-white'
                    }`}
                    title={saved ? 'Remove from shortlist' : 'Add to scouting shortlist'}
                  >
                    {saved ? <BookmarkCheck className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Selected Player Dossier + Percentile Radar */}
      {selectedPlayer && selectedPct && (
        <div className="space-y-6">
          <div className="data-surface rounded-xl p-6 sm:p-7">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                <PlayerPortrait src={selectedPlayer.img} name={selectedPlayer.cleanName} size="xl" />
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-mono-num font-semibold">
                      {selectedPlayer.pos}
                    </span>
                    <button
                      onClick={() => onToggleShortlist(selectedPlayer.id)}
                      className={`px-2.5 py-0.5 rounded text-xs font-medium inline-flex items-center gap-1.5 border cursor-pointer ${
                        isShortlisted
                          ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                          : 'bg-white/[0.04] border-white/10 text-slate-300 hover:text-white'
                      }`}
                    >
                      {isShortlisted ? <BookmarkCheck className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
                      {isShortlisted ? 'Shortlisted' : 'Add to Shortlist'}
                    </button>
                    <button
                      onClick={handleSavePlayerReport}
                      className="px-2.5 py-0.5 rounded text-xs font-medium inline-flex items-center gap-1.5 bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-slate-200 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5 text-emerald-400" />
                      Save Report
                    </button>
                  </div>

                  <h3 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                    {selectedPlayer.cleanName}
                  </h3>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-300">
                    <button
                      onClick={() => onInspectClub(selectedPlayer.clubId)}
                      className="inline-flex items-center gap-2 hover:text-emerald-300 cursor-pointer"
                    >
                      <ClubCrest src={club?.logo} name={selectedPlayer.clubName} size="xs" />
                      <span className="font-medium">{selectedPlayer.clubName}</span>
                    </button>
                    <span className="text-slate-600">|</span>
                    <span className="inline-flex items-center gap-1">
                      <Globe className="w-3.5 h-3.5 text-slate-400" />
                      {selectedPlayer.citizenship || '—'}
                    </span>
                    {selectedPlayer.age && (
                      <span>
                        Age <strong className="font-mono-num text-white">{selectedPlayer.age}</strong> ({formatDateShort(selectedPlayer.dob)})
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-3 border-t lg:border-t-0 pt-4 lg:pt-0 border-white/[0.07] text-xs">
                <div>
                  <div className="text-slate-500">Height</div>
                  <div className="font-mono-num font-semibold text-white mt-0.5">
                    {selectedPlayer.height ? `${selectedPlayer.height} cm` : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Preferred Foot</div>
                  <div className="font-semibold text-white capitalize mt-0.5">{selectedPlayer.foot || '—'}</div>
                </div>
                <div>
                  <div className="text-slate-500">Contract Expires</div>
                  <div className="font-mono-num font-semibold text-white mt-0.5">
                    {formatDateShort(selectedPlayer.contractExpires)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Joined Club</div>
                  <div className="font-mono-num text-slate-300 mt-0.5">{formatDateShort(selectedPlayer.joined)}</div>
                </div>
                <div>
                  <div className="text-slate-500 flex items-center gap-1">
                    <Briefcase className="w-3 h-3" /> Agent
                  </div>
                  <div className="text-slate-300 truncate max-w-[140px] mt-0.5">{selectedPlayer.agent || '—'}</div>
                </div>
                <div>
                  <div className="text-slate-500">Outfitter</div>
                  <div className="text-slate-300 mt-0.5">{selectedPlayer.outfitter || '—'}</div>
                </div>
              </div>
            </div>

            {/* Position Percentile Bars */}
            <div className="mt-6 pt-6 border-t border-white/[0.07] grid grid-cols-2 sm:grid-cols-5 gap-3">
              {[
                { label: 'Market Value', pct: selectedPct.marketValuePct, raw: formatCurrencyEUR(selectedPlayer.marketValue) },
                { label: 'Intl Caps', pct: selectedPct.intlCapsPct, raw: `${selectedPlayer.intlCaps} caps` },
                { label: 'Intl Goals', pct: selectedPct.intlGoalsPct, raw: `${selectedPlayer.intlGoals} goals` },
                { label: 'Peak Teammate PPG', pct: selectedPct.ppgPct, raw: selectedPlayer.topPpg !== null ? selectedPlayer.topPpg.toFixed(2) : '—' },
                { label: 'Durability (Low Inj.)', pct: selectedPct.durabilityPct, raw: `${selectedPlayer.daysMissed}d missed` },
              ].map((m) => (
                <div key={m.label} className="bg-white/[0.025] border border-white/[0.06] rounded-lg p-3 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span className="truncate">{m.label}</span>
                    <span className="font-mono-num text-emerald-400 font-semibold">{m.pct}th</span>
                  </div>
                  <div className="font-mono-num text-sm font-bold text-white">{m.raw}</div>
                  <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                    <div className="h-full bg-emerald-500" style={{ width: `${m.pct}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Radar Comparison + Market Value + Histories */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Scouting Comparison Radar (5 cols) */}
            <div className="xl:col-span-5 data-surface rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Radar className="w-4 h-4 text-emerald-400" />
                  <div>
                    <h4 className="font-display font-semibold text-base text-white">
                      Percentile Radar Comparison
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      Ranked vs {selectedPct.sampleSize.toLocaleString()} {selectedPct.positionGroup} peers
                    </p>
                  </div>
                </div>
              </div>

              <label className="block text-[11px] uppercase tracking-wider text-slate-400">
                Compare Against
                <select
                  value={compareTarget?.id || ''}
                  onChange={(e) => setComparePlayerId(e.target.value)}
                  className="mt-1 w-full bg-[#090C10] border border-white/10 rounded-lg px-3 py-2 text-xs text-white"
                >
                  {players
                    .filter((p) => p.id !== selectedPlayer.id)
                    .slice(0, 60)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.cleanName} ({shortPositionLabel(p.pos)} · {p.clubName})
                      </option>
                    ))}
                </select>
              </label>

              {radarData && <ScoutingRadarChart axes={radarData.axes} series={radarData.series} />}

              {benchmark && (
                <div className="text-[11px] text-slate-400 border-t border-white/[0.06] pt-3 flex justify-between">
                  <span>{selectedPlayer.mainPos} Median Value: {formatCurrencyEUR(benchmark.medianValue)}</span>
                  <span>Top 10%: {formatCurrencyEUR(benchmark.p90Value)}</span>
                </div>
              )}
            </div>

            {/* Market Trajectory & National (7 cols) */}
            <div className="xl:col-span-7 space-y-6">
              <div className="data-surface rounded-xl p-5">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-emerald-400" />
                    <h4 className="font-display font-semibold text-base text-white">Market Value Trajectory</h4>
                  </div>
                  <span className="text-xs font-mono-num text-slate-400">
                    {isDetailLoading ? 'Loading...' : `${playerDetail?.marketHistory.length || 0} checkpoints`}
                  </span>
                </div>
                <MarketValueChart history={playerDetail?.marketHistory || []} />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Teammate Chemistry */}
                <div className="data-surface rounded-xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-white/[0.07] flex items-center gap-2">
                    <Users className="w-4 h-4 text-emerald-400" />
                    <h4 className="font-display font-semibold text-sm text-white">Teammate Chemistry</h4>
                  </div>
                  {playerDetail?.teammates.length ? (
                    <div className="max-h-56 overflow-y-auto divide-y divide-white/[0.05]">
                      {playerDetail.teammates.slice(0, 10).map((tm) => {
                        const inDataset = players.some((x) => x.id === tm.id);
                        return (
                          <div
                            key={tm.id}
                            onClick={() => inDataset && onSelectPlayer(tm.id)}
                            className={`px-4 py-2 flex items-center justify-between text-xs ${
                              inDataset ? 'hover:bg-white/[0.04] cursor-pointer' : ''
                            }`}
                          >
                            <span className="text-slate-200 truncate pr-2">{tm.name}</span>
                            <span className="font-mono-num text-emerald-400 shrink-0">
                              {tm.jgp} JGP · {tm.ppg !== null ? tm.ppg.toFixed(2) : '—'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="p-6 text-center text-xs text-slate-400">No teammate links recorded.</div>
                  )}
                </div>

                {/* Injury Log + National */}
                <div className="data-surface rounded-xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-white/[0.07] flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <HeartPulse className="w-4 h-4 text-rose-400" />
                      <h4 className="font-display font-semibold text-sm text-white">Injury &amp; Intl Log</h4>
                    </div>
                    <span className="font-mono-num text-[11px] text-slate-400">{selectedPlayer.daysMissed}d</span>
                  </div>
                  <div className="max-h-56 overflow-y-auto divide-y divide-white/[0.05]">
                    {playerDetail?.national.map((n, i) => (
                      <div key={`n-${i}`} className="px-4 py-2 flex items-center justify-between text-xs bg-emerald-500/[0.03]">
                        <span className="inline-flex items-center gap-1.5 text-emerald-300">
                          <Award className="w-3 h-3" /> National #{n.teamId}
                        </span>
                        <span className="font-mono-num text-white">
                          {n.matches} caps · {n.goals}g
                        </span>
                      </div>
                    ))}
                    {playerDetail?.injuries.map((inj, i) => (
                      <div key={`inj-${i}`} className="px-4 py-2 flex items-center justify-between text-xs gap-2">
                        <div className="min-w-0">
                          <div className="text-slate-200 truncate">{inj.reason}</div>
                          <div className="text-[10px] font-mono-num text-slate-500">
                            {inj.season} · {inj.from || '?'}
                          </div>
                        </div>
                        <span className="font-mono-num text-rose-400 shrink-0">{inj.days}d</span>
                      </div>
                    ))}
                    {!playerDetail?.injuries.length && !playerDetail?.national.length && (
                      <div className="p-6 text-center text-xs text-slate-400">No injury or national records.</div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
