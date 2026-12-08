import { LIVE_LEAGUES, createLiveProvider } from './provider.mjs';

const FLAGSHIP_LEAGUES = ['eng.1', 'uefa.champions', 'esp.1', 'ger.1', 'ita.1', 'fra.1'];

function formatDateYmd(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

export class LiveFootballService {
  constructor({ provider = createLiveProvider(), enablePolling = true } = {}) {
    this.provider = provider;
    this.enablePolling = enablePolling;

    this.scoreboardCache = new Map(); // key -> { data, fetchedAt, expiresAt, error }
    this.matchDetailCache = new Map();
    this.standingsCache = new Map();
    this.leadersCache = new Map();

    this.lastSuccessfulUpdate = null;
    this.providerStatus = 'initializing'; // 'online' | 'degraded' | 'offline'
    this.lastError = null;

    // SSE subscribers and state diff tracking for deduplicated notifications
    this.sseClients = new Set();
    this.previousMatchStates = new Map(); // matchId -> { homeScore, awayScore, status, clock }
    this.seenEventKeys = new Set();
    this.pollTimer = null;
    this.heartbeatTimer = null;

    if (this.enablePolling) {
      this.startBackgroundLoop();
    }
  }

  getMetaState() {
    return {
      provider: this.provider.name,
      providerStatus: this.providerStatus,
      lastSuccessfulUpdate: this.lastSuccessfulUpdate,
      lastError: this.lastError,
      pollingIntervalSec: this.hasAnyLiveMatches() ? 25 : 90,
      liveMatchesCount: this.countLiveMatches(),
    };
  }

  hasAnyLiveMatches() {
    return this.countLiveMatches() > 0;
  }

  countLiveMatches() {
    let cnt = 0;
    const seen = new Set();
    for (const entry of this.scoreboardCache.values()) {
      for (const m of entry.data?.events || []) {
        if (!seen.has(m.id) && (m.status === 'live' || m.status === 'halftime')) {
          seen.add(m.id);
          cnt++;
        }
      }
    }
    return cnt;
  }

  async getLeagueMatches(leagueId, { includeWindow = false } = {}) {
    const cacheKey = `${leagueId}:${includeWindow ? 'window' : 'current'}`;
    const existing = this.scoreboardCache.get(cacheKey);
    const now = Date.now();
    if (existing && now < existing.expiresAt) {
      return { ...existing.data, stale: false, cached: true };
    }

    try {
      const current = await this.provider.getScoreboard(leagueId);
      const eventsMap = new Map(current.events.map((e) => [e.id, e]));

      if (includeWindow) {
        // Fetch -2 to +4 days only when explicitly browsing a single league schedule
        const offsets = [-2, -1, 1, 2, 3, 4];
        const extra = await Promise.allSettled(
          offsets.map((off) => this.provider.getScoreboard(leagueId, formatDateYmd(off)))
        );
        for (const res of extra) {
          if (res.status === 'fulfilled') {
            for (const ev of res.value.events) {
              if (!eventsMap.has(ev.id)) eventsMap.set(ev.id, ev);
            }
          }
        }
      }

      const merged = {
        league: current.league,
        seasonName: current.seasonName,
        events: [...eventsMap.values()].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()),
      };

      const hasLive = merged.events.some((e) => e.status === 'live' || e.status === 'halftime');
      const ttl = hasLive ? 25_000 : includeWindow ? 300_000 : 90_000;

      this.scoreboardCache.set(cacheKey, {
        data: merged,
        fetchedAt: new Date().toISOString(),
        expiresAt: now + ttl,
      });

      this.lastSuccessfulUpdate = new Date().toISOString();
      this.providerStatus = 'online';
      this.lastError = null;

      this.processScoreboardDiffs(merged.events);
      return { ...merged, stale: false, cached: false };
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : 'External provider unavailable';
      this.providerStatus = existing ? 'degraded' : 'offline';
      if (existing) {
        return { ...existing.data, stale: true, cached: true, error: this.lastError };
      }
      throw err;
    }
  }

  async getAllLiveMatches({ league = 'all', status = 'all' } = {}) {
    const targetLeagues = league !== 'all' ? [league] : FLAGSHIP_LEAGUES;
    const includeWindow = league !== 'all';

    const results = await Promise.allSettled(
      targetLeagues.map((lg) => this.getLeagueMatches(lg, { includeWindow }))
    );

    const allEvents = [];
    let anyStale = false;
    let allFailed = true;
    let firstError = null;

    for (const r of results) {
      if (r.status === 'fulfilled') {
        allFailed = false;
        if (r.value.stale) anyStale = true;
        allEvents.push(...r.value.events);
      } else if (!firstError) {
        firstError = r.reason?.message || 'Provider error';
      }
    }

    if (allFailed) {
      this.providerStatus = 'offline';
      this.lastError = firstError;
    }

    // Deduplicate and filter
    const dedup = new Map();
    for (const ev of allEvents) dedup.set(ev.id, ev);
    let list = [...dedup.values()];

    if (status === 'live') {
      list = list.filter((e) => e.status === 'live' || e.status === 'halftime');
    } else if (status === 'upcoming') {
      list = list.filter((e) => e.status === 'scheduled');
    } else if (status === 'completed') {
      list = list.filter((e) => e.status === 'completed');
    } else if (status === 'disrupted') {
      list = list.filter((e) => ['postponed', 'cancelled', 'interrupted'].includes(e.status));
    }

    // Sort: live first, then upcoming ascending, then completed descending
    const priority = (s) => (s === 'live' || s === 'halftime' ? 0 : s === 'scheduled' ? 1 : s === 'interrupted' ? 2 : 3);
    list.sort((a, b) => {
      const pa = priority(a.status);
      const pb = priority(b.status);
      if (pa !== pb) return pa - pb;
      if (pa === 3) return new Date(b.date).getTime() - new Date(a.date).getTime();
      return new Date(a.date).getTime() - new Date(b.date).getTime();
    });

    return {
      matches: list,
      stale: anyStale,
      offline: allFailed,
      meta: this.getMetaState(),
    };
  }

  async getMatchDetail(leagueId, matchId) {
    const key = `${leagueId}:${matchId}`;
    const existing = this.matchDetailCache.get(key);
    const now = Date.now();
    if (existing && now < existing.expiresAt) {
      return { match: existing.data, stale: false, cached: true, meta: this.getMetaState() };
    }

    try {
      const detail = await this.provider.getMatchDetail(leagueId, matchId);
      const isLive = detail.status === 'live' || detail.status === 'halftime';
      const ttl = isLive ? 20_000 : detail.status === 'completed' ? 900_000 : 120_000;

      this.matchDetailCache.set(key, {
        data: detail,
        fetchedAt: new Date().toISOString(),
        expiresAt: now + ttl,
      });

      this.lastSuccessfulUpdate = new Date().toISOString();
      this.providerStatus = 'online';
      this.lastError = null;

      return { match: detail, stale: false, cached: false, meta: this.getMetaState() };
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : 'Failed to fetch match summary';
      this.providerStatus = existing ? 'degraded' : 'offline';
      if (existing) {
        return { match: existing.data, stale: true, cached: true, error: this.lastError, meta: this.getMetaState() };
      }
      throw err;
    }
  }

  async getLeagueHub(leagueId, season = null) {
    const stKey = `${leagueId}:${season || 'current'}`;
    const now = Date.now();

    // Check if league currently has live matches -> adjust standings refresh TTL
    const leagueBoard = this.scoreboardCache.get(`${leagueId}:current`) || this.scoreboardCache.get(`${leagueId}:window`);
    const hasLiveInLeague = leagueBoard?.data?.events?.some((e) => e.status === 'live' || e.status === 'halftime');
    const standingsTtl = hasLiveInLeague ? 90_000 : 600_000;

    let standingsResult = this.standingsCache.get(stKey);
    let stale = false;

    if (!standingsResult || now >= standingsResult.expiresAt) {
      try {
        const data = await this.provider.getStandings(leagueId, season);
        standingsResult = { data, expiresAt: now + standingsTtl };
        this.standingsCache.set(stKey, standingsResult);
        this.lastSuccessfulUpdate = new Date().toISOString();
        this.providerStatus = 'online';
      } catch (err) {
        this.lastError = err instanceof Error ? err.message : 'Standings unavailable';
        if (standingsResult) stale = true;
        else throw err;
      }
    }

    let leadersResult = this.leadersCache.get(leagueId);
    if (!leadersResult || now >= leadersResult.expiresAt) {
      try {
        const data = await this.provider.getLeaders(leagueId);
        leadersResult = { data, expiresAt: now + 900_000 };
        this.leadersCache.set(leagueId, leadersResult);
      } catch {
        // Leaders are optional for tournament formats like early UCL; fall back gracefully
        if (!leadersResult) leadersResult = { data: { topScorers: [], assistLeaders: [] }, expiresAt: now + 120_000 };
      }
    }

    // Also include fixtures for this league
    let fixtures = [];
    try {
      const board = await this.getLeagueMatches(leagueId, { includeWindow: true });
      fixtures = board.events;
      if (board.stale) stale = true;
    } catch {
      // keep empty fixtures if scoreboard failed
    }

    return {
      ...standingsResult.data,
      topScorers: leadersResult.data.topScorers,
      assistLeaders: leadersResult.data.assistLeaders,
      fixtures,
      stale,
      meta: this.getMetaState(),
    };
  }

  processScoreboardDiffs(events) {
    for (const ev of events) {
      const prev = this.previousMatchStates.get(ev.id);
      if (prev) {
        const scoreChanged =
          prev.homeScore !== ev.home.score ||
          prev.awayScore !== ev.away.score ||
          prev.status !== ev.status ||
          prev.clock !== ev.clock;

        if (scoreChanged) {
          this.broadcastSSE('match_update', {
            match: ev,
            scoreChanged: prev.homeScore !== ev.home.score || prev.awayScore !== ev.away.score,
            statusChanged: prev.status !== ev.status,
          });
        }
      }

      // Deduplicated Goal & Card notifications
      for (const km of ev.keyMoments || []) {
        if (km.kind === 'goal' || km.kind === 'red_card') {
          const eventKey = `${ev.id}:${km.clock}:${km.kind}:${km.player || ''}`;
          if (!this.seenEventKeys.has(eventKey)) {
            this.seenEventKeys.add(eventKey);
            if (prev) {
              // Only notify on newly observed events after initial seed
              this.broadcastSSE('match_event', {
                matchId: ev.id,
                leagueName: ev.leagueName,
                homeName: ev.home.name,
                awayName: ev.away.name,
                homeScore: ev.home.score,
                awayScore: ev.away.score,
                event: km,
              });
            }
          }
        }
      }

      this.previousMatchStates.set(ev.id, {
        homeScore: ev.home.score,
        awayScore: ev.away.score,
        status: ev.status,
        clock: ev.clock,
      });
    }
  }

  addSseClient(res) {
    this.sseClients.add(res);
    // Send initial snapshot right away
    this.getAllLiveMatches({ league: 'all', status: 'all' })
      .then((snap) => {
        if (!res.writableEnded) {
          res.write(`event: snapshot\ndata: ${JSON.stringify(snap)}\n\n`);
        }
      })
      .catch(() => {
        if (!res.writableEnded) {
          res.write(`event: status\ndata: ${JSON.stringify(this.getMetaState())}\n\n`);
        }
      });

    res.on('close', () => {
      this.sseClients.delete(res);
    });
  }

  broadcastSSE(eventName, payload) {
    if (!this.sseClients.size) return;
    const msg = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const client of this.sseClients) {
      if (!client.writableEnded) {
        client.write(msg);
      }
    }
  }

  startBackgroundLoop() {
    const scheduleNext = () => {
      const intervalMs = this.hasAnyLiveMatches() ? 25_000 : 90_000;
      this.pollTimer = setTimeout(async () => {
        try {
          if (this.sseClients.size > 0 || this.scoreboardCache.size > 0) {
            await this.getAllLiveMatches({ league: 'all', status: 'all' });
            this.broadcastSSE('status', this.getMetaState());
          }
        } catch {
          this.broadcastSSE('status', this.getMetaState());
        } finally {
          scheduleNext();
        }
      }, intervalMs);
      this.pollTimer.unref?.();
    };

    // Initial warm-up after 1s
    const initTimer = setTimeout(() => {
      this.getAllLiveMatches({ league: 'all', status: 'all' }).catch(() => {});
      scheduleNext();
    }, 1000);
    initTimer.unref?.();

    this.heartbeatTimer = setInterval(() => {
      if (this.sseClients.size > 0) {
        this.broadcastSSE('heartbeat', { ts: new Date().toISOString(), ...this.getMetaState() });
      }
    }, 20_000);
    this.heartbeatTimer.unref?.();
  }

  stop() {
    if (this.pollTimer) clearTimeout(this.pollTimer);
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    for (const client of this.sseClients) {
      if (!client.writableEnded) client.end?.();
    }
    this.sseClients.clear();
  }
}

export { LIVE_LEAGUES };
