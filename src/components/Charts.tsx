import { useState, useMemo } from 'react';
import type { Club, PlayerDetailData, PlayerSummary, StandingRow } from '../types';
import { formatCurrencyEUR, shortPositionLabel } from '../utils/format';

/* -------------------------------------------------------------------------- */
/* 1. Attack vs. Defense Quadrant Scatter Plot                                */
/* -------------------------------------------------------------------------- */
interface AttackDefenseScatterProps {
  rows: StandingRow[];
  clubsById: Map<string, Club>;
  onSelectClub: (clubId: string) => void;
}

export function AttackDefenseScatter({ rows, clubsById, onSelectClub }: AttackDefenseScatterProps) {
  const [hovered, setHovered] = useState<StandingRow | null>(null);

  const metrics = useMemo(() => {
    if (!rows.length) return null;
    const valid = rows.filter((r) => r.matches > 0);
    if (!valid.length) return null;
    const gfs = valid.map((r) => r.gf);
    const gas = valid.map((r) => r.ga);
    const minGf = Math.max(0, Math.min(...gfs) - 3);
    const maxGf = Math.max(...gfs) + 4;
    const minGa = Math.max(0, Math.min(...gas) - 3);
    const maxGa = Math.max(...gas) + 4;
    const avgGf = gfs.reduce((a, b) => a + b, 0) / valid.length;
    const avgGa = gas.reduce((a, b) => a + b, 0) / valid.length;
    return { valid, minGf, maxGf, minGa, maxGa, avgGf, avgGa };
  }, [rows]);

  if (!metrics) {
    return (
      <div className="h-72 flex items-center justify-center text-sm text-slate-400">
        No match aggregate data available for this season.
      </div>
    );
  }

  const W = 620;
  const H = 330;
  const PAD = { top: 24, right: 24, bottom: 38, left: 46 };
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;

  const scaleX = (gf: number) =>
    PAD.left + ((gf - metrics.minGf) / Math.max(1, metrics.maxGf - metrics.minGf)) * plotW;
  // Lower GA is better -> put lower GA higher on Y axis for "Elite Attack & Defense" in top-right!
  const scaleY = (ga: number) =>
    PAD.top + ((ga - metrics.minGa) / Math.max(1, metrics.maxGa - metrics.minGa)) * plotH;

  const avgX = scaleX(metrics.avgGf);
  const avgY = scaleY(metrics.avgGa);

  return (
    <div className="relative select-none">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto overflow-visible">
        {/* Background Quadrant Shading */}
        <rect
          x={avgX}
          y={PAD.top}
          width={Math.max(0, PAD.left + plotW - avgX)}
          height={Math.max(0, avgY - PAD.top)}
          fill="rgba(16, 185, 129, 0.06)"
        />

        {/* Grid & Axis Lines */}
        <line x1={PAD.left} y1={PAD.top} x2={PAD.left} y2={PAD.top + plotH} stroke="rgba(255,255,255,0.12)" />
        <line x1={PAD.left} y1={PAD.top + plotH} x2={PAD.left + plotW} y2={PAD.top + plotH} stroke="rgba(255,255,255,0.12)" />

        {/* League Average Crosshairs */}
        <line x1={avgX} y1={PAD.top} x2={avgX} y2={PAD.top + plotH} stroke="rgba(255,255,255,0.16)" strokeDasharray="4 4" />
        <line x1={PAD.left} y1={avgY} x2={PAD.left + plotW} y2={avgY} stroke="rgba(255,255,255,0.16)" strokeDasharray="4 4" />

        {/* Quadrant Labels */}
        <text x={PAD.left + plotW - 6} y={PAD.top + 14} textAnchor="end" className="fill-emerald-400/80 text-[10px] font-medium">
          Strong Attack · Tight Defense
        </text>
        <text x={PAD.left + 8} y={PAD.top + 14} textAnchor="start" className="fill-slate-500 text-[10px]">
          Low Scoring · Tight Defense
        </text>
        <text x={PAD.left + plotW - 6} y={PAD.top + plotH - 8} textAnchor="end" className="fill-slate-500 text-[10px]">
          High Scoring · Open Defense
        </text>

        {/* Axis Titles */}
        <text x={PAD.left + plotW / 2} y={H - 6} textAnchor="middle" className="fill-slate-400 text-[11px]">
          Goals Scored (GF) →
        </text>
        <text
          x={14}
          y={PAD.top + plotH / 2}
          textAnchor="middle"
          transform={`rotate(-90 14 ${PAD.top + plotH / 2})`}
          className="fill-slate-400 text-[11px]"
        >
          ← Fewer Goals Conceded (GA)
        </text>

        {/* Data Points */}
        {metrics.valid.map((r) => {
          const cx = scaleX(r.gf);
          const cy = scaleY(r.ga);
          const isTop4 = r.rank !== null && r.rank <= 4;
          const isHover = hovered?.clubId === r.clubId;
          const club = clubsById.get(r.clubId);
          return (
            <g
              key={r.clubId}
              className="cursor-pointer"
              onMouseEnter={() => setHovered(r)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => onSelectClub(r.clubId)}
            >
              <circle
                cx={cx}
                cy={cy}
                r={isHover ? 9 : isTop4 ? 6.5 : 5}
                fill={isTop4 ? '#10B981' : '#64748B'}
                fillOpacity={isHover ? 1 : 0.85}
                stroke={isHover ? '#FFFFFF' : '#080A0D'}
                strokeWidth={isHover ? 2 : 1.5}
              />
              {(isTop4 || isHover) && (
                <text
                  x={cx > W - 110 ? cx - 10 : cx < 110 ? cx + 10 : cx}
                  y={cy < PAD.top + 20 ? cy + 16 : cy - 10}
                  textAnchor={cx > W - 110 ? 'end' : cx < 110 ? 'start' : 'middle'}
                  className="fill-slate-200 text-[9.5px] font-medium pointer-events-none"
                >
                  {(club?.cleanName || r.clubName).slice(0, 16)}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {hovered && (
        <div className="absolute top-3 right-3 glass-panel rounded-lg px-3.5 py-2.5 text-xs pointer-events-none shadow-xl min-w-[190px]">
          <div className="font-semibold text-white">
            #{hovered.rank ?? '—'} {clubsById.get(hovered.clubId)?.cleanName || hovered.clubName}
          </div>
          <div className="grid grid-cols-3 gap-2 mt-1.5 font-mono-num text-[11px]">
            <div>
              <span className="text-slate-400">GF </span>
              <span className="text-emerald-400">{hovered.gf}</span>
            </div>
            <div>
              <span className="text-slate-400">GA </span>
              <span className="text-rose-400">{hovered.ga}</span>
            </div>
            <div>
              <span className="text-slate-400">PTS </span>
              <span className="text-white">{hovered.pts}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Market Value Trajectory Area Chart                                      */
/* -------------------------------------------------------------------------- */
interface MarketValueChartProps {
  history: [string, number][];
}

export function MarketValueChart({ history }: MarketValueChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!history.length) {
    return (
      <div className="h-52 flex items-center justify-center text-xs text-slate-400 border border-dashed border-white/10 rounded-lg">
        No historical market valuation timeline recorded for this player.
      </div>
    );
  }

  const W = 580;
  const H = 210;
  const PAD = { top: 20, right: 16, bottom: 28, left: 56 };
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;

  const maxVal = Math.max(...history.map((d) => d[1]), 100000);
  const scaleX = (idx: number) =>
    history.length === 1 ? PAD.left + plotW / 2 : PAD.left + (idx / (history.length - 1)) * plotW;
  const scaleY = (v: number) => PAD.top + plotH - (v / maxVal) * plotH;

  const linePath = history
    .map(([_, v], i) => `${i === 0 ? 'M' : 'L'} ${scaleX(i).toFixed(1)} ${scaleY(v).toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${scaleX(history.length - 1).toFixed(1)} ${(PAD.top + plotH).toFixed(1)} L ${scaleX(0).toFixed(1)} ${(PAD.top + plotH).toFixed(1)} Z`;

  const yTicks = [0, 0.5, 1].map((t) => ({ y: PAD.top + plotH - t * plotH, val: maxVal * t }));
  const activePoint = hoverIdx !== null ? history[hoverIdx] : history[history.length - 1];

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-400">
          {hoverIdx !== null ? `Snapshot: ${activePoint[0]}` : `Latest (${activePoint[0]})`}
        </span>
        <span className="font-mono-num font-semibold text-emerald-400 text-sm">
          {formatCurrencyEUR(activePoint[1])}
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto overflow-visible">
        <defs>
          <linearGradient id="mvGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0.01" />
          </linearGradient>
        </defs>
        {yTicks.map((t, i) => (
          <g key={i}>
            <line x1={PAD.left} y1={t.y} x2={PAD.left + plotW} y2={t.y} stroke="rgba(255,255,255,0.06)" />
            <text x={PAD.left - 8} y={t.y + 3} textAnchor="end" className="fill-slate-500 text-[10px] font-mono-num">
              {t.val === 0 ? '€0' : formatCurrencyEUR(t.val)}
            </text>
          </g>
        ))}

        <path d={areaPath} fill="url(#mvGrad)" />
        <path d={linePath} fill="none" stroke="#10B981" strokeWidth="2.2" strokeLinejoin="round" />

        {history.map(([d, v], i) => {
          const cx = scaleX(i);
          const cy = scaleY(v);
          const isActive = hoverIdx === i;
          return (
            <g key={`${d}-${i}`}>
              <circle
                cx={cx}
                cy={cy}
                r={isActive ? 5 : 2.5}
                fill={isActive ? '#FFFFFF' : '#34D399'}
                stroke="#080A0D"
                strokeWidth="1.5"
              />
              <circle
                cx={cx}
                cy={cy}
                r={12}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
              />
            </g>
          );
        })}

        {/* First & Last X labels */}
        <text x={PAD.left} y={H - 6} textAnchor="start" className="fill-slate-500 text-[10px] font-mono-num">
          {history[0][0].slice(0, 7)}
        </text>
        <text x={PAD.left + plotW} y={H - 6} textAnchor="end" className="fill-slate-500 text-[10px] font-mono-num">
          {history[history.length - 1][0].slice(0, 7)}
        </text>
      </svg>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Multi-Season Points / Rank Trend Chart                                  */
/* -------------------------------------------------------------------------- */
interface SeasonTrendChartProps {
  seriesA: { label: string; color: string; rows: StandingRow[] };
  seriesB?: { label: string; color: string; rows: StandingRow[] };
  metric?: 'pts' | 'rank' | 'gd';
}

export function SeasonTrendChart({ seriesA, seriesB, metric = 'pts' }: SeasonTrendChartProps) {
  const allLabels = useMemo(() => {
    const map = new Map<number, string>();
    [...seriesA.rows, ...(seriesB?.rows || [])].forEach((r) => map.set(r.seasonId, r.seasonLabel));
    return [...map.entries()].sort((a, b) => a[0] - b[0]);
  }, [seriesA, seriesB]);

  if (!allLabels.length) {
    return (
      <div className="h-52 flex items-center justify-center text-xs text-slate-400">
        No multi-season history available.
      </div>
    );
  }

  const W = 620;
  const H = 220;
  const PAD = { top: 20, right: 20, bottom: 30, left: 44 };
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;

  const getValue = (r: StandingRow) => (metric === 'rank' ? (r.rank ?? 20) : metric === 'gd' ? r.gd : r.pts);
  const allVals = [...seriesA.rows, ...(seriesB?.rows || [])].map(getValue);
  const minVal = metric === 'rank' ? 1 : Math.min(0, ...allVals);
  const maxVal = metric === 'rank' ? Math.max(20, ...allVals) : Math.max(10, ...allVals);

  const scaleX = (idx: number) =>
    allLabels.length === 1 ? PAD.left + plotW / 2 : PAD.left + (idx / (allLabels.length - 1)) * plotW;

  const scaleY = (v: number) => {
    if (metric === 'rank') {
      return PAD.top + ((v - 1) / Math.max(1, maxVal - 1)) * plotH;
    }
    return PAD.top + plotH - ((v - minVal) / Math.max(1, maxVal - minVal)) * plotH;
  };

  const buildPoints = (rows: StandingRow[]) => {
    const bySeason = new Map(rows.map((r) => [r.seasonId, r]));
    return allLabels
      .map(([sid], idx) => {
        const row = bySeason.get(sid);
        if (!row) return null;
        return { idx, sid, label: row.seasonLabel, val: getValue(row), row };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  };

  const ptsA = buildPoints(seriesA.rows);
  const ptsB = seriesB ? buildPoints(seriesB.rows) : [];

  const toPath = (pts: typeof ptsA) =>
    pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${scaleX(p.idx).toFixed(1)} ${scaleY(p.val).toFixed(1)}`).join(' ');

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto overflow-visible">
      {[0, 0.5, 1].map((t, i) => {
        const y = PAD.top + t * plotH;
        const val =
          metric === 'rank'
            ? Math.round(1 + t * (maxVal - 1))
            : Math.round(maxVal - t * (maxVal - minVal));
        return (
          <g key={i}>
            <line x1={PAD.left} y1={y} x2={PAD.left + plotW} y2={y} stroke="rgba(255,255,255,0.06)" />
            <text x={PAD.left - 8} y={y + 3} textAnchor="end" className="fill-slate-500 text-[10px] font-mono-num">
              {metric === 'rank' ? `#${val}` : val}
            </text>
          </g>
        );
      })}

      {ptsA.length > 1 && <path d={toPath(ptsA)} fill="none" stroke={seriesA.color} strokeWidth="2.4" />}
      {ptsB.length > 1 && <path d={toPath(ptsB)} fill="none" stroke={seriesB!.color} strokeWidth="2.4" strokeDasharray="5 3" />}

      {ptsA.map((p) => (
        <g key={`a-${p.sid}`}>
          <circle cx={scaleX(p.idx)} cy={scaleY(p.val)} r={4} fill={seriesA.color} stroke="#080A0D" strokeWidth="1.5" />
          <title>{`${seriesA.label} ${p.label}: ${metric === 'rank' ? `#${p.val}` : p.val}`}</title>
        </g>
      ))}
      {ptsB.map((p) => (
        <g key={`b-${p.sid}`}>
          <circle cx={scaleX(p.idx)} cy={scaleY(p.val)} r={4} fill={seriesB!.color} stroke="#080A0D" strokeWidth="1.5" />
          <title>{`${seriesB!.label} ${p.label}: ${metric === 'rank' ? `#${p.val}` : p.val}`}</title>
        </g>
      ))}

      {allLabels.map(([sid, lbl], idx) => {
        if (allLabels.length > 8 && idx % 2 !== 0 && idx !== allLabels.length - 1) return null;
        return (
          <text
            key={sid}
            x={scaleX(idx)}
            y={H - 6}
            textAnchor="middle"
            className="fill-slate-500 text-[10px] font-mono-num"
          >
            {lbl}
          </text>
        );
      })}
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Data-Driven Tactical Pitch & Squad Chemistry Map                        */
/* -------------------------------------------------------------------------- */
interface TacticalPitchMapProps {
  squad: PlayerSummary[];
  clubDetails: Record<string, PlayerDetailData> | undefined;
  selectedPlayerId: string | null;
  onSelectPlayer: (playerId: string) => void;
}

// Exact positional coordinates mapped onto a 100x68 horizontal pitch (attacking right)
const ZONE_COORDS: Record<string, { x: number; y: number; label: string }> = {
  'Goalkeeper': { x: 8, y: 34, label: 'GK' },
  'Defender - Left-Back': { x: 24, y: 12, label: 'LB' },
  'Defender - Centre-Back': { x: 21, y: 34, label: 'CB' },
  'Defender - Right-Back': { x: 24, y: 56, label: 'RB' },
  'Midfield - Defensive Midfield': { x: 40, y: 34, label: 'DM' },
  'Midfield - Left Midfield': { x: 52, y: 12, label: 'LM' },
  'Midfield - Central Midfield': { x: 52, y: 34, label: 'CM' },
  'Midfield - Right Midfield': { x: 52, y: 56, label: 'RM' },
  'Midfield - Attacking Midfield': { x: 67, y: 34, label: 'AM' },
  'Attack - Left Winger': { x: 78, y: 13, label: 'LW' },
  'Attack - Right Winger': { x: 78, y: 55, label: 'RW' },
  'Attack - Second Striker': { x: 82, y: 34, label: 'SS' },
  'Attack - Centre-Forward': { x: 88, y: 34, label: 'CF' },
};

export function TacticalPitchMap({
  squad,
  clubDetails,
  selectedPlayerId,
  onSelectPlayer,
}: TacticalPitchMapProps) {
  // Select the most valuable representative player per positional slot (up to 11-13 key zones)
  // AND allow viewing multiple players offset cleanly around their real position zone
  const plottedPlayers = useMemo(() => {
    const byPos = new Map<string, PlayerSummary[]>();
    for (const p of squad) {
      const key = ZONE_COORDS[p.pos] ? p.pos : p.mainPos === 'Defender' ? 'Defender - Centre-Back' : p.mainPos === 'Midfield' ? 'Midfield - Central Midfield' : p.mainPos === 'Attack' ? 'Attack - Centre-Forward' : 'Goalkeeper';
      if (!byPos.has(key)) byPos.set(key, []);
      byPos.get(key)!.push(p);
    }

    const result: { player: PlayerSummary; x: number; y: number; code: string; isStarterRank: boolean }[] = [];
    for (const [posKey, list] of byPos.entries()) {
      const sorted = [...list].sort((a, b) => b.marketValue - a.marketValue);
      const base = ZONE_COORDS[posKey];
      // Show top 2 players per slot (starter + primary rotation) with clean label separation
      sorted.slice(0, 2).forEach((player, idx) => {
        const offsetY = sorted.length === 1 ? 0 : idx === 0 ? -5.0 : 5.2;
        const offsetX = sorted.length === 1 ? 0 : idx === 0 ? 1.8 : -2.6;
        result.push({
          player,
          x: Math.min(95, Math.max(5, base.x + offsetX)),
          y: Math.min(61, Math.max(7, base.y + offsetY)),
          code: shortPositionLabel(player.pos),
          isStarterRank: idx === 0,
        });
      });
    }
    return result;
  }, [squad]);

  const plottedMap = useMemo(() => new Map(plottedPlayers.map((p) => [p.player.id, p])), [plottedPlayers]);

  // Real intra-squad teammate chemistry links from player_teammates_played_with.csv
  const chemistryLinks = useMemo(() => {
    if (!clubDetails) return [];
    const links: { fromId: string; toId: string; jgp: number; ppg: number | null }[] = [];
    const seen = new Set<string>();

    for (const node of plottedPlayers) {
      const detail = clubDetails[node.player.id];
      if (!detail) continue;
      for (const tm of detail.teammates) {
        if (!tm.inSquad || tm.jgp <= 0) continue;
        if (!plottedMap.has(tm.id)) continue;
        const pairKey = [node.player.id, tm.id].sort().join('-');
        if (seen.has(pairKey)) continue;
        seen.add(pairKey);
        links.push({ fromId: node.player.id, toId: tm.id, jgp: tm.jgp, ppg: tm.ppg });
      }
    }
    return links.sort((a, b) => b.jgp - a.jgp).slice(0, 18);
  }, [clubDetails, plottedPlayers, plottedMap]);

  const activeId = selectedPlayerId || plottedPlayers[0]?.player.id || null;

  return (
    <div className="relative w-full overflow-hidden rounded-xl border border-white/[0.08] bg-[#0B120F]">
      <svg viewBox="0 0 104 72" className="w-full h-auto block select-none">
        {/* Subtle mowed turf stripes */}
        <defs>
          <pattern id="turfStripes" width="10" height="72" patternUnits="userSpaceOnUse">
            <rect width="5" height="72" fill="#0B1310" />
            <rect x="5" width="5" height="72" fill="#0D1612" />
          </pattern>
        </defs>
        <rect x="0" y="0" width="104" height="72" fill="url(#turfStripes)" />

        {/* Pitch Markings (scaled 100x68 shifted by +2,+2) */}
        <g transform="translate(2,2)" stroke="rgba(167, 243, 208, 0.22)" strokeWidth="0.35" fill="none">
          <rect x="0" y="0" width="100" height="68" />
          <line x1="50" y1="0" x2="50" y2="68" />
          <circle cx="50" cy="34" r="9.15" />
          <circle cx="50" cy="34" r="0.5" fill="rgba(167, 243, 208, 0.35)" />
          {/* Left penalty area */}
          <rect x="0" y="13.84" width="16.5" height="40.32" />
          <rect x="0" y="24.84" width="5.5" height="18.32" />
          <path d="M 16.5 26.6 A 9.15 9.15 0 0 1 16.5 41.4" />
          {/* Right penalty area */}
          <rect x="83.5" y="13.84" width="16.5" height="40.32" />
          <rect x="94.5" y="24.84" width="5.5" height="18.32" />
          <path d="M 83.5 26.6 A 9.15 9.15 0 0 0 83.5 41.4" />
        </g>

        {/* Real Joint Goal Participation / Teammate Chemistry Edges */}
        <g transform="translate(2,2)">
          {chemistryLinks.map((link) => {
            const a = plottedMap.get(link.fromId);
            const b = plottedMap.get(link.toId);
            if (!a || !b) return null;
            const highlighted = activeId === link.fromId || activeId === link.toId;
            const width = Math.min(1.1, 0.25 + link.jgp * 0.04);
            return (
              <line
                key={`${link.fromId}-${link.toId}`}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={highlighted ? '#34D399' : 'rgba(52, 211, 153, 0.22)'}
                strokeWidth={highlighted ? Math.max(0.55, width) : width}
                strokeOpacity={highlighted ? 0.9 : 0.65}
              >
                <title>
                  {`${a.player.cleanName} ↔ ${b.player.cleanName}: ${link.jgp} joint goal participations${link.ppg ? ` (${link.ppg.toFixed(2)} PPG together)` : ''}`}
                </title>
              </line>
            );
          })}

          {/* Plotted Squad Nodes */}
          {plottedPlayers.map(({ player, x, y, code, isStarterRank }) => {
            const isSelected = activeId === player.id;
            const r = isStarterRank ? 2.45 : 1.85;
            return (
              <g
                key={player.id}
                className="cursor-pointer"
                onClick={() => onSelectPlayer(player.id)}
              >
                <circle
                  cx={x}
                  cy={y}
                  r={r + (isSelected ? 0.5 : 0)}
                  fill={isSelected ? '#10B981' : isStarterRank ? '#131B24' : '#0E141B'}
                  stroke={isSelected ? '#ECFDF5' : isStarterRank ? '#34D399' : '#64748B'}
                  strokeWidth={isSelected ? 0.55 : 0.35}
                />
                <text
                  x={x}
                  y={y + 0.65}
                  textAnchor="middle"
                  className={`text-[1.7px] font-bold pointer-events-none ${isSelected ? 'fill-[#05120C]' : 'fill-white'}`}
                >
                  {code}
                </text>
                <text
                  x={x}
                  y={y + r + 2.2}
                  textAnchor="middle"
                  className={`text-[1.85px] font-medium pointer-events-none ${
                    isSelected ? 'fill-emerald-300' : 'fill-slate-300'
                  }`}
                >
                  {player.cleanName.split(' ').slice(-1)[0]}
                </text>
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. Multi-Player Scouting Percentile Radar Chart                            */
/* -------------------------------------------------------------------------- */
export interface RadarSeries {
  id: string;
  label: string;
  color: string;
  values: number[]; // 0-100 percentiles matching axes length
}

interface ScoutingRadarChartProps {
  axes: string[];
  series: RadarSeries[];
}

export function ScoutingRadarChart({ axes, series }: ScoutingRadarChartProps) {
  const size = 300;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 98;
  const levels = [25, 50, 75, 100];

  const pointAt = (axisIdx: number, pct: number) => {
    const angle = -Math.PI / 2 + (axisIdx * 2 * Math.PI) / axes.length;
    const r = (Math.max(0, Math.min(100, pct)) / 100) * radius;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  return (
    <div className="space-y-2">
      <svg viewBox={`0 0 ${size} ${size}`} className="w-full max-w-[320px] mx-auto h-auto overflow-visible select-none">
        {/* Concentric rings */}
        {levels.map((lvl) => {
          const pts = axes
            .map((_, i) => {
              const p = pointAt(i, lvl);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(' ');
          return (
            <polygon
              key={lvl}
              points={pts}
              fill="none"
              stroke={lvl === 100 ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.07)'}
              strokeWidth="1"
            />
          );
        })}

        {/* Axis spokes and labels */}
        {axes.map((label, i) => {
          const outer = pointAt(i, 100);
          const lblPos = pointAt(i, 120);
          const anchor =
            Math.abs(lblPos.x - cx) < 12 ? 'middle' : lblPos.x > cx ? 'start' : 'end';
          return (
            <g key={label}>
              <line x1={cx} y1={cy} x2={outer.x} y2={outer.y} stroke="rgba(255,255,255,0.09)" />
              <text
                x={lblPos.x}
                y={lblPos.y + 3}
                textAnchor={anchor}
                className="fill-slate-300 text-[10px] font-medium"
              >
                {label}
              </text>
            </g>
          );
        })}

        {/* Series polygons */}
        {series.map((s) => {
          const pts = s.values
            .map((v, i) => {
              const p = pointAt(i, v);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(' ');
          return (
            <g key={s.id}>
              <polygon
                points={pts}
                fill={s.color}
                fillOpacity={0.18}
                stroke={s.color}
                strokeWidth="2"
              />
              {s.values.map((v, i) => {
                const p = pointAt(i, v);
                return (
                  <circle key={i} cx={p.x} cy={p.y} r="3.2" fill={s.color} stroke="#080A0D" strokeWidth="1">
                    <title>{`${s.label} — ${axes[i]}: ${v}th percentile`}</title>
                  </circle>
                );
              })}
            </g>
          );
        })}
      </svg>

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-center gap-4 text-xs">
        {series.map((s) => (
          <div key={s.id} className="inline-flex items-center gap-1.5 text-slate-200">
            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: s.color }} />
            <span className="font-medium">{s.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
