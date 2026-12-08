import { useState } from 'react';
import {
  Menu,
  X,
  BarChart3,
  Shield,
  Trophy,
  Search,
  Radar,
  Sliders,
  FileText,
  Code2,
  Compass,
} from 'lucide-react';
import type { NavSection } from '../types';

interface NavbarProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  onOpenSearch: () => void;
  shortlistCount: number;
  reportsCount: number;
  liveCount: number;
  sseStatus: 'connecting' | 'connected' | 'offline';
}

const NAV_ITEMS: { id: NavSection; label: string; icon: typeof Trophy }[] = [
  { id: 'overview', label: 'Overview', icon: BarChart3 },
  { id: 'matches', label: 'Matches', icon: Trophy },
  { id: 'teams', label: 'Teams', icon: Shield },
  { id: 'scouting', label: 'Scouting', icon: Radar },
  { id: 'explorer', label: 'Explorer', icon: Compass },
  { id: 'tactical', label: 'Tactical Lab', icon: Sliders },
  { id: 'reports', label: 'My Analysis', icon: FileText },
  { id: 'api', label: 'API', icon: Code2 },
];

export function Navbar({
  activeSection,
  onNavigate,
  onOpenSearch,
  shortlistCount,
  reportsCount,
  liveCount,
  sseStatus,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSelect = (id: NavSection) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-50 glass-nav print:hidden">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
        {/* Brand Identity */}
        <button
          onClick={() => handleSelect('overview')}
          className="flex items-center gap-2.5 group focus:outline-none text-left shrink-0 cursor-pointer"
        >
          <div className="w-8 h-8 rounded-md bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center">
            <svg viewBox="0 0 24 24" className="w-4 h-4 text-emerald-400" fill="none" stroke="currentColor" strokeWidth="1.8">
              <rect x="3" y="4" width="18" height="16" rx="1.5" />
              <line x1="12" y1="4" x2="12" y2="20" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          </div>
          <div>
            <div className="font-display font-bold tracking-[0.14em] text-sm text-white">
              PITCH<span className="text-emerald-400">VISION</span>
            </div>
            <div className="text-[9px] tracking-wider uppercase text-slate-400 hidden xl:block">
              Intelligence Platform
            </div>
          </div>
        </button>

        {/* Desktop Nav */}
        <nav className="hidden lg:flex items-center gap-0.5 bg-white/[0.03] border border-white/[0.06] rounded-lg p-1 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            const badge =
              item.id === 'matches' && liveCount > 0
                ? liveCount
                : item.id === 'scouting' && shortlistCount > 0
                  ? shortlistCount
                  : item.id === 'reports' && reportsCount > 0
                    ? reportsCount
                    : null;
            return (
              <button
                key={item.id}
                onClick={() => handleSelect(item.id)}
                className={`px-2.5 xl:px-3 py-1.5 rounded-md text-xs font-medium tracking-wide transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04] border border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
                {badge !== null && (
                  <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-mono-num">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <div
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/[0.03] border border-white/[0.07] text-[11px] font-mono-num"
            title={`Real-time SSE stream: ${sseStatus}`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                sseStatus === 'connected'
                  ? 'bg-emerald-400'
                  : sseStatus === 'connecting'
                    ? 'bg-amber-400 animate-pulse'
                    : 'bg-rose-400'
              }`}
            />
            <span className="text-slate-300">
              {sseStatus === 'connected' ? (liveCount > 0 ? `${liveCount} LIVE` : 'LIVE READY') : sseStatus.toUpperCase()}
            </span>
          </div>

          <button
            onClick={onOpenSearch}
            className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs text-slate-300 transition-colors cursor-pointer"
            title="Search clubs and players"
          >
            <Search className="w-3.5 h-3.5 text-slate-400" />
            <span className="hidden sm:inline">Search</span>
            <kbd className="hidden xl:inline-block px-1.5 py-0.5 text-[10px] font-mono-num text-slate-400 bg-black/40 rounded border border-white/10">
              /
            </kbd>
          </button>

          <button
            onClick={() => setMobileOpen((v) => !v)}
            className="lg:hidden p-2 rounded-md bg-white/[0.04] border border-white/[0.08] text-slate-300 hover:text-white"
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile / Tablet Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-white/[0.08] bg-[#0B0E13]/95 backdrop-blur-xl px-4 py-3 grid grid-cols-2 gap-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleSelect(item.id)}
                className={`px-3 py-2.5 rounded-md text-xs font-medium flex items-center gap-2.5 ${
                  isActive
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : 'text-slate-300 hover:bg-white/[0.04] border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </button>
            );
          })}
        </div>
      )}
    </header>
  );
}
