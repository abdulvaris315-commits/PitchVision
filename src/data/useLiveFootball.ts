import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  LiveLeaderEntry,
  LiveLeague,
  LiveMatchCard,
  LiveMatchDetail,
  LiveMetaState,
  LiveStandingEntry,
} from '../types';

export interface LiveGoalAlert {
  key: string;
  matchId: string;
  leagueName: string;
  homeName: string;
  awayName: string;
  homeScore: number | null;
  awayScore: number | null;
  clock: string;
  kind: string;
  player: string | null;
}

export function useLiveFootballStream() {
  const [leagues, setLeagues] = useState<LiveLeague[]>([]);
  const [matches, setMatches] = useState<LiveMatchCard[]>([]);
  const [meta, setMeta] = useState<LiveMetaState | null>(null);
  const [sseStatus, setSseStatus] = useState<'connecting' | 'connected' | 'offline'>('connecting');
  const [stale, setStale] = useState(false);
  const [recentlyChangedIds, setRecentlyChangedIds] = useState<Set<string>>(new Set());
  const [alerts, setAlerts] = useState<LiveGoalAlert[]>([]);
  const seenAlertKeysRef = useRef<Set<string>>(new Set());

  // Fetch supported live leagues
  useEffect(() => {
    fetch('/api/v1/live/leagues')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.data) setLeagues(j.data);
        if (j?.meta) setMeta(j.meta);
      })
      .catch(() => {});
  }, []);

  // Connect to Server-Sent Events stream
  useEffect(() => {
    let es: EventSource | null = null;
    let closed = false;

    try {
      es = new EventSource('/api/v1/live/stream');
      es.onopen = () => {
        if (!closed) setSseStatus('connected');
      };

      es.addEventListener('snapshot', (ev) => {
        if (closed) return;
        try {
          const data = JSON.parse((ev as MessageEvent).data);
          setMatches(data.matches || []);
          setStale(Boolean(data.stale));
          if (data.meta) setMeta(data.meta);
          setSseStatus(data.offline ? 'offline' : 'connected');
        } catch {
          // ignore parse error
        }
      });

      es.addEventListener('match_update', (ev) => {
        if (closed) return;
        try {
          const data = JSON.parse((ev as MessageEvent).data);
          const updated: LiveMatchCard = data.match;
          setMatches((prev) => {
            const idx = prev.findIndex((m) => m.id === updated.id);
            if (idx === -1) return [updated, ...prev];
            const next = [...prev];
            next[idx] = updated;
            return next;
          });
          if (data.scoreChanged || data.statusChanged) {
            setRecentlyChangedIds((prev) => new Set(prev).add(updated.id));
            setTimeout(() => {
              setRecentlyChangedIds((prev) => {
                const n = new Set(prev);
                n.delete(updated.id);
                return n;
              });
            }, 6000);
          }
        } catch {
          // ignore
        }
      });

      es.addEventListener('match_event', (ev) => {
        if (closed) return;
        try {
          const data = JSON.parse((ev as MessageEvent).data);
          const key = `${data.matchId}:${data.event?.clock}:${data.event?.kind}:${data.event?.player || ''}`;
          if (seenAlertKeysRef.current.has(key)) return;
          seenAlertKeysRef.current.add(key);

          const alert: LiveGoalAlert = {
            key,
            matchId: data.matchId,
            leagueName: data.leagueName,
            homeName: data.homeName,
            awayName: data.awayName,
            homeScore: data.homeScore,
            awayScore: data.awayScore,
            clock: data.event?.clock || '',
            kind: data.event?.kind || 'goal',
            player: data.event?.player || null,
          };
          setAlerts((prev) => [alert, ...prev].slice(0, 4));
          setTimeout(() => {
            setAlerts((prev) => prev.filter((a) => a.key !== key));
          }, 12_000);
        } catch {
          // ignore
        }
      });

      es.addEventListener('status', (ev) => {
        if (closed) return;
        try {
          const m: LiveMetaState = JSON.parse((ev as MessageEvent).data);
          setMeta(m);
          setStale(m.providerStatus === 'degraded');
          setSseStatus(m.providerStatus === 'offline' ? 'offline' : 'connected');
        } catch {
          // ignore
        }
      });

      es.addEventListener('heartbeat', (ev) => {
        if (closed) return;
        try {
          const m = JSON.parse((ev as MessageEvent).data);
          setMeta((prev) => ({ ...(prev || {}), ...m }));
          setSseStatus('connected');
        } catch {
          // ignore
        }
      });

      es.onerror = () => {
        if (!closed) setSseStatus('offline');
      };
    } catch {
      setSseStatus('offline');
    }

    return () => {
      closed = true;
      es?.close();
    };
  }, []);

  const fetchFilteredMatches = useCallback(async (league = 'all', status = 'all') => {
    const res = await fetch(
      `/api/v1/live/matches?league=${encodeURIComponent(league)}&status=${encodeURIComponent(status)}`
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (json.meta) setMeta(json.meta);
    setStale(Boolean(json.stale));
    return json as { matches: LiveMatchCard[]; stale: boolean; offline: boolean; meta: LiveMetaState };
  }, []);

  const dismissAlert = useCallback((key: string) => {
    setAlerts((prev) => prev.filter((a) => a.key !== key));
  }, []);

  return {
    leagues,
    matches,
    meta,
    sseStatus,
    stale,
    recentlyChangedIds,
    alerts,
    dismissAlert,
    fetchFilteredMatches,
  };
}

export function useLiveMatchDetail(leagueId: string | null, matchId: string | null) {
  const [match, setMatch] = useState<LiveMatchDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [lastFetched, setLastFetched] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!leagueId || !matchId) return;
    setLoading((prev) => (match ? prev : true));
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/live/matches/${encodeURIComponent(matchId)}?league=${encodeURIComponent(leagueId)}`
      );
      if (!res.ok) {
        const j = await res.json().catch(() => null);
        throw new Error(j?.error?.message || `HTTP ${res.status}`);
      }
      const json = await res.json();
      setMatch(json.match);
      setStale(Boolean(json.stale));
      setLastFetched(new Date().toISOString());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load match detail');
    } finally {
      setLoading(false);
    }
  }, [leagueId, matchId]);

  useEffect(() => {
    setMatch(null);
    load();
  }, [leagueId, matchId]);

  // Auto-refresh every 22s ONLY while match is live or halftime
  useEffect(() => {
    if (!match || (match.status !== 'live' && match.status !== 'halftime')) return;
    const t = setInterval(load, 22_000);
    return () => clearInterval(t);
  }, [match?.status, load]);

  return { match, loading, error, stale, lastFetched, refresh: load };
}

export function useLiveLeagueHub(leagueId: string, season: string | null) {
  const [data, setData] = useState<{
    league: { id: string; name: string };
    seasonName: string | null;
    availableSeasons: { year: number; displayName: string }[];
    standings: LiveStandingEntry[];
    topScorers: LiveLeaderEntry[];
    assistLeaders: LiveLeaderEntry[];
    fixtures: LiveMatchCard[];
    stale: boolean;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const q = season ? `&season=${encodeURIComponent(season)}` : '';
      const res = await fetch(`/api/v1/live/standings?league=${encodeURIComponent(leagueId)}${q}`);
      if (!res.ok) {
        const j = await res.json().catch(() => null);
        throw new Error(j?.error?.message || `HTTP ${res.status}`);
      }
      const json = await res.json();
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load live standings');
    } finally {
      setLoading(false);
    }
  }, [leagueId, season]);

  useEffect(() => {
    load();
  }, [load]);

  return { data, loading, error, refresh: load };
}
