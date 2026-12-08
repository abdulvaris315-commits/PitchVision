import { ArrowRight, Compass, Layers } from 'lucide-react';
import { PHOTOS, formatNumber } from '../utils/format';
import type { CoreDataset, NavSection } from '../types';

interface HeroSectionProps {
  meta: CoreDataset['meta'];
  onNavigate: (section: NavSection) => void;
}

export function HeroSection({ meta, onNavigate }: HeroSectionProps) {
  return (
    <section className="relative overflow-hidden border-b border-white/[0.07]">
      {/* Stadium Night Floodlight Background */}
      <div className="absolute inset-0">
        <img
          src={PHOTOS.heroStadium}
          alt="Football stadium illuminated under night floodlights"
          className="w-full h-full object-cover object-center scale-[1.02] opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#080A0D] via-[#080A0D]/85 to-[#080A0D]/45" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#080A0D] via-transparent to-[#080A0D]/60" />
      </div>

      <div className="relative max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 lg:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-end">
          {/* Editorial Copy */}
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2.5 px-3 py-1 rounded-full glass-panel text-[11px] font-medium tracking-wider uppercase text-emerald-300">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              Verified Multi-League Telemetry · 2015–2025/26
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-bold tracking-tight text-white leading-[1.06]">
              Beyond the Scoreline.
            </h1>

            <p className="text-base sm:text-lg text-slate-300 max-w-2xl leading-relaxed">
              Explore competition trajectories, squad valuations, injury availability, and teammate chemistry across twelve major leagues. Every metric on PITCHVISION is computed directly from verified club and player records.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                onClick={() => onNavigate('scouting')}
                className="px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#05120C] font-semibold text-sm transition-colors inline-flex items-center gap-2 cursor-pointer"
              >
                Scout {formatNumber(meta.totalPlayers)} Players
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => onNavigate('explorer')}
                className="px-5 py-2.5 rounded-lg glass-panel hover:bg-white/[0.09] text-slate-100 font-medium text-sm transition-colors inline-flex items-center gap-2 cursor-pointer"
              >
                <Compass className="w-4 h-4 text-emerald-400" />
                Data Explorer
              </button>
              <button
                onClick={() => onNavigate('tactical')}
                className="px-4 py-2.5 rounded-lg border border-white/[0.09] hover:border-white/20 text-slate-300 hover:text-white text-sm font-medium transition-colors inline-flex items-center gap-2 cursor-pointer"
              >
                <Layers className="w-4 h-4 text-slate-400" />
                Tactical Lab
              </button>
            </div>
          </div>

          {/* Broadcast Glass Telemetry Panel */}
          <div className="lg:col-span-5">
            <div className="glass-panel rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
                <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                  Reference Datalake Coverage
                </span>
                <span className="text-[11px] font-mono-num text-emerald-400">Transfermarkt Archive</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-4">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">Leagues Tracked</div>
                  <div className="font-mono-num text-2xl font-semibold text-white mt-0.5">12</div>
                </div>
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">Active Clubs</div>
                  <div className="font-mono-num text-2xl font-semibold text-white mt-0.5">
                    {formatNumber(meta.activeClubs)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">Player Profiles</div>
                  <div className="font-mono-num text-2xl font-semibold text-emerald-400 mt-0.5">
                    {formatNumber(meta.totalPlayers)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">Season Records</div>
                  <div className="font-mono-num text-2xl font-semibold text-white mt-0.5">
                    {formatNumber(meta.totalStandingsRows)}
                  </div>
                </div>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-400 border-t border-white/[0.07] pt-3">
                Includes standings, goal differentials, managers, market valuation curves, injury logs, national caps, and intra-squad teammate chemistry.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
