import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Compass,
  GitCompareArrows,
  Info,
  RotateCcw,
  Share2,
  Sliders,
} from 'lucide-react';
import type {
  Club,
  ClubDetailPayload,
  FormationSlot,
  PlayerSummary,
  SavedReport,
  StandingRow,
} from '../types';
import { ClubCrest, PlayerPortrait } from './EntityMedia';
import { SeasonTrendChart, TacticalPitchMap } from './Charts';
import { formatCurrencyEUR, PHOTOS, shortPositionLabel } from '../utils/format';

interface TacticalLabSectionProps {
  clubs: Club[];
  clubsById: Map<string, Club>;
  standings: StandingRow[];
  players: PlayerSummary[];
  initialClubAId: string;
  clubDetails: Record<string, ClubDetailPayload>;
  loadingClubIds: Set<string>;
  fetchClubDetail: (clubId: string) => Promise<ClubDetailPayload | null>;
  onInspectPlayer: (playerId: string) => void;
  onSaveReport: (report: {
    kind: SavedReport['kind'];
    title: string;
    summary: string;
    payload: Record<string, unknown>;
  }) => Promise<SavedReport | null>;
}

type FormationName = '4-3-3' | '4-2-3-1' | '3-5-2' | '4-4-2' | '3-4-3';

const FORMATION_TEMPLATES: Record<
  FormationName,
  { slotId: string; label: string; role: string; x: number; y: number; prefer: string[] }[]
> = {
  '4-3-3': [
    { slotId: 'gk', label: 'GK', role: 'Sweeper Keeper', x: 8, y: 34, prefer: ['GK'] },
    { slotId: 'lb', label: 'LB', role: 'Attacking Fullback', x: 24, y: 11, prefer: ['LB', 'LM'] },
    { slotId: 'lcb', label: 'LCB', role: 'Ball-Playing CB', x: 21, y: 26, prefer: ['CB'] },
    { slotId: 'rcb', label: 'RCB', role: 'Stopper CB', x: 21, y: 42, prefer: ['CB'] },
    { slotId: 'rb', label: 'RB', role: 'Inverted Fullback', x: 24, y: 57, prefer: ['RB', 'RM'] },
    { slotId: 'dm', label: 'DM', role: 'Deep-Lying Playmaker', x: 41, y: 34, prefer: ['DM', 'CM'] },
    { slotId: 'lcm', label: 'LCM', role: 'Box-to-Box Mid', x: 54, y: 20, prefer: ['CM', 'AM'] },
    { slotId: 'rcm', label: 'RCM', role: 'Mezzala / Creator', x: 54, y: 48, prefer: ['CM', 'AM'] },
    { slotId: 'lw', label: 'LW', role: 'Inside Forward', x: 77, y: 14, prefer: ['LW', 'LM', 'SS'] },
    { slotId: 'cf', label: 'CF', role: 'Complete Forward', x: 87, y: 34, prefer: ['CF', 'SS'] },
    { slotId: 'rw', label: 'RW', role: 'Inverted Winger', x: 77, y: 54, prefer: ['RW', 'RM', 'SS'] },
  ],
  '4-2-3-1': [
    { slotId: 'gk', label: 'GK', role: 'Sweeper Keeper', x: 8, y: 34, prefer: ['GK'] },
    { slotId: 'lb', label: 'LB', role: 'Overlapping LB', x: 24, y: 11, prefer: ['LB'] },
    { slotId: 'lcb', label: 'LCB', role: 'Ball-Playing CB', x: 21, y: 26, prefer: ['CB'] },
    { slotId: 'rcb', label: 'RCB', role: 'Cover CB', x: 21, y: 42, prefer: ['CB'] },
    { slotId: 'rb', label: 'RB', role: 'Tuck-In RB', x: 24, y: 57, prefer: ['RB'] },
    { slotId: 'ldm', label: 'LDM', role: 'Ball-Winning Mid', x: 41, y: 24, prefer: ['DM', 'CM'] },
    { slotId: 'rdm', label: 'RDM', role: 'Deep Playmaker', x: 41, y: 44, prefer: ['DM', 'CM'] },
    { slotId: 'lam', label: 'LW', role: 'Wide Playmaker', x: 66, y: 14, prefer: ['LW', 'LM'] },
    { slotId: 'cam', label: 'AM', role: 'Classic No. 10', x: 66, y: 34, prefer: ['AM', 'SS', 'CM'] },
    { slotId: 'ram', label: 'RW', role: 'Inside Forward', x: 66, y: 54, prefer: ['RW', 'RM'] },
    { slotId: 'cf', label: 'CF', role: 'Target Striker', x: 86, y: 34, prefer: ['CF', 'SS'] },
  ],
  '3-5-2': [
    { slotId: 'gk', label: 'GK', role: 'Shot Stopper', x: 8, y: 34, prefer: ['GK'] },
    { slotId: 'lcb', label: 'LCB', role: 'Wide CB', x: 22, y: 18, prefer: ['CB', 'LB'] },
    { slotId: 'ccb', label: 'CCB', role: 'Libero / Central CB', x: 20, y: 34, prefer: ['CB'] },
    { slotId: 'rcb', label: 'RCB', role: 'Wide CB', x: 22, y: 50, prefer: ['CB', 'RB'] },
    { slotId: 'lwb', label: 'LWB', role: 'Wingback', x: 48, y: 9, prefer: ['LB', 'LM', 'LW'] },
    { slotId: 'dm', label: 'DM', role: 'Anchor', x: 42, y: 34, prefer: ['DM', 'CM'] },
    { slotId: 'lcm', label: 'LCM', role: 'Box-to-Box', x: 56, y: 22, prefer: ['CM', 'AM'] },
    { slotId: 'rcm', label: 'RCM', role: 'Advanced 8', x: 56, y: 46, prefer: ['CM', 'AM'] },
    { slotId: 'rwb', label: 'RWB', role: 'Wingback', x: 48, y: 59, prefer: ['RB', 'RM', 'RW'] },
    { slotId: 'lst', label: 'LST', role: 'Shadow Striker', x: 83, y: 25, prefer: ['CF', 'SS', 'LW'] },
    { slotId: 'rst', label: 'RST', role: 'Poacher', x: 83, y: 43, prefer: ['CF', 'SS', 'RW'] },
  ],
  '4-4-2': [
    { slotId: 'gk', label: 'GK', role: 'Goalkeeper', x: 8, y: 34, prefer: ['GK'] },
    { slotId: 'lb', label: 'LB', role: 'Fullback', x: 24, y: 11, prefer: ['LB'] },
    { slotId: 'lcb', label: 'LCB', role: 'Centre-Back', x: 21, y: 26, prefer: ['CB'] },
    { slotId: 'rcb', label: 'RCB', role: 'Centre-Back', x: 21, y: 42, prefer: ['CB'] },
    { slotId: 'rb', label: 'RB', role: 'Fullback', x: 24, y: 57, prefer: ['RB'] },
    { slotId: 'lm', label: 'LM', role: 'Wide Midfielder', x: 52, y: 12, prefer: ['LM', 'LW'] },
    { slotId: 'lcm', label: 'LCM', role: 'Central Mid', x: 48, y: 27, prefer: ['CM', 'DM'] },
    { slotId: 'rcm', label: 'RCM', role: 'Central Mid', x: 48, y: 41, prefer: ['CM', 'AM'] },
    { slotId: 'rm', label: 'RM', role: 'Wide Midfielder', x: 52, y: 56, prefer: ['RM', 'RW'] },
    { slotId: 'lst', label: 'LST', role: 'Second Striker', x: 82, y: 25, prefer: ['SS', 'CF'] },
    { slotId: 'rst', label: 'RST', role: 'Centre-Forward', x: 84, y: 43, prefer: ['CF'] },
  ],
  '3-4-3': [
    { slotId: 'gk', label: 'GK', role: 'Sweeper Keeper', x: 8, y: 34, prefer: ['GK'] },
    { slotId: 'lcb', label: 'LCB', role: 'Wide CB', x: 22, y: 18, prefer: ['CB', 'LB'] },
    { slotId: 'ccb', label: 'CCB', role: 'Central CB', x: 20, y: 34, prefer: ['CB'] },
    { slotId: 'rcb', label: 'RCB', role: 'Wide CB', x: 22, y: 50, prefer: ['CB', 'RB'] },
    { slotId: 'lwb', label: 'LWB', role: 'Wingback', x: 49, y: 10, prefer: ['LB', 'LM'] },
    { slotId: 'lcm', label: 'LCM', role: 'Double Pivot', x: 46, y: 26, prefer: ['DM', 'CM'] },
    { slotId: 'rcm', label: 'RCM', role: 'Double Pivot', x: 46, y: 42, prefer: ['CM', 'DM'] },
    { slotId: 'rwb', label: 'RWB', role: 'Wingback', x: 49, y: 58, prefer: ['RB', 'RM'] },
    { slotId: 'lw', label: 'LW', role: 'Inside Forward', x: 77, y: 14, prefer: ['LW', 'AM'] },
    { slotId: 'cf', label: 'CF', role: 'Centre-Forward', x: 86, y: 34, prefer: ['CF', 'SS'] },
    { slotId: 'rw', label: 'RW', role: 'Inside Forward', x: 77, y: 54, prefer: ['RW', 'AM'] },
  ],
};

const TACTICAL_ROLES = [
  'Sweeper Keeper',
  'Shot Stopper',
  'Ball-Playing CB',
  'Stopper CB',
  'Attacking Fullback',
  'Inverted Fullback',
  'Wingback',
  'Deep-Lying Playmaker',
  'Ball-Winning Mid',
  'Box-to-Box Mid',
  'Classic No. 10',
  'Inside Forward',
  'Wide Playmaker',
  'Complete Forward',
  'Target Striker',
];

function autoAssignSquad(formation: FormationName, squad: PlayerSummary[]): FormationSlot[] {
  const tpl = FORMATION_TEMPLATES[formation];
  const used = new Set<string>();
  const sorted = [...squad].sort((a, b) => b.marketValue - a.marketValue);

  return tpl.map((slot) => {
    let pick = sorted.find((p) => !used.has(p.id) && slot.prefer.includes(shortPositionLabel(p.pos)));
    if (!pick) {
      pick = sorted.find((p) => !used.has(p.id));
    }
    if (pick) used.add(pick.id);
    return {
      slotId: slot.slotId,
      label: slot.label,
      role: slot.role,
      x: slot.x,
      y: slot.y,
      playerId: pick?.id || null,
    };
  });
}

function summarizeXi(slots: FormationSlot[], playersById: Map<string, PlayerSummary>) {
  const list = slots.map((s) => (s.playerId ? playersById.get(s.playerId) : undefined)).filter((p): p is PlayerSummary => Boolean(p));
  const value = list.reduce((s, p) => s + p.marketValue, 0);
  const ages = list.map((p) => p.age).filter((a): a is number => a !== null);
  const avgAge = ages.length ? Number((ages.reduce((a, b) => a + b, 0) / ages.length).toFixed(1)) : 0;
  const caps = list.reduce((s, p) => s + p.intlCaps, 0);
  const days = list.reduce((s, p) => s + p.daysMissed, 0);
  const left = list.filter((p) => p.foot === 'left').length;
  const right = list.filter((p) => p.foot === 'right').length;
  const both = list.filter((p) => p.foot === 'both').length;
  return { count: list.length, value, avgAge, caps, days, left, right, both };
}

export function TacticalLabSection({
  clubs,
  clubsById,
  standings,
  players,
  initialClubAId,
  clubDetails,
  loadingClubIds,
  fetchClubDetail,
  onInspectPlayer,
  onSaveReport,
}: TacticalLabSectionProps) {
  const [subTab, setSubTab] = useState<'builder' | 'recorded'>('builder');

  const activeClubs = useMemo(
    () => clubs.filter((c) => c.isActiveTarget).sort((a, b) => b.totalMarketValue - a.totalMarketValue),
    [clubs]
  );
  const playersById = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);

  /* ---------------- Tab A: Interactive Formation Builder State ---------------- */
  const [builderClubId, setBuilderClubId] = useState<string>(initialClubAId || activeClubs[0]?.id || '');
  const [formationA, setFormationA] = useState<FormationName>('4-3-3');
  const [slotsA, setSlotsA] = useState<FormationSlot[]>([]);
  const [selectedSlotId, setSelectedSlotId] = useState<string>('cf');

  const [compareClubId, setCompareClubId] = useState<string>(activeClubs[1]?.id || activeClubs[0]?.id || '');
  const [formationB, setFormationB] = useState<FormationName>('4-2-3-1');

  const [dragSlotId, setDragSlotId] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  const builderClub = clubsById.get(builderClubId) || activeClubs[0];
  const compareClub = clubsById.get(compareClubId) || activeClubs[1] || activeClubs[0];

  const builderSquad = useMemo(
    () => players.filter((p) => p.clubId === builderClub?.id).sort((a, b) => b.marketValue - a.marketValue),
    [players, builderClub]
  );
  const compareSquad = useMemo(
    () => players.filter((p) => p.clubId === compareClub?.id).sort((a, b) => b.marketValue - a.marketValue),
    [players, compareClub]
  );

  // Initialize or reset Setup A when club or formation changes
  useEffect(() => {
    if (builderSquad.length) {
      setSlotsA(autoAssignSquad(formationA, builderSquad));
    }
  }, [builderClub?.id, formationA, builderSquad]);

  const slotsB = useMemo(() => autoAssignSquad(formationB, compareSquad), [formationB, compareSquad]);

  const summaryA = useMemo(() => summarizeXi(slotsA, playersById), [slotsA, playersById]);
  const summaryB = useMemo(() => summarizeXi(slotsB, playersById), [slotsB, playersById]);

  const activeSlot = slotsA.find((s) => s.slotId === selectedSlotId) || slotsA[0] || null;
  const activeSlotPlayer = activeSlot?.playerId ? playersById.get(activeSlot.playerId) || null : null;

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragSlotId || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const rawX = ((e.clientX - rect.left) / rect.width) * 104 - 2;
    const rawY = ((e.clientY - rect.top) / rect.height) * 72 - 2;
    const clampedX = Math.min(96, Math.max(4, Number(rawX.toFixed(1))));
    const clampedY = Math.min(64, Math.max(4, Number(rawY.toFixed(1))));
    setSlotsA((prev) =>
      prev.map((s) => (s.slotId === dragSlotId ? { ...s, x: clampedX, y: clampedY } : s))
    );
  };

  const handleSaveFormation = async () => {
    if (!builderClub) return;
    const saved = await onSaveReport({
      kind: 'formation_setup',
      title: `${builderClub.cleanName} Tactical Setup (${formationA})`,
      summary: `User-created ${formationA} setup · XI Value ${formatCurrencyEUR(summaryA.value)} · Avg Age ${summaryA.avgAge}y · ${summaryA.caps} combined intl caps.`,
      payload: {
        clubId: builderClub.id,
        formation: formationA,
        slots: slotsA,
        compareClubId: compareClub?.id || null,
        compareFormation: formationB,
      },
    });
    if (saved) {
      setSaveMsg(`Saved setup #${saved.id} to My Analysis`);
      setTimeout(() => setSaveMsg(null), 4000);
    }
  };

  /* ---------------- Tab B: Recorded Positional Map & Comparison ---------------- */
  const [clubAId, setClubAId] = useState<string>(initialClubAId || activeClubs[0]?.id || '');
  const [clubBId, setClubBId] = useState<string>(activeClubs[1]?.id || activeClubs[0]?.id || '');
  const [trendMetric, setTrendMetric] = useState<'pts' | 'rank' | 'gd'>('pts');
  const [tacticalClubId, setTacticalClubId] = useState<string>(initialClubAId || activeClubs[0]?.id || '');
  const [pitchPlayerId, setPitchPlayerId] = useState<string | null>(null);

  useEffect(() => {
    if (subTab === 'recorded' && tacticalClubId) {
      fetchClubDetail(tacticalClubId);
    }
  }, [subTab, tacticalClubId, fetchClubDetail]);

  const clubA = clubsById.get(clubAId) || activeClubs[0];
  const clubB = clubsById.get(clubBId) || activeClubs[1] || activeClubs[0];
  const tacticalClub = clubsById.get(tacticalClubId) || activeClubs[0];

  const clubAHistory = useMemo(
    () => standings.filter((s) => s.clubId === clubA?.id).sort((a, b) => b.seasonId - a.seasonId),
    [standings, clubA]
  );
  const clubBHistory = useMemo(
    () => standings.filter((s) => s.clubId === clubB?.id).sort((a, b) => b.seasonId - a.seasonId),
    [standings, clubB]
  );

  const tacticalSquad = useMemo(
    () => players.filter((p) => p.clubId === tacticalClub?.id).sort((a, b) => b.marketValue - a.marketValue),
    [players, tacticalClub]
  );
  const tacticalDetails = tacticalClub ? clubDetails[tacticalClub.id]?.players : undefined;
  const isTacticalLoading = tacticalClub ? loadingClubIds.has(tacticalClub.id) && !tacticalDetails : false;

  const activePitchPlayer = useMemo(() => {
    if (pitchPlayerId) {
      const found = tacticalSquad.find((p) => p.id === pitchPlayerId);
      if (found) return found;
    }
    return tacticalSquad[0] || null;
  }, [tacticalSquad, pitchPlayerId]);

  const activePitchTeammates = useMemo(() => {
    if (!activePitchPlayer || !tacticalDetails) return { list: [], isCareerFallback: false };
    const detail = tacticalDetails[activePitchPlayer.id];
    if (!detail) return { list: [], isCareerFallback: false };
    const squadOnly = detail.teammates.filter((t) => t.inSquad);
    if (squadOnly.length > 0) return { list: squadOnly.slice(0, 6), isCareerFallback: false };
    return { list: detail.teammates.slice(0, 6), isCareerFallback: true };
  }, [activePitchPlayer, tacticalDetails]);

  if (!builderClub || !clubA || !clubB || !tacticalClub) return null;

  return (
    <div className="space-y-8">
      {/* Sub-Navigation Toggle */}
      <div className="data-surface-elevated rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-[11px] uppercase tracking-wider text-emerald-400 font-semibold">
            Tactical Lab &amp; Club Comparison
          </div>
          <h2 className="font-display text-2xl font-bold text-white tracking-tight mt-0.5">
            {subTab === 'builder' ? 'Interactive Formation Builder' : 'Positional Squad Map & Club Comparison'}
          </h2>
        </div>

        <div className="flex items-center gap-1 bg-[#090C10] border border-white/10 rounded-lg p-1 text-xs self-start">
          <button
            onClick={() => setSubTab('builder')}
            className={`px-3.5 py-2 rounded-md font-medium inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === 'builder' ? 'bg-emerald-500/20 text-emerald-300' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            Formation Builder
          </button>
          <button
            onClick={() => setSubTab('recorded')}
            className={`px-3.5 py-2 rounded-md font-medium inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === 'recorded' ? 'bg-emerald-500/20 text-emerald-300' : 'text-slate-400 hover:text-white'
            }`}
          >
            <GitCompareArrows className="w-3.5 h-3.5" />
            Club Comparison &amp; Recorded Map
          </button>
        </div>
      </div>

      {subTab === 'builder' ? (
        <div className="space-y-6">
          {/* Distinction Banner + Controls */}
          <div className="data-surface rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[11px] font-medium">
                <Info className="w-3.5 h-3.5" />
                User-Created Tactical Setup · Drag players on the pitch to customize positions &amp; roles (not recorded match tracking)
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setSlotsA(autoAssignSquad(formationA, builderSquad))}
                  className="px-3 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-xs text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Shape
                </button>
                <button
                  onClick={handleSaveFormation}
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#05120C] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {saveMsg ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
                  {saveMsg || 'Save & Share Setup'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <label className="text-[11px] uppercase tracking-wider text-slate-400 flex flex-col gap-1">
                Primary Club XI
                <select
                  value={builderClub.id}
                  onChange={(e) => setBuilderClubId(e.target.value)}
                  className="bg-[#090C10] border border-emerald-500/40 rounded-lg px-3 py-2 text-xs text-white"
                >
                  {activeClubs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.cleanName}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-[11px] uppercase tracking-wider text-slate-400 flex flex-col gap-1">
                Formation Shape
                <select
                  value={formationA}
                  onChange={(e) => setFormationA(e.target.value as FormationName)}
                  className="bg-[#090C10] border border-white/10 rounded-lg px-3 py-2 text-xs font-mono-num text-white"
                >
                  {(Object.keys(FORMATION_TEMPLATES) as FormationName[]).map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-[11px] uppercase tracking-wider text-slate-400 flex flex-col gap-1">
                Compare vs. Club XI
                <select
                  value={compareClub.id}
                  onChange={(e) => setCompareClubId(e.target.value)}
                  className="bg-[#090C10] border border-sky-500/40 rounded-lg px-3 py-2 text-xs text-white"
                >
                  {activeClubs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.cleanName}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-[11px] uppercase tracking-wider text-slate-400 flex flex-col gap-1">
                Compare Formation
                <select
                  value={formationB}
                  onChange={(e) => setFormationB(e.target.value as FormationName)}
                  className="bg-[#090C10] border border-white/10 rounded-lg px-3 py-2 text-xs font-mono-num text-white"
                >
                  {(Object.keys(FORMATION_TEMPLATES) as FormationName[]).map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Draggable Pitch (8 cols) */}
            <div className="xl:col-span-8 relative rounded-xl overflow-hidden border border-white/[0.08] bg-[#0B120F]">
              <svg
                ref={svgRef}
                viewBox="0 0 104 72"
                onPointerMove={handlePointerMove}
                onPointerUp={() => setDragSlotId(null)}
                onPointerLeave={() => setDragSlotId(null)}
                className="w-full h-auto block select-none touch-none"
              >
                <defs>
                  <pattern id="builderTurf" width="10" height="72" patternUnits="userSpaceOnUse">
                    <rect width="5" height="72" fill="#0B1310" />
                    <rect x="5" width="5" height="72" fill="#0D1612" />
                  </pattern>
                </defs>
                <rect x="0" y="0" width="104" height="72" fill="url(#builderTurf)" />
                <g transform="translate(2,2)" stroke="rgba(167, 243, 208, 0.24)" strokeWidth="0.35" fill="none">
                  <rect x="0" y="0" width="100" height="68" />
                  <line x1="50" y1="0" x2="50" y2="68" />
                  <circle cx="50" cy="34" r="9.15" />
                  <rect x="0" y="13.84" width="16.5" height="40.32" />
                  <rect x="0" y="24.84" width="5.5" height="18.32" />
                  <rect x="83.5" y="13.84" width="16.5" height="40.32" />
                  <rect x="94.5" y="24.84" width="5.5" height="18.32" />
                </g>

                <g transform="translate(2,2)">
                  {slotsA.map((slot) => {
                    const p = slot.playerId ? playersById.get(slot.playerId) : null;
                    const isSelected = activeSlot?.slotId === slot.slotId;
                    const isDragging = dragSlotId === slot.slotId;
                    return (
                      <g
                        key={slot.slotId}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setSelectedSlotId(slot.slotId);
                          setDragSlotId(slot.slotId);
                        }}
                        className="cursor-grab active:cursor-grabbing"
                      >
                        <circle
                          cx={slot.x}
                          cy={slot.y}
                          r={isSelected || isDragging ? 3.2 : 2.7}
                          fill={isSelected ? '#10B981' : '#131B24'}
                          stroke={isSelected ? '#ECFDF5' : '#34D399'}
                          strokeWidth={isSelected ? 0.6 : 0.4}
                        />
                        <text
                          x={slot.x}
                          y={slot.y + 0.7}
                          textAnchor="middle"
                          className={`text-[1.8px] font-bold pointer-events-none ${
                            isSelected ? 'fill-[#05120C]' : 'fill-white'
                          }`}
                        >
                          {slot.label}
                        </text>
                        <text
                          x={slot.x}
                          y={slot.y + 5.2}
                          textAnchor="middle"
                          className={`text-[1.9px] font-medium pointer-events-none ${
                            isSelected ? 'fill-emerald-300' : 'fill-slate-200'
                          }`}
                        >
                          {p ? p.cleanName.split(' ').slice(-1)[0] : 'Unassigned'}
                        </text>
                      </g>
                    );
                  })}
                </g>
              </svg>
            </div>

            {/* Slot Editor + Setup A vs Setup B Comparison (4 cols) */}
            <div className="xl:col-span-4 space-y-5">
              {activeSlot && (
                <div className="data-surface rounded-xl p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-white/[0.07] pb-3">
                    <span className="text-xs uppercase tracking-wider text-emerald-400 font-semibold">
                      Slot: {activeSlot.label}
                    </span>
                    <span className="font-mono-num text-[11px] text-slate-400">
                      ({activeSlot.x}, {activeSlot.y})
                    </span>
                  </div>

                  {activeSlotPlayer && (
                    <div className="flex items-center gap-3">
                      <PlayerPortrait src={activeSlotPlayer.img} name={activeSlotPlayer.cleanName} size="md" />
                      <div className="min-w-0">
                        <div className="font-display font-semibold text-white truncate">
                          {activeSlotPlayer.cleanName}
                        </div>
                        <div className="text-xs text-slate-400">
                          {shortPositionLabel(activeSlotPlayer.pos)} · {formatCurrencyEUR(activeSlotPlayer.marketValue)}
                        </div>
                      </div>
                    </div>
                  )}

                  <label className="block text-[11px] uppercase tracking-wider text-slate-400">
                    Assign Player ({builderClub.cleanName})
                    <select
                      value={activeSlot.playerId || ''}
                      onChange={(e) => {
                        const pid = e.target.value || null;
                        setSlotsA((prev) =>
                          prev.map((s) => (s.slotId === activeSlot.slotId ? { ...s, playerId: pid } : s))
                        );
                      }}
                      className="mt-1 w-full bg-[#090C10] border border-white/10 rounded-lg px-3 py-2 text-xs text-white"
                    >
                      {builderSquad.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.cleanName} ({shortPositionLabel(p.pos)} · {formatCurrencyEUR(p.marketValue)})
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block text-[11px] uppercase tracking-wider text-slate-400">
                    Tactical Role
                    <select
                      value={activeSlot.role}
                      onChange={(e) => {
                        const role = e.target.value;
                        setSlotsA((prev) =>
                          prev.map((s) => (s.slotId === activeSlot.slotId ? { ...s, role } : s))
                        );
                      }}
                      className="mt-1 w-full bg-[#090C10] border border-white/10 rounded-lg px-3 py-2 text-xs text-white"
                    >
                      {TACTICAL_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}

              {/* XI Setup A vs Setup B Comparison */}
              <div className="data-surface rounded-xl p-5 space-y-3">
                <div className="text-xs uppercase tracking-wider text-slate-400 font-semibold border-b border-white/[0.07] pb-2.5">
                  Tactical XI Comparison
                </div>
                <div className="flex items-center justify-between text-xs font-medium">
                  <span className="text-emerald-400">{builderClub.cleanName} ({formationA})</span>
                  <span className="text-sky-400">{compareClub.cleanName} ({formationB})</span>
                </div>
                <div className="space-y-2 text-xs">
                  {[
                    { label: 'XI Valuation', a: formatCurrencyEUR(summaryA.value), b: formatCurrencyEUR(summaryB.value) },
                    { label: 'Avg XI Age', a: `${summaryA.avgAge}y`, b: `${summaryB.avgAge}y` },
                    { label: 'Combined Intl Caps', a: `${summaryA.caps}`, b: `${summaryB.caps}` },
                    { label: 'Left / Right Foot', a: `${summaryA.left}L / ${summaryA.right}R`, b: `${summaryB.left}L / ${summaryB.right}R` },
                    { label: 'Injury Risk (Days)', a: `${summaryA.days}d`, b: `${summaryB.days}d` },
                  ].map((row) => (
                    <div key={row.label} className="flex items-center justify-between py-1 border-b border-white/[0.04]">
                      <span className="font-mono-num text-white">{row.a}</span>
                      <span className="text-slate-400 text-[11px]">{row.label}</span>
                      <span className="font-mono-num text-slate-200">{row.b}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* TAB B: Recorded Positional Map & Multi-Season Club Comparison */
        <div className="space-y-10">
          <section className="space-y-5">
            <div className="relative rounded-xl overflow-hidden border border-white/[0.08] p-5 sm:p-6">
              <img
                src={PHOTOS.pitchGrass}
                alt="Football pitch markings"
                className="absolute inset-0 w-full h-full object-cover opacity-20"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#090C10] via-[#090C10]/90 to-[#090C10]/75" />
              <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <Compass className="w-5 h-5 text-emerald-400" />
                  <div>
                    <h3 className="font-display text-lg font-bold text-white">
                      Recorded Positional Depth &amp; Career Chemistry
                    </h3>
                    <p className="text-xs text-slate-300">
                      Mapped strictly from Transfermarkt positional assignments and recorded teammate co-appearances
                    </p>
                  </div>
                </div>
                <select
                  value={tacticalClub.id}
                  onChange={(e) => {
                    setTacticalClubId(e.target.value);
                    setPitchPlayerId(null);
                  }}
                  className="bg-[#090C10]/90 border border-white/15 rounded-lg px-3.5 py-2 text-xs text-white"
                >
                  {activeClubs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.cleanName} ({c.competitionName})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              <div className="xl:col-span-8">
                <TacticalPitchMap
                  squad={tacticalSquad}
                  clubDetails={tacticalDetails}
                  selectedPlayerId={activePitchPlayer?.id || null}
                  onSelectPlayer={(pid) => setPitchPlayerId(pid)}
                />
              </div>

              <div className="xl:col-span-4 data-surface rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-white/[0.07] pb-3">
                  <span className="text-xs uppercase tracking-wider text-slate-400 font-medium">
                    Pitch Zone Inspector
                  </span>
                  <ClubCrest src={tacticalClub.logo} name={tacticalClub.cleanName} size="xs" />
                </div>
                {activePitchPlayer && (
                  <div className="space-y-4">
                    <div className="flex items-center gap-3">
                      <PlayerPortrait src={activePitchPlayer.img} name={activePitchPlayer.cleanName} size="lg" />
                      <div className="min-w-0">
                        <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[11px] font-mono-num">
                          {shortPositionLabel(activePitchPlayer.pos)}
                        </span>
                        <h4 className="font-display font-bold text-lg text-white truncate mt-1">
                          {activePitchPlayer.cleanName}
                        </h4>
                        <div className="font-mono-num text-xs text-emerald-400">
                          {formatCurrencyEUR(activePitchPlayer.marketValue)}
                        </div>
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] uppercase tracking-wider text-slate-400 font-medium mb-2">
                        {activePitchTeammates.isCareerFallback
                          ? 'Top Career Teammate Chemistry'
                          : 'Intra-Squad Chemistry Links'}
                      </div>
                      {isTacticalLoading ? (
                        <div className="text-xs text-slate-400 py-2">Loading chemistry...</div>
                      ) : activePitchTeammates.list.length ? (
                        <div className="divide-y divide-white/[0.06]">
                          {activePitchTeammates.list.map((tm) => (
                            <div key={tm.id} className="py-2 flex items-center justify-between text-xs">
                              <span className="text-slate-200 truncate">{tm.name}</span>
                              <span className="font-mono-num text-emerald-400 shrink-0">
                                {tm.jgp} JGP · {tm.ppg !== null ? `${tm.ppg.toFixed(2)} PPG` : '—'}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-xs text-slate-400">No teammate links recorded.</div>
                      )}
                    </div>

                    <button
                      onClick={() => onInspectPlayer(activePitchPlayer.id)}
                      className="w-full py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-semibold cursor-pointer"
                    >
                      Open in Scouting Centre
                    </button>
                  </div>
                )}
              </div>
            </div>
          </section>

          <section className="data-surface rounded-xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-white">10-Season Club Comparison</h3>
                <p className="text-xs text-slate-400">Overlay two clubs across 2015–2025/26 seasons</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={clubA.id}
                  onChange={(e) => setClubAId(e.target.value)}
                  className="bg-[#090C10] border border-emerald-500/40 rounded-lg px-3 py-1.5 text-xs text-white"
                >
                  {activeClubs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.cleanName}
                    </option>
                  ))}
                </select>
                <span className="text-xs text-slate-500">vs</span>
                <select
                  value={clubB.id}
                  onChange={(e) => setClubBId(e.target.value)}
                  className="bg-[#090C10] border border-sky-500/40 rounded-lg px-3 py-1.5 text-xs text-white"
                >
                  {activeClubs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.cleanName}
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-1 bg-white/[0.03] border border-white/[0.07] rounded-lg p-1 text-xs">
                  {(['pts', 'rank', 'gd'] as const).map((m) => (
                    <button
                      key={m}
                      onClick={() => setTrendMetric(m)}
                      className={`px-2 py-0.5 rounded cursor-pointer ${
                        trendMetric === m ? 'bg-emerald-500/20 text-emerald-300' : 'text-slate-400'
                      }`}
                    >
                      {m.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <SeasonTrendChart
              seriesA={{ label: clubA.cleanName, color: '#10B981', rows: clubAHistory }}
              seriesB={{ label: clubB.cleanName, color: '#38BDF8', rows: clubBHistory }}
              metric={trendMetric}
            />
          </section>
        </div>
      )}
    </div>
  );
}
