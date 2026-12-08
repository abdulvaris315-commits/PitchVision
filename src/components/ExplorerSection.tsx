import { useEffect, useMemo, useState } from 'react';
import { BarChart3, Check, Copy, Download, Share2 } from 'lucide-react';
import type { Club, Competition, SavedReport, StandingRow } from '../types';
import { ClubCrest } from './EntityMedia';
import { formatCurrencyEUR } from '../utils/format';

export type ExplorerMetric =
  | 'gf_per_match'
  | 'ga_per_match'
  | 'ppg'
  | 'pts'
  | 'gf'
  | 'ga'
  | 'gd'
  | 'win_pct'
  | 'squad_value'
  | 'squad_avg_age'
  | 'squad_days_missed';

interface ExplorerSectionProps {
  competitions: Competition[];
  standings: StandingRow[];
  clubsById: Map<string, Club>;
  initialConfig?: {
    competitionId?: string;
    seasonId?: number;
    metric?: ExplorerMetric;
    clubIds?: string[];
  };
  onInspectClub: (clubId: string) => void;
  onSaveReport: (report: {
    kind: SavedReport['kind'];
    title: string;
    summary: string;
    payload: Record<string, unknown>;
  }) => Promise<SavedReport | null>;
}

const METRIC_OPTIONS: { id: ExplorerMetric; label: string; fmt: (n: number) => string; lowerBetter?: boolean }[] = [
  { id: 'gf_per_match', label: 'Goals Scored / Match', fmt: (n) => n.toFixed(2) },
  { id: 'ga_per_match', label: 'Goals Conceded / Match', fmt: (n) => n.toFixed(2), lowerBetter: true },
  { id: 'ppg', label: 'Points / Match (PPG)', fmt: (n) => n.toFixed(2) },
  { id: 'pts', label: 'Total Points', fmt: (n) => String(Math.round(n)) },
  { id: 'gf', label: 'Total Goals Scored', fmt: (n) => String(Math.round(n)) },
  { id: 'ga', label: 'Total Goals Conceded', fmt: (n) => String(Math.round(n)), lowerBetter: true },
  { id: 'gd', label: 'Goal Difference', fmt: (n) => (n > 0 ? `+${Math.round(n)}` : String(Math.round(n))) },
  { id: 'win_pct', label: 'Win Percentage (%)', fmt: (n) => `${n.toFixed(1)}%` },
  { id: 'squad_value', label: 'Active Squad Valuation', fmt: (n) => formatCurrencyEUR(n) },
  { id: 'squad_avg_age', label: 'Average Squad Age', fmt: (n) => (n ? `${n.toFixed(1)}y` : '—') },
  { id: 'squad_days_missed', label: 'Squad Injury Days Logged', fmt: (n) => `${Math.round(n)}d`, lowerBetter: true },
];

export function ExplorerSection({
  competitions,
  standings,
  clubsById,
  initialConfig,
  onInspectClub,
  onSaveReport,
}: ExplorerSectionProps) {
  const [compId, setCompId] = useState(initialConfig?.competitionId || 'GB1');
  const [seasonId, setSeasonId] = useState<number>(initialConfig?.seasonId || 2024);
  const [metric, setMetric] = useState<ExplorerMetric>(initialConfig?.metric || 'gf_per_match');
  const [selectedClubIds, setSelectedClubIds] = useState<string[]>(initialConfig?.clubIds || []);
  const [copied, setCopied] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (initialConfig?.competitionId) setCompId(initialConfig.competitionId);
    if (initialConfig?.seasonId) setSeasonId(initialConfig.seasonId);
    if (initialConfig?.metric) setMetric(initialConfig.metric);
    if (initialConfig?.clubIds) setSelectedClubIds(initialConfig.clubIds);
  }, [initialConfig]);

  const activeComp = useMemo(
    () => competitions.find((c) => c.id === compId) || competitions[0],
    [competitions, compId]
  );

  const seasonRows = useMemo(
    () =>
      standings
        .filter((s) => s.compId === compId && s.seasonId === seasonId)
        .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999)),
    [standings, compId, seasonId]
  );

  // Default to Top 8 clubs in selected season if user hasn't picked specific clubs
  const activeClubFilter = useMemo(() => {
    const validIds = new Set(seasonRows.map((r) => r.clubId));
    const filtered = selectedClubIds.filter((id) => validIds.has(id));
    if (filtered.length > 0) return filtered;
    return seasonRows.slice(0, 8).map((r) => r.clubId);
  }, [selectedClubIds, seasonRows]);

  const metricMeta = METRIC_OPTIONS.find((m) => m.id === metric) || METRIC_OPTIONS[0];

  const computedRows = useMemo(() => {
    const pick = new Set(activeClubFilter);
    return seasonRows
      .filter((r) => pick.has(r.clubId))
      .map((r) => {
        const club = clubsById.get(r.clubId);
        const mp = r.matches || 0;
        const values: Record<ExplorerMetric, number> = {
          gf_per_match: mp ? r.gf / mp : 0,
          ga_per_match: mp ? r.ga / mp : 0,
          ppg: mp ? r.pts / mp : 0,
          pts: r.pts,
          gf: r.gf,
          ga: r.ga,
          gd: r.gd,
          win_pct: mp ? (r.wins / mp) * 100 : 0,
          squad_value: club?.totalMarketValue || 0,
          squad_avg_age: club?.avgAge || 0,
          squad_days_missed: club?.totalDaysMissed || 0,
        };
        return {
          ...r,
          cleanName: club?.cleanName || r.clubName,
          logo: club?.logo,
          value: values[metric],
        };
      })
      .sort((a, b) => (metricMeta.lowerBetter ? a.value - b.value : b.value - a.value));
  }, [seasonRows, activeClubFilter, clubsById, metric, metricMeta.lowerBetter]);

  const maxBarAbs = useMemo(
    () => Math.max(1, ...computedRows.map((r) => Math.abs(r.value))),
    [computedRows]
  );

  const toggleClub = (id: string) => {
    setSelectedClubIds((prev) => {
      const base = prev.length ? prev : activeClubFilter;
      if (base.includes(id)) {
        const next = base.filter((x) => x !== id);
        return next.length ? next : base; // keep at least 1
      }
      return [...base, id];
    });
  };

  const handleExportCsv = () => {
    const headers = ['club_id', 'club_name', 'competition', 'season', 'rank', 'matches', 'wins', 'draws', 'losses', 'gf', 'ga', 'gd', 'pts', metric];
    const escape = (v: unknown) => {
      const s = v === null || v === undefined ? '' : String(v);
      return s.includes(',') || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = [
      headers.join(','),
      ...computedRows.map((r) =>
        [
          r.clubId,
          r.cleanName,
          r.compName,
          r.seasonLabel,
          r.rank ?? '',
          r.matches,
          r.wins,
          r.draws,
          r.losses,
          r.gf,
          r.ga,
          r.gd,
          r.pts,
          metricMeta.fmt(r.value),
        ]
          .map(escape)
          .join(',')
      ),
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pitchvision-${compId}-${seasonId}-${metric}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyShareLink = async () => {
    const params = new URLSearchParams({
      view: 'explorer',
      comp: compId,
      season: String(seasonId),
      metric,
      clubs: activeClubFilter.join(','),
    });
    const shareUrl = `${window.location.origin}/?${params.toString()}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      window.history.replaceState(null, '', `?${params.toString()}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const handleSaveAnalysis = async () => {
    const seasonLabel = activeComp?.seasons.find((s) => s.id === seasonId)?.label || String(seasonId);
    const top = computedRows[0];
    const saved = await onSaveReport({
      kind: 'explorer_query',
      title: `${activeComp?.name} ${seasonLabel} — ${metricMeta.label}`,
      summary: `${computedRows.length} clubs compared on ${metricMeta.label}${top ? `. Leader: ${top.cleanName} (${metricMeta.fmt(top.value)}).` : '.'}`,
      payload: {
        competitionId: compId,
        seasonId,
        metric,
        clubIds: activeClubFilter,
      },
    });
    if (saved) {
      setSavedMsg(`Saved #${saved.id}`);
      setTimeout(() => setSavedMsg(null), 3500);
    }
  };

  return (
    <div className="space-y-8">
      {/* Query Builder Panel */}
      <div className="data-surface-elevated rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-400">
              <BarChart3 className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-emerald-400 font-semibold">
                Football Data Explorer
              </div>
              <h2 className="font-display text-2xl font-bold text-white tracking-tight">
                Custom Statistical Query &amp; Export Studio
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleExportCsv}
              className="px-3.5 py-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" />
              Export CSV
            </button>
            <button
              onClick={handleCopyShareLink}
              className="px-3.5 py-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-slate-300" />}
              {copied ? 'Link Copied' : 'Share Link'}
            </button>
            <button
              onClick={handleSaveAnalysis}
              className="px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#05120C] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              {savedMsg || 'Save to My Analysis'}
            </button>
          </div>
        </div>

        {/* Selectors */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <label className="flex flex-col gap-1.5 text-[11px] uppercase tracking-wider text-slate-400">
            Competition
            <select
              value={compId}
              onChange={(e) => {
                const nextComp = e.target.value;
                setCompId(nextComp);
                const c = competitions.find((x) => x.id === nextComp);
                if (c && !c.seasons.some((s) => s.id === seasonId)) {
                  setSeasonId((c.seasons.find((s) => s.id === 2024) || c.seasons[0])?.id || 2024);
                }
                setSelectedClubIds([]);
              }}
              className="bg-[#090C10] border border-white/10 rounded-lg px-3 py-2 text-sm text-white"
            >
              {competitions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.country})
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1.5 text-[11px] uppercase tracking-wider text-slate-400">
            Season
            <select
              value={seasonId}
              onChange={(e) => setSeasonId(Number(e.target.value))}
              className="bg-[#090C10] border border-white/10 rounded-lg px-3 py-2 text-sm font-mono-num text-white"
            >
              {activeComp?.seasons.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label} ({s.maxMatches} MP)
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1.5 text-[11px] uppercase tracking-wider text-slate-400">
            Analytical Metric
            <select
              value={metric}
              onChange={(e) => setMetric(e.target.value as ExplorerMetric)}
              className="bg-[#090C10] border border-emerald-500/40 rounded-lg px-3 py-2 text-sm text-white font-medium"
            >
              {METRIC_OPTIONS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Multi-club Chip Selector */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[11px] uppercase tracking-wider text-slate-400 font-medium">
              Selected Clubs ({activeClubFilter.length} of {seasonRows.length})
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setSelectedClubIds(seasonRows.slice(0, 6).map((r) => r.clubId))}
                className="text-emerald-400 hover:underline cursor-pointer"
              >
                Top 6
              </button>
              <span className="text-slate-600">·</span>
              <button
                onClick={() => setSelectedClubIds(seasonRows.map((r) => r.clubId))}
                className="text-emerald-400 hover:underline cursor-pointer"
              >
                All ({seasonRows.length})
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {seasonRows.map((r) => {
              const active = activeClubFilter.includes(r.clubId);
              const name = clubsById.get(r.clubId)?.cleanName || r.clubName;
              return (
                <button
                  key={r.clubId}
                  onClick={() => toggleClub(r.clubId)}
                  className={`px-2.5 py-1 rounded-md text-xs transition-colors cursor-pointer inline-flex items-center gap-1.5 border ${
                    active
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                      : 'bg-[#090C10] border-white/[0.07] text-slate-400 hover:text-white'
                  }`}
                >
                  <span>{name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Dynamic Chart + Tabular Breakdown */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Visual Comparison Bar Chart */}
        <div className="xl:col-span-7 data-surface rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display font-semibold text-base text-white">{metricMeta.label}</h3>
              <p className="text-xs text-slate-400">
                {activeComp?.name} · {activeComp?.seasons.find((s) => s.id === seasonId)?.label}
                {metricMeta.lowerBetter ? ' (Lower is better)' : ' (Higher is better)'}
              </p>
            </div>
            <span className="text-xs font-mono-num text-slate-400">{computedRows.length} clubs</span>
          </div>

          <div className="space-y-3">
            {computedRows.map((r, idx) => {
              const pct = Math.min(100, Math.max(4, (Math.abs(r.value) / maxBarAbs) * 100));
              const isNegative = r.value < 0;
              return (
                <div
                  key={r.clubId}
                  onClick={() => onInspectClub(r.clubId)}
                  className="group cursor-pointer space-y-1"
                >
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono-num text-slate-500 w-5">{idx + 1}.</span>
                      <ClubCrest src={r.logo} name={r.cleanName} size="xs" />
                      <span className="font-medium text-slate-200 group-hover:text-emerald-300 truncate">
                        {r.cleanName}
                      </span>
                    </div>
                    <span className="font-mono-num font-semibold text-white shrink-0">
                      {metricMeta.fmt(r.value)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-white/[0.04] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        isNegative
                          ? 'bg-rose-500/80'
                          : idx === 0
                            ? 'bg-emerald-400'
                            : 'bg-emerald-500/75 group-hover:bg-emerald-400'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Tabular Output */}
        <div className="xl:col-span-5 data-surface rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.07] flex items-center justify-between">
            <h3 className="font-display font-semibold text-base text-white">Query Output Table</h3>
            <span className="text-[11px] font-mono-num text-emerald-400">/api/v1/explorer</span>
          </div>
          <div className="overflow-x-auto max-h-[540px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-[#0E1217] border-b border-white/[0.07] text-[10px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="py-2.5 pl-4 pr-2">Club</th>
                  <th className="py-2.5 px-2 text-right font-mono-num">Rank</th>
                  <th className="py-2.5 px-2 text-right font-mono-num">MP</th>
                  <th className="py-2.5 px-2 text-right font-mono-num">Pts</th>
                  <th className="py-2.5 pl-2 pr-4 text-right font-mono-num text-emerald-400">{metric}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {computedRows.map((r) => (
                  <tr
                    key={r.clubId}
                    onClick={() => onInspectClub(r.clubId)}
                    className="hover:bg-white/[0.04] cursor-pointer"
                  >
                    <td className="py-2.5 pl-4 pr-2 font-medium text-white">{r.cleanName}</td>
                    <td className="py-2.5 px-2 text-right font-mono-num text-slate-400">#{r.rank ?? '—'}</td>
                    <td className="py-2.5 px-2 text-right font-mono-num text-slate-300">{r.matches}</td>
                    <td className="py-2.5 px-2 text-right font-mono-num text-slate-200">{r.pts}</td>
                    <td className="py-2.5 pl-2 pr-4 text-right font-mono-num font-bold text-emerald-400">
                      {metricMeta.fmt(r.value)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
