import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { Club, PlayerSummary } from '../types';
import { ClubCrest, PlayerPortrait } from './EntityMedia';
import { formatCurrencyEUR, shortPositionLabel } from '../utils/format';

interface SearchModalProps {
  open: boolean;
  onClose: () => void;
  clubs: Club[];
  players: PlayerSummary[];
  onSelectClub: (clubId: string) => void;
  onSelectPlayer: (playerId: string) => void;
}

export function SearchModal({
  open,
  onClose,
  clubs,
  players,
  onSelectClub,
  onSelectPlayer,
}: SearchModalProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const activeClubs = clubs.filter((c) => c.isActiveTarget);
    if (!q) {
      return {
        clubs: activeClubs.slice(0, 4),
        players: players.slice(0, 6),
      };
    }
    return {
      clubs: activeClubs
        .filter((c) => c.cleanName.toLowerCase().includes(q) || (c.competitionName || '').toLowerCase().includes(q))
        .slice(0, 5),
      players: players
        .filter((p) => p.cleanName.toLowerCase().includes(q) || p.clubName.toLowerCase().includes(q))
        .slice(0, 8),
    };
  }, [query, clubs, players]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-start justify-center pt-16 sm:pt-24 px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl glass-panel rounded-xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-white/[0.08]">
          <Search className="w-4 h-4 text-emerald-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search any club or player across 12 leagues..."
            className="flex-1 bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
          />
          <button onClick={onClose} className="text-slate-400 hover:text-white p-1 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[65vh] overflow-y-auto p-3 space-y-4">
          {results.clubs.length > 0 && (
            <div>
              <div className="px-2 pb-1.5 text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                Clubs
              </div>
              <div className="space-y-1">
                {results.clubs.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => {
                      onSelectClub(c.id);
                      onClose();
                    }}
                    className="w-full px-3 py-2 rounded-lg hover:bg-white/[0.06] flex items-center justify-between text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ClubCrest src={c.logo} name={c.cleanName} size="xs" />
                      <span className="text-sm text-white font-medium truncate">{c.cleanName}</span>
                      <span className="text-xs text-slate-400 truncate">{c.competitionName}</span>
                    </div>
                    <span className="font-mono-num text-xs text-emerald-400 shrink-0">
                      {formatCurrencyEUR(c.totalMarketValue)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.players.length > 0 && (
            <div>
              <div className="px-2 pb-1.5 text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                Players
              </div>
              <div className="space-y-1">
                {results.players.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => {
                      onSelectPlayer(p.id);
                      onClose();
                    }}
                    className="w-full px-3 py-2 rounded-lg hover:bg-white/[0.06] flex items-center justify-between text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PlayerPortrait src={p.img} name={p.cleanName} size="sm" />
                      <div className="min-w-0">
                        <div className="text-sm text-white font-medium truncate">{p.cleanName}</div>
                        <div className="text-xs text-slate-400 truncate">
                          {shortPositionLabel(p.pos)} · {p.clubName}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono-num text-xs text-emerald-400 shrink-0">
                      {formatCurrencyEUR(p.marketValue)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {!results.clubs.length && !results.players.length && (
            <div className="py-8 text-center text-sm text-slate-400">
              No clubs or players found for &ldquo;{query}&rdquo;.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
