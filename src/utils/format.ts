export function formatCurrencyEUR(value: number | null | undefined, compact = true): string {
  if (value === null || value === undefined || value <= 0) return '—';
  if (!compact) {
    return `€${value.toLocaleString('en-US')}`;
  }
  if (value >= 1_000_000_000) {
    return `€${(value / 1_000_000_000).toFixed(2)}B`;
  }
  if (value >= 1_000_000) {
    const m = value / 1_000_000;
    return `€${m >= 100 ? m.toFixed(0) : m.toFixed(1)}M`;
  }
  if (value >= 1_000) {
    return `€${Math.round(value / 1_000)}K`;
  }
  return `€${value}`;
}

export function formatNumber(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  return n.toLocaleString('en-US');
}

export function formatPct(numerator: number, denominator: number, decimals = 1): string {
  if (!denominator) return '0.0%';
  return `${((numerator / denominator) * 100).toFixed(decimals)}%`;
}

export function formatDateShort(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

export function shortPositionLabel(pos: string): string {
  const map: Record<string, string> = {
    'Goalkeeper': 'GK',
    'Defender - Centre-Back': 'CB',
    'Defender - Left-Back': 'LB',
    'Defender - Right-Back': 'RB',
    'Midfield - Defensive Midfield': 'DM',
    'Midfield - Central Midfield': 'CM',
    'Midfield - Attacking Midfield': 'AM',
    'Midfield - Left Midfield': 'LM',
    'Midfield - Right Midfield': 'RM',
    'Attack - Left Winger': 'LW',
    'Attack - Right Winger': 'RW',
    'Attack - Centre-Forward': 'CF',
    'Attack - Second Striker': 'SS',
  };
  return map[pos] || pos.split(' - ').pop() || pos;
}

export const PHOTOS = {
  heroStadium: 'https://images.unsplash.com/photo-1489944440615-453fc2b6a9a9?auto=format&fit=crop&w=1920&q=85',
  madridPitch: 'https://images.unsplash.com/photo-1522778119026-d647f0596c20?auto=format&fit=crop&w=1600&q=80',
  matchAction: 'https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=1600&q=80',
  floodlights: 'https://images.unsplash.com/photo-1509928015542-fcc9b3bcd048?auto=format&fit=crop&w=1600&q=80',
  pitchGrass: 'https://images.unsplash.com/photo-1570498839593-e565b39455fc?auto=format&fit=crop&w=1600&q=80',
  arenaMatchday: 'https://images.unsplash.com/photo-1545525201-e1a5a2a18293?auto=format&fit=crop&w=1600&q=80',
} as const;
