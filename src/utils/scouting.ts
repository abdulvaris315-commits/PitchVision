import type { PlayerSummary } from '../types';

export interface PlayerPercentiles {
  positionGroup: string;
  sampleSize: number;
  marketValuePct: number;
  intlCapsPct: number;
  intlGoalsPct: number;
  durabilityPct: number;
  ppgPct: number;
  heightPct: number;
}

export interface PositionSortedArrays {
  values: number[];
  caps: number[];
  goals: number[];
  daysDesc: number[];
  ppgs: number[];
  heights: number[];
}

export function buildPositionPercentileIndex(players: PlayerSummary[]): Map<string, PositionSortedArrays> {
  const groups = new Map<string, PlayerSummary[]>();
  for (const p of players) {
    if (!groups.has(p.mainPos)) groups.set(p.mainPos, []);
    groups.get(p.mainPos)!.push(p);
  }
  const index = new Map<string, PositionSortedArrays>();
  for (const [pos, list] of groups.entries()) {
    index.set(pos, {
      values: list.map((x) => x.marketValue).sort((a, b) => a - b),
      caps: list.map((x) => x.intlCaps).sort((a, b) => a - b),
      goals: list.map((x) => x.intlGoals).sort((a, b) => a - b),
      // Higher daysMissed = lower durability percentile
      daysDesc: list.map((x) => x.daysMissed).sort((a, b) => b - a),
      ppgs: list.map((x) => x.topPpg).filter((x): x is number => x !== null).sort((a, b) => a - b),
      heights: list.map((x) => x.height).filter((x): x is number => x !== null).sort((a, b) => a - b),
    });
  }
  return index;
}

function rankPctAsc(sortedAsc: number[], val: number): number {
  if (!sortedAsc.length) return 50;
  let lo = 0;
  let hi = sortedAsc.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sortedAsc[mid] <= val) lo = mid + 1;
    else hi = mid;
  }
  return Math.round((lo / sortedAsc.length) * 100);
}

function rankPctDesc(sortedDesc: number[], val: number): number {
  if (!sortedDesc.length) return 50;
  let countWorseOrEqual = 0;
  for (const x of sortedDesc) {
    if (x >= val) countWorseOrEqual++;
  }
  return Math.round((countWorseOrEqual / sortedDesc.length) * 100);
}

export function computePlayerPercentiles(
  player: PlayerSummary,
  index: Map<string, PositionSortedArrays>
): PlayerPercentiles {
  const arrs = index.get(player.mainPos);
  if (!arrs) {
    return {
      positionGroup: player.mainPos,
      sampleSize: 0,
      marketValuePct: 50,
      intlCapsPct: 50,
      intlGoalsPct: 50,
      durabilityPct: 50,
      ppgPct: 50,
      heightPct: 50,
    };
  }
  return {
    positionGroup: player.mainPos,
    sampleSize: arrs.values.length,
    marketValuePct: rankPctAsc(arrs.values, player.marketValue),
    intlCapsPct: rankPctAsc(arrs.caps, player.intlCaps),
    intlGoalsPct: rankPctAsc(arrs.goals, player.intlGoals),
    durabilityPct: rankPctDesc(arrs.daysDesc, player.daysMissed),
    ppgPct: player.topPpg !== null ? rankPctAsc(arrs.ppgs, player.topPpg) : 0,
    heightPct: player.height !== null ? rankPctAsc(arrs.heights, player.height) : 50,
  };
}
