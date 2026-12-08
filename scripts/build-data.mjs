import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const SOURCE_DIR =
  'C:/Users/abdul/.gemini/antigravity/brain/70475005-a5cb-4ebc-b055-7f1ce42b0076/scratch/football-datasets/football-datasets-main/datalake/transfermarkt';
const OUT_DIR = path.join(PROJECT_ROOT, 'public', 'data');
const CLUBS_OUT_DIR = path.join(OUT_DIR, 'clubs');

fs.mkdirSync(CLUBS_OUT_DIR, { recursive: true });

const TARGET_COMPETITIONS = [
  { id: 'GB1', name: 'Premier League', country: 'England', tier: 1 },
  { id: 'ES1', name: 'LaLiga', country: 'Spain', tier: 1 },
  { id: 'L1', name: 'Bundesliga', country: 'Germany', tier: 1 },
  { id: 'IT1', name: 'Serie A', country: 'Italy', tier: 1 },
  { id: 'FR1', name: 'Ligue 1', country: 'France', tier: 1 },
  { id: 'NL1', name: 'Eredivisie', country: 'Netherlands', tier: 1 },
  { id: 'PO1', name: 'Liga Portugal', country: 'Portugal', tier: 1 },
  { id: 'TR1', name: 'Süper Lig', country: 'Türkiye', tier: 1 },
  { id: 'GB2', name: 'Championship', country: 'England', tier: 2 },
  { id: 'BRA1', name: 'Brasileirão Série A', country: 'Brazil', tier: 1 },
  { id: 'MLS1', name: 'Major League Soccer', country: 'United States', tier: 1 },
  { id: 'JAP1', name: 'J1 League', country: 'Japan', tier: 1 },
];
const TARGET_COMP_IDS = new Set(TARGET_COMPETITIONS.map((c) => c.id));

function parseCSVLine(line) {
  const res = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (inQ && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQ = !inQ;
      }
    } else if (c === ',' && !inQ) {
      res.push(cur);
      cur = '';
    } else {
      cur += c;
    }
  }
  res.push(cur);
  return res;
}

function readCSV(relPath) {
  const full = path.join(SOURCE_DIR, relPath);
  const content = fs.readFileSync(full, 'utf8');
  const lines = content.split(/\r?\n/);
  const headers = parseCSVLine(lines[0]);
  return { headers, lines };
}

function stripIdSuffix(name) {
  return (name || '').replace(/\s*\(\d+\)\s*$/, '').trim();
}

function toNum(v) {
  if (v === undefined || v === null || v === '' || v === '-' || v === 'N/A') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function calcAge(dobStr) {
  if (!dobStr || !/^\d{4}-\d{2}-\d{2}$/.test(dobStr)) return null;
  const [y, m, d] = dobStr.split('-').map(Number);
  // Reference snapshot date: 2025-10-01 (aligns with dataset snapshot)
  const refY = 2025;
  const refM = 10;
  const refD = 1;
  let age = refY - y;
  if (refM < m || (refM === m && refD < d)) age--;
  return age > 0 && age < 60 ? age : null;
}

console.log('1. Reading team_details.csv...');
const td = readCSV('team_details/team_details.csv');
const allClubsById = new Map();
const targetClubIds = new Set();

for (let i = 1; i < td.lines.length; i++) {
  if (!td.lines[i]) continue;
  const r = parseCSVLine(td.lines[i]);
  const clubId = r[0];
  const compId = r[6];
  const club = {
    id: clubId,
    slug: r[1],
    name: r[2],
    cleanName: stripIdSuffix(r[2]),
    logo: r[3] || null,
    country: r[4] || null,
    competitionId: compId || null,
    competitionName: r[8] || null,
    division: r[9] || null,
  };
  allClubsById.set(clubId, club);
  if (TARGET_COMP_IDS.has(compId)) {
    targetClubIds.add(clubId);
  }
}

console.log('2. Reading team_children.csv...');
const tc = readCSV('team_children/team_children.csv');
const childrenByClub = new Map();
for (let i = 1; i < tc.lines.length; i++) {
  if (!tc.lines[i]) continue;
  const r = parseCSVLine(tc.lines[i]);
  const parentId = r[0];
  const childId = r[2];
  const childName = r[3];
  if (!targetClubIds.has(parentId) || childId === parentId) continue;
  if (!childrenByClub.has(parentId)) childrenByClub.set(parentId, []);
  const arr = childrenByClub.get(parentId);
  if (!arr.some((x) => x.id === childId)) {
    arr.push({ id: childId, name: childName });
  }
}

console.log('3. Reading team_competitions_seasons.csv...');
const tcs = readCSV('team_competitions_seasons/team_competitions_seasons.csv');
const standingsMap = new Map();
const compSeasonsMap = new Map();
const historicalClubIds = new Set(targetClubIds);

for (let i = 1; i < tcs.lines.length; i++) {
  if (!tcs.lines[i]) continue;
  const r = parseCSVLine(tcs.lines[i]);
  const clubId = r[1];
  const compId = r[2];
  const seasonId = toNum(r[8]);
  if (!TARGET_COMP_IDS.has(compId) || seasonId === null || seasonId < 2015) continue;

  historicalClubIds.add(clubId);
  const seasonLabel = r[25] || String(seasonId);
  const row = {
    clubId,
    clubName: r[28],
    compId,
    compName: r[3],
    seasonId,
    seasonLabel,
    rank: toNum(r[24]),
    matches: toNum(r[26]) ?? 0,
    wins: toNum(r[27]) ?? 0,
    draws: toNum(r[4]) ?? 0,
    losses: toNum(r[16]) ?? 0,
    gf: toNum(r[7]) ?? 0,
    ga: toNum(r[6]) ?? 0,
    gd: toNum(r[5]) ?? 0,
    pts: toNum(r[21]) ?? 0,
    manager: r[19] || null,
  };
  const key = `${clubId}|${compId}|${seasonId}`;
  const existing = standingsMap.get(key);
  if (!existing || (row.matches >= existing.matches && (row.manager && !existing.manager))) {
    standingsMap.set(key, row);
  }
}

const standings = [...standingsMap.values()];
for (const row of standings) {
  if (!compSeasonsMap.has(row.compId)) compSeasonsMap.set(row.compId, new Map());
  const sm = compSeasonsMap.get(row.compId);
  if (!sm.has(row.seasonId)) {
    sm.set(row.seasonId, { id: row.seasonId, label: row.seasonLabel, maxMatches: row.matches, teams: 0 });
  }
  const sObj = sm.get(row.seasonId);
  sObj.teams++;
  if (row.matches > sObj.maxMatches) sObj.maxMatches = row.matches;
}

console.log('4. Reading player_profiles.csv...');
const pp = readCSV('player_profiles/player_profiles.csv');
const playersMap = new Map();

for (let i = 1; i < pp.lines.length; i++) {
  if (!pp.lines[i]) continue;
  const r = parseCSVLine(pp.lines[i]);
  const clubId = r[14];
  if (!targetClubIds.has(clubId)) continue;

  const pid = r[0];
  const club = allClubsById.get(clubId);
  const heightRaw = toNum(r[8]);
  const height = heightRaw && heightRaw > 100 ? heightRaw : null;

  playersMap.set(pid, {
    id: pid,
    slug: r[1],
    name: r[2],
    cleanName: stripIdSuffix(r[2]),
    img: r[3] && !r[3].includes('default.jpg') ? r[3] : null,
    dob: r[5] || null,
    age: calcAge(r[5]),
    birthPlace: r[6] || null,
    birthCountry: r[7] || null,
    height,
    citizenship: r[9] || null,
    pos: r[11] || 'Unknown',
    mainPos: r[12] || 'Other',
    foot: r[13] && r[13] !== 'N/A' ? r[13] : null,
    clubId,
    clubName: club ? club.cleanName : stripIdSuffix(r[15]),
    compId: club ? club.competitionId : null,
    joined: r[16] || null,
    contractExpires: r[17] || null,
    outfitter: r[18] || null,
    agent: r[21] || null,
    onLoanFrom: r[25] ? stripIdSuffix(r[25]) : null,
    marketValue: 0,
    marketValueDate: null,
    intlCaps: 0,
    intlGoals: 0,
    daysMissed: 0,
    gamesMissed: 0,
    topPpg: null,
  });
}

console.log(`   Active players in target clubs: ${playersMap.size}`);

console.log('5. Reading player_latest_market_value.csv...');
const lmv = readCSV('player_latest_market_value/player_latest_market_value.csv');
for (let i = 1; i < lmv.lines.length; i++) {
  if (!lmv.lines[i]) continue;
  const r = parseCSVLine(lmv.lines[i]);
  const p = playersMap.get(r[0]);
  if (!p) continue;
  p.marketValue = toNum(r[2]) ?? 0;
  p.marketValueDate = r[1] || null;
}

console.log('6. Reading player_market_value.csv...');
const pmv = readCSV('player_market_value/player_market_value.csv');
const marketHistoryByPlayer = new Map();
for (let i = 1; i < pmv.lines.length; i++) {
  if (!pmv.lines[i]) continue;
  const r = parseCSVLine(pmv.lines[i]);
  const pid = r[0];
  if (!playersMap.has(pid)) continue;
  const val = toNum(r[2]);
  if (val === null) continue;
  if (!marketHistoryByPlayer.has(pid)) marketHistoryByPlayer.set(pid, []);
  marketHistoryByPlayer.get(pid).push([r[1], val]);
}
for (const [pid, arr] of marketHistoryByPlayer.entries()) {
  const dedup = new Map();
  for (const [d, v] of arr) dedup.set(d, v);
  const sorted = [...dedup.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  marketHistoryByPlayer.set(pid, sorted);
  const p = playersMap.get(pid);
  if (p && p.marketValue === 0 && sorted.length > 0) {
    const last = sorted[sorted.length - 1];
    p.marketValue = last[1];
    p.marketValueDate = last[0];
  }
}

console.log('7. Reading player_national_performances.csv...');
const pnp = readCSV('player_national_performances/player_national_performances.csv');
const nationalByPlayer = new Map();
for (let i = 1; i < pnp.lines.length; i++) {
  if (!pnp.lines[i]) continue;
  const r = parseCSVLine(pnp.lines[i]);
  const pid = r[0];
  const p = playersMap.get(pid);
  if (!p) continue;
  const matches = toNum(r[2]) ?? 0;
  const goals = toNum(r[3]) ?? 0;
  const shirt = toNum(r[4]);
  const debut = r[5] || null;
  const state = r[8] || null;
  p.intlCaps += matches;
  p.intlGoals += goals;
  if (!nationalByPlayer.has(pid)) nationalByPlayer.set(pid, []);
  nationalByPlayer.get(pid).push({
    teamId: r[1],
    matches,
    goals,
    shirt: shirt && shirt > 0 ? shirt : null,
    debut,
    state,
  });
}

console.log('8. Reading player_injuries_updated_20260929.csv...');
const pi = readCSV('player_injuries/player_injuries_updated_20260929.csv');
const injuriesByPlayer = new Map();
for (let i = 1; i < pi.lines.length; i++) {
  if (!pi.lines[i]) continue;
  const r = parseCSVLine(pi.lines[i]);
  const pid = r[0];
  const p = playersMap.get(pid);
  if (!p) continue;
  const days = Math.round(toNum(r[5]) ?? 0);
  const games = Math.round(toNum(r[6]) ?? 0);
  p.daysMissed += days;
  p.gamesMissed += games;
  if (!injuriesByPlayer.has(pid)) injuriesByPlayer.set(pid, []);
  injuriesByPlayer.get(pid).push({
    season: r[1],
    reason: r[2],
    from: r[3] || null,
    end: r[4] || null,
    days,
    games,
  });
}
for (const arr of injuriesByPlayer.values()) {
  arr.sort((a, b) => (b.from || '').localeCompare(a.from || ''));
}

console.log('9. Reading player_teammates_played_with.csv...');
const ptw = readCSV('player_teammates_played_with/player_teammates_played_with.csv');
const teammatesByPlayer = new Map();
for (let i = 1; i < ptw.lines.length; i++) {
  if (!ptw.lines[i]) continue;
  const r = parseCSVLine(ptw.lines[i]);
  const pid = r[0];
  const p = playersMap.get(pid);
  if (!p) continue;
  const tid = r[1];
  const tname = r[2];
  const ppg = toNum(r[3]);
  const jgp = toNum(r[4]);
  const mins = toNum(r[5]);
  const tPlayer = playersMap.get(tid);
  const inSquad = Boolean(tPlayer && tPlayer.clubId === p.clubId);

  if (!teammatesByPlayer.has(pid)) teammatesByPlayer.set(pid, []);
  teammatesByPlayer.get(pid).push({
    id: tid,
    name: tname,
    ppg,
    jgp: jgp ?? 0,
    mins,
    inSquad,
  });
}

for (const [pid, arr] of teammatesByPlayer.entries()) {
  // Prioritize intra-squad links + highest joint goal participation & PPG, cap at 40 per player
  arr.sort((a, b) => {
    if (a.inSquad !== b.inSquad) return a.inSquad ? -1 : 1;
    if (b.jgp !== a.jgp) return b.jgp - a.jgp;
    return (b.ppg ?? 0) - (a.ppg ?? 0);
  });
  const top = arr.slice(0, 40);
  teammatesByPlayer.set(pid, top);
  const p = playersMap.get(pid);
  if (p && top.length > 0) {
    const validPpgs = top.filter((t) => t.ppg !== null).map((t) => t.ppg);
    if (validPpgs.length > 0) {
      p.topPpg = Math.max(...validPpgs);
    }
  }
}

console.log('10. Computing club aggregates & writing per-club files...');
const clubsList = [];
for (const cid of historicalClubIds) {
  const baseClub = allClubsById.get(cid);
  const squad = [...playersMap.values()].filter((p) => p.clubId === cid);
  const totalMarketValue = squad.reduce((sum, p) => sum + (p.marketValue || 0), 0);
  const ages = squad.map((p) => p.age).filter((a) => a !== null);
  const avgAge = ages.length > 0 ? Number((ages.reduce((a, b) => a + b, 0) / ages.length).toFixed(1)) : null;
  const totalDaysMissed = squad.reduce((sum, p) => sum + p.daysMissed, 0);

  // Fallback name/comp from standings if club isn't currently in team_details top tier (e.g., relegated club)
  const stRow = standings.find((s) => s.clubId === cid);
  const cleanName = baseClub ? baseClub.cleanName : stRow ? stRow.clubName : `Club ${cid}`;
  const clubEntry = {
    id: cid,
    slug: baseClub?.slug || '',
    name: baseClub?.name || cleanName,
    cleanName,
    logo: baseClub?.logo || `https://tmssl.akamaized.net//images/wappen/head/${cid}.png`,
    country: baseClub?.country || null,
    competitionId: baseClub?.competitionId || stRow?.compId || null,
    competitionName: baseClub?.competitionName || stRow?.compName || null,
    division: baseClub?.division || null,
    isActiveTarget: targetClubIds.has(cid),
    squadCount: squad.length,
    totalMarketValue,
    avgAge,
    totalDaysMissed,
    children: childrenByClub.get(cid) || [],
  };
  clubsList.push(clubEntry);

  if (targetClubIds.has(cid)) {
    const clubPlayersDetail = {};
    for (const p of squad) {
      clubPlayersDetail[p.id] = {
        marketHistory: marketHistoryByPlayer.get(p.id) || [],
        injuries: (injuriesByPlayer.get(p.id) || []).slice(0, 25),
        national: nationalByPlayer.get(p.id) || [],
        teammates: teammatesByPlayer.get(p.id) || [],
      };
    }
    fs.writeFileSync(
      path.join(CLUBS_OUT_DIR, `${cid}.json`),
      JSON.stringify({ clubId: cid, players: clubPlayersDetail })
    );
  }
}

// Compute position benchmarks for authentic player comparison
const posGroups = ['Attack', 'Midfield', 'Defender', 'Goalkeeper'];
const positionBenchmarks = {};
for (const pg of posGroups) {
  const group = [...playersMap.values()].filter((p) => p.mainPos === pg);
  const vals = group.map((p) => p.marketValue).filter((v) => v > 0).sort((a, b) => a - b);
  const caps = group.map((p) => p.intlCaps);
  const heights = group.map((p) => p.height).filter((h) => h !== null);
  const days = group.map((p) => p.daysMissed);
  const ppgs = group.map((p) => p.topPpg).filter((x) => x !== null);
  const avg = (arr) => (arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(2)) : 0);
  const pct = (arr, q) => (arr.length ? arr[Math.min(arr.length - 1, Math.floor(arr.length * q))] : 0);

  positionBenchmarks[pg] = {
    count: group.length,
    avgValue: Math.round(avg(vals)),
    medianValue: pct(vals, 0.5),
    p90Value: pct(vals, 0.9),
    maxValue: vals.length ? vals[vals.length - 1] : 0,
    avgCaps: avg(caps),
    maxCaps: caps.length ? Math.max(...caps) : 0,
    avgHeight: avg(heights),
    avgDaysMissed: avg(days),
    avgTopPpg: avg(ppgs),
  };
}

const competitionsOut = TARGET_COMPETITIONS.map((c) => {
  const sm = compSeasonsMap.get(c.id) || new Map();
  const seasons = [...sm.values()].sort((a, b) => b.id - a.id);
  return { ...c, seasons };
});

const playersOut = [...playersMap.values()].sort((a, b) => b.marketValue - a.marketValue);

const corePayload = {
  meta: {
    source: 'Transfermarkt Football Datalake (football-datasets-main)',
    snapshotNote:
      'Includes 12 major leagues (2015/16–2025/26), 244 active first-team clubs, 6,079 active players, historical market valuations, injury logs, international caps, and teammate co-appearances. Match-by-match box scores and club match appearance logs (player_performances.csv, transfer_history.csv) are unpopulated Git LFS pointers in the source archive.',
    generatedAt: new Date().toISOString(),
    totalPlayers: playersOut.length,
    totalClubs: clubsList.length,
    activeClubs: targetClubIds.size,
    totalStandingsRows: standings.length,
  },
  competitions: competitionsOut,
  clubs: clubsList,
  standings,
  players: playersOut,
  positionBenchmarks,
};

const corePath = path.join(OUT_DIR, 'core.json');
fs.writeFileSync(corePath, JSON.stringify(corePayload));
const sizeMB = (fs.statSync(corePath).size / (1024 * 1024)).toFixed(2);
console.log(`Done! Wrote core.json (${sizeMB} MB) and ${targetClubIds.size} club detail files.`);
