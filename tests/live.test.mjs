import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeMatchStatus } from '../server/live/provider.mjs';
import { LiveFootballService } from '../server/live/service.mjs';
import { createPitchVisionServer } from '../server/app.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.resolve(__dirname, '..', 'data', 'pitchvision.db');

test('normalizeMatchStatus accurately classifies all match lifecycle states', () => {
  assert.equal(normalizeMatchStatus({ type: { name: 'STATUS_IN_PROGRESS', state: 'in' } }), 'live');
  assert.equal(normalizeMatchStatus({ type: { name: 'STATUS_HALFTIME', state: 'in' } }), 'halftime');
  assert.equal(normalizeMatchStatus({ type: { name: 'STATUS_FULL_TIME', state: 'post', completed: true } }), 'completed');
  assert.equal(normalizeMatchStatus({ type: { name: 'STATUS_SCHEDULED', state: 'pre' } }), 'scheduled');
  assert.equal(normalizeMatchStatus({ type: { name: 'STATUS_POSTPONED', state: 'pre' } }), 'postponed');
  assert.equal(normalizeMatchStatus({ type: { name: 'STATUS_CANCELED', state: 'post' } }), 'cancelled');
  assert.equal(normalizeMatchStatus({ type: { name: 'STATUS_SUSPENDED', state: 'in' } }), 'interrupted');
});

test('LiveFootballService caches, handles provider outages with stale fallback, and deduplicates goal events', async () => {
  let failMode = false;
  let scoreTick = 0;

  const mockProvider = {
    name: 'mock-provider',
    async getScoreboard(leagueId) {
      if (failMode) throw new Error('Simulated upstream outage');
      return {
        league: { id: leagueId, name: 'Mock League', country: 'Test' },
        seasonName: '2026/27',
        events: [
          {
            id: 'm-1',
            leagueId,
            leagueName: 'Mock League',
            country: 'Test',
            date: '2026-12-08T18:00Z',
            status: 'live',
            statusDetail: "34'",
            clock: "34'",
            venue: 'Test Arena',
            home: { id: '1', name: 'Home FC', shortName: 'HOM', logo: null, score: scoreTick, form: null, record: null },
            away: { id: '2', name: 'Away FC', shortName: 'AWY', logo: null, score: 0, form: null, record: null },
            keyMoments:
              scoreTick > 0
                ? [{ id: 'km-1', clock: "34'", kind: 'goal', teamId: '1', player: 'Tester', assist: null, text: 'Goal' }]
                : [],
          },
        ],
      };
    },
    async getMatchDetail(leagueId, matchId) {
      return { id: matchId, leagueId, status: 'live', home: { stats: null }, away: { stats: null }, timeline: [] };
    },
    async getStandings(leagueId) {
      return { league: { id: leagueId, name: 'Mock League' }, seasonName: '2026/27', availableSeasons: [], standings: [] };
    },
    async getLeaders() {
      return { topScorers: [], assistLeaders: [] };
    },
  };

  const svc = new LiveFootballService({ provider: mockProvider, enablePolling: false });
  const receivedEvents = [];
  svc.sseClients.add({
    writableEnded: false,
    write(chunk) {
      receivedEvents.push(chunk);
    },
    end() {},
    on() {},
  });

  // First fetch seeds state
  const r1 = await svc.getLeagueMatches('eng.1');
  assert.equal(r1.stale, false);
  assert.equal(r1.events[0].home.score, 0);

  // Force cache expiry & simulate goal + duplicated poll
  svc.scoreboardCache.clear();
  scoreTick = 1;
  await svc.getLeagueMatches('eng.1');
  svc.scoreboardCache.clear();
  await svc.getLeagueMatches('eng.1'); // Duplicate poll with same goal should NOT re-emit match_event

  const goalAlerts = receivedEvents.filter((c) => c.startsWith('event: match_event'));
  assert.equal(goalAlerts.length, 1, 'Duplicate goal notification must be suppressed');

  // Simulate upstream outage -> must return cached data marked stale
  svc.scoreboardCache.get('eng.1:current').expiresAt = 0;
  failMode = true;
  const rStale = await svc.getLeagueMatches('eng.1');
  assert.equal(rStale.stale, true);
  assert.equal(svc.providerStatus, 'degraded');

  svc.stop();
});

test('Live REST API endpoints serve normalized matches, match detail, and league standings', async () => {
  const mockProvider = {
    name: 'mock-http-provider',
    async getScoreboard(leagueId) {
      return {
        league: { id: leagueId, name: 'Premier League', country: 'England' },
        seasonName: '2026/27',
        events: [
          {
            id: '99901',
            leagueId,
            leagueName: 'Premier League',
            country: 'England',
            date: '2026-12-08T19:45Z',
            status: 'live',
            statusDetail: "62'",
            clock: "62'",
            venue: 'Emirates Stadium',
            home: { id: '359', name: 'Arsenal', shortName: 'ARS', logo: null, score: 2, form: 'WWDWW', record: null },
            away: { id: '364', name: 'Liverpool', shortName: 'LIV', logo: null, score: 1, form: 'WDWWW', record: null },
            keyMoments: [],
          },
        ],
      };
    },
    async getMatchDetail(leagueId, matchId) {
      return {
        id: matchId,
        leagueId,
        leagueName: 'Premier League',
        status: 'live',
        clock: "62'",
        home: { id: '359', name: 'Arsenal', score: 2, stats: { possessionPct: 54, expectedGoals: null }, lineup: null, form: [] },
        away: { id: '364', name: 'Liverpool', score: 1, stats: { possessionPct: 46, expectedGoals: null }, lineup: null, form: [] },
        timeline: [],
      };
    },
    async getStandings(leagueId) {
      return {
        league: { id: leagueId, name: 'Premier League' },
        seasonName: '2026/27',
        availableSeasons: [],
        standings: [{ rank: 1, teamId: '359', teamName: 'Arsenal', matches: 14, wins: 9, draws: 4, losses: 1, gf: 21, ga: 11, gd: 10, pts: 31 }],
      };
    },
    async getLeaders() {
      return { topScorers: [], assistLeaders: [] };
    },
  };

  const liveService = new LiveFootballService({ provider: mockProvider, enablePolling: false });
  const server = createPitchVisionServer({
    dbPath: DB_PATH,
    serveStatic: false,
    liveService,
    enableLivePolling: false,
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const mRes = await fetch(`${baseUrl}/api/v1/live/matches?league=eng.1`);
    assert.equal(mRes.status, 200);
    const mJson = await mRes.json();
    assert.equal(mJson.matches.length, 1);
    assert.equal(mJson.matches[0].status, 'live');

    const dRes = await fetch(`${baseUrl}/api/v1/live/matches/99901?league=eng.1`);
    assert.equal(dRes.status, 200);
    const dJson = await dRes.json();
    assert.equal(dJson.match.home.stats.expectedGoals, null);

    const sRes = await fetch(`${baseUrl}/api/v1/live/standings?league=eng.1`);
    assert.equal(sRes.status, 200);
    const sJson = await sRes.json();
    assert.equal(sJson.standings[0].teamName, 'Arsenal');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
