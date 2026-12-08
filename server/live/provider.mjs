export const LIVE_LEAGUES = [
  { id: 'eng.1', tmId: 'GB1', fdCode: 'PL', name: 'Premier League', country: 'England' },
  { id: 'uefa.champions', tmId: 'CL', fdCode: 'CL', name: 'UEFA Champions League', country: 'Europe' },
  { id: 'esp.1', tmId: 'ES1', fdCode: 'PD', name: 'LaLiga', country: 'Spain' },
  { id: 'ger.1', tmId: 'L1', fdCode: 'BL1', name: 'Bundesliga', country: 'Germany' },
  { id: 'ita.1', tmId: 'IT1', fdCode: 'SA', name: 'Serie A', country: 'Italy' },
  { id: 'fra.1', tmId: 'FR1', fdCode: 'FL1', name: 'Ligue 1', country: 'France' },
  { id: 'uefa.europa', tmId: 'EL', fdCode: 'EL', name: 'UEFA Europa League', country: 'Europe' },
  { id: 'ned.1', tmId: 'NL1', fdCode: 'DED', name: 'Eredivisie', country: 'Netherlands' },
  { id: 'por.1', tmId: 'PO1', fdCode: 'PPL', name: 'Liga Portugal', country: 'Portugal' },
  { id: 'usa.1', tmId: 'MLS1', fdCode: 'MLS', name: 'Major League Soccer', country: 'United States' },
];

export const LIVE_LEAGUES_BY_ID = new Map(LIVE_LEAGUES.map((l) => [l.id, l]));

export function normalizeMatchStatus(statusObj) {
  const type = statusObj?.type || {};
  const rawName = (type.name || '').toUpperCase();
  const state = (type.state || '').toLowerCase();

  if (rawName.includes('POSTPONED')) return 'postponed';
  if (rawName.includes('CANCELED') || rawName.includes('CANCELLED')) return 'cancelled';
  if (
    rawName.includes('SUSPENDED') ||
    rawName.includes('INTERRUPTED') ||
    rawName.includes('DELAYED') ||
    rawName.includes('ABANDONED')
  ) {
    return 'interrupted';
  }
  if (rawName.includes('HALFTIME')) return 'halftime';
  if (state === 'in' || rawName.includes('IN_PROGRESS') || rawName.includes('HALF') || rawName.includes('EXTRA_TIME') || rawName.includes('SHOOTOUT')) {
    return 'live';
  }
  if (state === 'post' || type.completed === true || rawName.includes('FULL_TIME') || rawName.includes('FINAL')) {
    return 'completed';
  }
  return 'scheduled';
}

function parseStatVal(statsArr, name) {
  const found = (statsArr || []).find((s) => s.name === name);
  if (!found) return null;
  const n = Number(found.value);
  return Number.isFinite(n) ? n : found.displayValue ?? null;
}

function parseDisplayStat(statsArr, name) {
  const found = (statsArr || []).find((s) => s.name === name);
  return found ? found.displayValue ?? String(found.value ?? '') : null;
}

function classifyEventType(typeText = '', scoringPlay = false) {
  const t = typeText.toLowerCase();
  if (scoringPlay || t.includes('goal')) return 'goal';
  if (t.includes('red card') || t.includes('second yellow')) return 'red_card';
  if (t.includes('yellow card')) return 'yellow_card';
  if (t.includes('substitution')) return 'substitution';
  if (t.includes('var') || t.includes('video')) return 'var';
  if (t.includes('kickoff')) return 'kickoff';
  if (t.includes('halftime') || t.includes('half')) return 'halftime';
  if (t.includes('full time') || t.includes('end')) return 'fulltime';
  return 'other';
}

function normalizeEspnMatchSummaryCard(event, league) {
  const comp = event.competitions?.[0] || {};
  const competitors = comp.competitors || [];
  const home = competitors.find((c) => c.homeAway === 'home') || competitors[0] || {};
  const away = competitors.find((c) => c.homeAway === 'away') || competitors[1] || {};
  const status = normalizeMatchStatus(comp.status || event.status);

  const parseScore = (c) => {
    if (status === 'scheduled' || status === 'postponed' || status === 'cancelled') {
      return c.score !== undefined && c.score !== '' && Number.isFinite(Number(c.score)) && status !== 'scheduled'
        ? Number(c.score)
        : null;
    }
    const n = Number(c.score);
    return Number.isFinite(n) ? n : null;
  };

  // Extract inline scoreboard details (goals/cards) if available
  const keyMoments = (comp.details || []).map((d, idx) => ({
    id: `${event.id}-d-${idx}-${d.clock?.displayValue || ''}`,
    clock: d.clock?.displayValue || '',
    kind: d.scoringPlay ? 'goal' : d.redCard ? 'red_card' : d.yellowCard ? 'yellow_card' : 'other',
    teamId: d.team?.id || null,
    player: d.athletesInvolved?.[0]?.displayName || null,
    assist: d.athletesInvolved?.[1]?.displayName || null,
    text: d.type?.text || '',
  }));

  return {
    id: String(event.id),
    leagueId: league.id,
    leagueName: league.name,
    country: league.country,
    date: event.date,
    status,
    statusDetail: comp.status?.type?.shortDetail || event.status?.type?.shortDetail || '',
    clock:
      status === 'live' || status === 'halftime'
        ? comp.status?.displayClock || comp.status?.type?.shortDetail || ''
        : comp.status?.type?.shortDetail || '',
    venue: comp.venue?.fullName || null,
    home: {
      id: String(home.team?.id || home.id || ''),
      name: home.team?.displayName || home.team?.name || 'Home',
      shortName: home.team?.abbreviation || home.team?.shortDisplayName || '',
      logo: home.team?.logo || home.team?.logos?.[0]?.href || null,
      score: parseScore(home),
      form: home.form || null,
      record: home.records?.[0]?.summary || null,
    },
    away: {
      id: String(away.team?.id || away.id || ''),
      name: away.team?.displayName || away.team?.name || 'Away',
      shortName: away.team?.abbreviation || away.team?.shortDisplayName || '',
      logo: away.team?.logo || away.team?.logos?.[0]?.href || null,
      score: parseScore(away),
      form: away.form || null,
      record: away.records?.[0]?.summary || null,
    },
    keyMoments,
  };
}

export class EspnSoccerProvider {
  constructor() {
    this.name = 'espn-public-soccer';
    this.baseUrl = 'https://site.api.espn.com/apis';
  }

  async fetchJson(url) {
    const res = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'PITCHVISION/1.0' },
      signal: AbortSignal.timeout(8500),
    });
    if (!res.ok) {
      throw new Error(`Provider HTTP ${res.status} for ${url}`);
    }
    return res.json();
  }

  async getScoreboard(leagueId, dateStr = null) {
    const league = LIVE_LEAGUES_BY_ID.get(leagueId) || {
      id: leagueId,
      name: leagueId,
      country: '',
    };
    const q = dateStr ? `?dates=${encodeURIComponent(dateStr)}` : '';
    const data = await this.fetchJson(`${this.baseUrl}/site/v2/sports/soccer/${leagueId}/scoreboard${q}`);
    const events = (data.events || []).map((ev) => normalizeEspnMatchSummaryCard(ev, league));
    return {
      league,
      seasonName: data.season?.displayName || null,
      events,
    };
  }

  async getMatchDetail(leagueId, matchId) {
    const league = LIVE_LEAGUES_BY_ID.get(leagueId) || {
      id: leagueId,
      name: leagueId,
      country: '',
    };
    const data = await this.fetchJson(
      `${this.baseUrl}/site/v2/sports/soccer/${leagueId}/summary?event=${encodeURIComponent(matchId)}`
    );

    const comp = data.header?.competitions?.[0] || {};
    const competitors = comp.competitors || [];
    const homeComp = competitors.find((c) => c.homeAway === 'home') || competitors[0] || {};
    const awayComp = competitors.find((c) => c.homeAway === 'away') || competitors[1] || {};
    const status = normalizeMatchStatus(comp.status);

    const homeTeamId = String(homeComp.team?.id || homeComp.id || '');
    const awayTeamId = String(awayComp.team?.id || awayComp.id || '');

    // Team statistics from boxscore.teams
    const boxTeams = data.boxscore?.teams || [];
    const homeBox = boxTeams.find((t) => String(t.team?.id) === homeTeamId) || boxTeams[0];
    const awayBox = boxTeams.find((t) => String(t.team?.id) === awayTeamId) || boxTeams[1];

    const extractTeamStats = (box) => {
      if (!box?.statistics?.length) return null;
      const st = box.statistics;
      const accPasses = parseStatVal(st, 'accuratePasses');
      const totPasses = parseStatVal(st, 'totalPasses');
      const passAccuracyPct =
        accPasses !== null && totPasses && totPasses > 0
          ? Number(((accPasses / totPasses) * 100).toFixed(1))
          : null;

      return {
        possessionPct: parseStatVal(st, 'possessionPct'),
        totalShots: parseStatVal(st, 'totalShots'),
        shotsOnTarget: parseStatVal(st, 'shotsOnTarget'),
        corners: parseStatVal(st, 'wonCorners'),
        fouls: parseStatVal(st, 'foulsCommitted'),
        yellowCards: parseStatVal(st, 'yellowCards'),
        redCards: parseStatVal(st, 'redCards'),
        offsides: parseStatVal(st, 'offsides'),
        saves: parseStatVal(st, 'saves'),
        accuratePasses: accPasses,
        totalPasses: totPasses,
        passAccuracyPct,
        expectedGoals: parseStatVal(st, 'expectedGoals'), // null unless provider supplies it
      };
    };

    const homeStats = extractTeamStats(homeBox);
    const awayStats = extractTeamStats(awayBox);

    // Match Timeline events from keyEvents
    const timeline = (data.keyEvents || [])
      .map((ev, idx) => {
        const typeText = ev.type?.text || '';
        const kind = classifyEventType(typeText, Boolean(ev.scoringPlay));
        const parts = (ev.participants || []).map((p) => p.athlete?.displayName).filter(Boolean);
        return {
          id: String(ev.id || `${matchId}-ev-${idx}`),
          clock: ev.clock?.displayValue || '',
          clockSeconds: ev.clock?.value ?? null,
          period: ev.period?.number ?? null,
          kind,
          typeText,
          text: ev.text || ev.shortText || typeText,
          teamId: ev.team?.id ? String(ev.team.id) : null,
          teamName: ev.team?.displayName || null,
          primaryPlayer: parts[0] || null,
          secondaryPlayer: parts[1] || null,
          scoringPlay: Boolean(ev.scoringPlay),
          shotCoords:
            ev.scoringPlay &&
            typeof ev.fieldPositionX === 'number' &&
            typeof ev.fieldPositionY === 'number'
              ? {
                  x: ev.fieldPositionX,
                  y: ev.fieldPositionY,
                  targetX: ev.fieldPosition2X ?? 100,
                  targetY: ev.fieldPosition2Y ?? 50,
                }
              : null,
        };
      })
      .filter((e) => e.text || e.kind !== 'other');

    // Lineups & Formations from rosters
    const parseRoster = (teamId) => {
      const r = (data.rosters || []).find((x) => String(x.team?.id) === teamId);
      if (!r) return null;
      const players = (r.roster || []).map((p) => {
        const sArr = p.stats || [];
        return {
          id: String(p.athlete?.id || ''),
          name: p.athlete?.displayName || p.athlete?.shortName || 'Player',
          shortName: p.athlete?.shortName || p.athlete?.displayName || '',
          jersey: p.jersey || null,
          position: p.position?.abbreviation || p.position?.name || '',
          starter: Boolean(p.starter),
          formationPlace: p.formationPlace ? Number(p.formationPlace) : null,
          subbedIn: Boolean(p.subbedIn),
          subbedOut: Boolean(p.subbedOut),
          stats: {
            goals: parseStatVal(sArr, 'totalGoals'),
            assists: parseStatVal(sArr, 'goalAssists'),
            shots: parseStatVal(sArr, 'totalShots'),
            shotsOnTarget: parseStatVal(sArr, 'shotsOnTarget'),
            foulsCommitted: parseStatVal(sArr, 'foulsCommitted'),
            yellowCards: parseStatVal(sArr, 'yellowCards'),
            redCards: parseStatVal(sArr, 'redCards'),
            saves: parseStatVal(sArr, 'saves'),
          },
        };
      });
      return {
        formation: r.formation || null,
        starters: players
          .filter((p) => p.starter)
          .sort((a, b) => (a.formationPlace ?? 99) - (b.formationPlace ?? 99)),
        substitutes: players.filter((p) => !p.starter),
      };
    };

    // Recent 5 games form
    const parseForm = (teamId) => {
      const f = (data.lastFiveGames || []).find((x) => String(x.team?.id) === teamId);
      if (!f) return [];
      return (f.events || []).slice(0, 5).map((e) => ({
        id: String(e.id || ''),
        opponent: e.opponent?.displayName || e.opponent?.abbreviation || '',
        opponentAbbr: e.opponent?.abbreviation || '',
        score: e.score || '',
        result: e.gameResult || '',
        date: e.gameDate || null,
      }));
    };

    const numOrNull = (v) => {
      if (v === undefined || v === null || v === '') return null;
      const n = Number(v);
      return Number.isFinite(n) ? n : null;
    };

    return {
      id: String(matchId),
      leagueId: league.id,
      leagueName: league.name,
      date: comp.date || null,
      status,
      statusDetail: comp.status?.type?.shortDetail || '',
      clock:
        status === 'live' || status === 'halftime'
          ? comp.status?.displayClock || comp.status?.type?.shortDetail || ''
          : comp.status?.type?.shortDetail || '',
      venue: data.gameInfo?.venue?.fullName || null,
      attendance: data.gameInfo?.attendance || null,
      referee: data.gameInfo?.officials?.[0]?.fullName || null,
      home: {
        id: homeTeamId,
        name: homeComp.team?.displayName || 'Home',
        shortName: homeComp.team?.abbreviation || '',
        logo: homeComp.team?.logos?.[0]?.href || homeComp.team?.logo || null,
        score: status === 'scheduled' ? null : numOrNull(homeComp.score),
        stats: homeStats,
        lineup: parseRoster(homeTeamId),
        form: parseForm(homeTeamId),
      },
      away: {
        id: awayTeamId,
        name: awayComp.team?.displayName || 'Away',
        shortName: awayComp.team?.abbreviation || '',
        logo: awayComp.team?.logos?.[0]?.href || awayComp.team?.logo || null,
        score: status === 'scheduled' ? null : numOrNull(awayComp.score),
        stats: awayStats,
        lineup: parseRoster(awayTeamId),
        form: parseForm(awayTeamId),
      },
      timeline,
    };
  }

  async getStandings(leagueId, season = null) {
    const league = LIVE_LEAGUES_BY_ID.get(leagueId) || { id: leagueId, name: leagueId, country: '' };
    const q = season ? `?season=${encodeURIComponent(season)}` : '';
    const data = await this.fetchJson(`${this.baseUrl}/v2/sports/soccer/${leagueId}/standings${q}`);
    const entries = data.children?.[0]?.standings?.entries || [];

    const rows = entries.map((e, idx) => {
      const st = e.stats || [];
      const statVal = (name) => {
        const x = st.find((s) => s.name === name || s.abbreviation === name);
        return x ? Number(x.value ?? x.displayValue ?? 0) : 0;
      };
      return {
        rank: statVal('rank') || idx + 1,
        teamId: String(e.team?.id || ''),
        teamName: e.team?.displayName || e.team?.name || '',
        shortName: e.team?.abbreviation || '',
        logo: e.team?.logos?.[0]?.href || null,
        note: e.note?.description || null,
        matches: statVal('gamesPlayed'),
        wins: statVal('wins'),
        draws: statVal('ties'),
        losses: statVal('losses'),
        gf: statVal('pointsFor'),
        ga: statVal('pointsAgainst'),
        gd: statVal('pointDifferential'),
        pts: statVal('points'),
        form: parseDisplayStat(st, 'overall') || null,
      };
    });

    rows.sort((a, b) => a.rank - b.rank || b.pts - a.pts || b.gd - a.gd);

    return {
      league,
      seasonName: data.children?.[0]?.standings?.seasonDisplayName || data.season?.displayName || null,
      availableSeasons: (data.seasons || []).slice(0, 8).map((s) => ({
        year: s.year,
        displayName: s.displayName,
      })),
      standings: rows,
    };
  }

  async getLeaders(leagueId) {
    const data = await this.fetchJson(`${this.baseUrl}/site/v2/sports/soccer/${leagueId}/statistics`);
    const statsCats = data.stats || [];
    const mapLeaders = (catName) => {
      const cat = statsCats.find((c) => c.name === catName);
      if (!cat) return [];
      return (cat.leaders || []).slice(0, 15).map((l, idx) => {
        const sArr = l.athlete?.statistics || l.statistics || [];
        const team = l.team || l.athlete?.team || {};
        return {
          rank: idx + 1,
          playerId: String(l.athlete?.id || ''),
          name: l.athlete?.displayName || '',
          shortName: l.athlete?.shortName || '',
          teamName: team.displayName || '',
          teamAbbr: team.abbreviation || '',
          teamLogo: team.logos?.[0]?.href || team.logo || null,
          appearances: parseStatVal(sArr, 'appearances') ?? 0,
          goals: parseStatVal(sArr, 'totalGoals') ?? (catName === 'goalsLeaders' ? l.value ?? 0 : 0),
          assists: parseStatVal(sArr, 'goalAssists') ?? (catName === 'assistsLeaders' ? l.value ?? 0 : 0),
          value: l.value ?? 0,
          displayValue: l.shortDisplayValue || l.displayValue || '',
        };
      });
    };
    return {
      topScorers: mapLeaders('goalsLeaders'),
      assistLeaders: mapLeaders('assistsLeaders'),
    };
  }
}

export class FootballDataOrgProvider {
  constructor(apiKey) {
    this.name = 'football-data-org-v4';
    this.apiKey = apiKey;
    this.baseUrl = 'https://api.football-data.org/v4';
  }

  async fetchJson(path) {
    const res = await fetch(`${this.baseUrl}${path}`, {
      headers: { 'X-Auth-Token': this.apiKey, Accept: 'application/json' },
      signal: AbortSignal.timeout(8500),
    });
    if (!res.ok) throw new Error(`football-data.org HTTP ${res.status}`);
    return res.json();
  }
}

export function createLiveProvider() {
  // Server-side API key check; never expose keys to the browser
  const fdKey = process.env.FOOTBALL_DATA_API_KEY;
  if (fdKey && process.env.LIVE_PROVIDER === 'football-data') {
    return new FootballDataOrgProvider(fdKey);
  }
  return new EspnSoccerProvider();
}
