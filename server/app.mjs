import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { LIVE_LEAGUES, LiveFootballService } from './live/service.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const DEFAULT_DB_PATH = path.join(PROJECT_ROOT, 'data', 'pitchvision.db');
const DIST_DIR = path.join(PROJECT_ROOT, 'dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function jsonResponse(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    ...extraHeaders,
  });
  res.end(body);
}

function errorResponse(res, status, code, message, extraHeaders = {}) {
  return jsonResponse(res, status, { error: { code, message, status } }, extraHeaders);
}

function parsePagination(url) {
  const page = Math.max(1, Number.parseInt(url.searchParams.get('page') || '1', 10) || 1);
  const limitRaw = Number.parseInt(url.searchParams.get('limit') || '25', 10) || 25;
  const limit = Math.min(200, Math.max(1, limitRaw));
  const offset = (page - 1) * limit;
  return { page, limit, offset };
}

function readJsonBody(req, maxBytes = 256 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function csvEscape(v) {
  const s = v === null || v === undefined ? '' : String(v);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function createPitchVisionServer({
  dbPath = DEFAULT_DB_PATH,
  rateLimitMax = 240,
  rateLimitWindowMs = 60_000,
  serveStatic = true,
  liveService = null,
  enableLivePolling = true,
} = {}) {
  const db = new DatabaseSync(dbPath);
  const live = liveService || new LiveFootballService({ enablePolling: enableLivePolling });

  // Simple sliding-window rate limiter per client IP
  const rateStore = new Map();
  function checkRateLimit(req) {
    const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket.remoteAddress || 'local';
    const now = Date.now();
    let entry = rateStore.get(ip);
    if (!entry || now - entry.windowStart >= rateLimitWindowMs) {
      entry = { windowStart: now, count: 0 };
      rateStore.set(ip, entry);
    }
    entry.count++;
    const remaining = Math.max(0, rateLimitMax - entry.count);
    const resetSec = Math.ceil((entry.windowStart + rateLimitWindowMs) / 1000);
    return {
      allowed: entry.count <= rateLimitMax,
      headers: {
        'X-RateLimit-Limit': String(rateLimitMax),
        'X-RateLimit-Remaining': String(remaining),
        'X-RateLimit-Reset': String(resetSec),
      },
    };
  }

  function computePercentiles(player) {
    const pos = player.main_pos;
    const tot = db.prepare('SELECT COUNT(*) AS c FROM players WHERE main_pos = ?').get(pos).c || 1;

    const valLess = db
      .prepare('SELECT COUNT(*) AS c FROM players WHERE main_pos = ? AND market_value <= ?')
      .get(pos, player.market_value).c;
    const capsLess = db
      .prepare('SELECT COUNT(*) AS c FROM players WHERE main_pos = ? AND intl_caps <= ?')
      .get(pos, player.intl_caps).c;
    const durLess = db
      .prepare('SELECT COUNT(*) AS c FROM players WHERE main_pos = ? AND days_missed >= ?')
      .get(pos, player.days_missed).c;

    let ppgPct = null;
    if (player.top_ppg !== null && player.top_ppg !== undefined) {
      const ppgTot =
        db.prepare('SELECT COUNT(*) AS c FROM players WHERE main_pos = ? AND top_ppg IS NOT NULL').get(pos).c || 1;
      const ppgLess = db
        .prepare('SELECT COUNT(*) AS c FROM players WHERE main_pos = ? AND top_ppg IS NOT NULL AND top_ppg <= ?')
        .get(pos, player.top_ppg).c;
      ppgPct = Math.round((ppgLess / ppgTot) * 100);
    }

    let heightPct = null;
    if (player.height !== null && player.height !== undefined) {
      const hTot =
        db.prepare('SELECT COUNT(*) AS c FROM players WHERE main_pos = ? AND height IS NOT NULL').get(pos).c || 1;
      const hLess = db
        .prepare('SELECT COUNT(*) AS c FROM players WHERE main_pos = ? AND height IS NOT NULL AND height <= ?')
        .get(pos, player.height).c;
      heightPct = Math.round((hLess / hTot) * 100);
    }

    return {
      positionGroup: pos,
      sampleSize: tot,
      marketValuePct: Math.round((valLess / tot) * 100),
      intlCapsPct: Math.round((capsLess / tot) * 100),
      durabilityPct: Math.round((durLess / tot) * 100),
      ppgPct,
      heightPct,
    };
  }

  const server = http.createServer(async (req, res) => {
    const start = performance.now();
    try {
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      const pathname = url.pathname;

      if (req.method === 'OPTIONS') {
        res.writeHead(204, {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
        });
        res.end();
        return;
      }

      if (pathname.startsWith('/api/')) {
        const rl = checkRateLimit(req);
        if (!rl.allowed) {
          return errorResponse(res, 429, 'RATE_LIMIT_EXCEEDED', 'API rate limit exceeded. Retry after reset.', rl.headers);
        }

        // GET /api/v1/live/leagues
        if (req.method === 'GET' && pathname === '/api/v1/live/leagues') {
          return jsonResponse(
            res,
            200,
            { data: LIVE_LEAGUES, meta: live.getMetaState() },
            rl.headers
          );
        }

        // GET /api/v1/live/stream (Server-Sent Events)
        if (req.method === 'GET' && pathname === '/api/v1/live/stream') {
          res.writeHead(200, {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
            Connection: 'keep-alive',
            'Access-Control-Allow-Origin': '*',
            ...rl.headers,
          });
          live.addSseClient(res);
          return;
        }

        // GET /api/v1/live/matches
        if (req.method === 'GET' && pathname === '/api/v1/live/matches') {
          const league = url.searchParams.get('league') || 'all';
          const status = url.searchParams.get('status') || 'all';
          try {
            const payload = await live.getAllLiveMatches({ league, status });
            return jsonResponse(res, 200, payload, rl.headers);
          } catch (err) {
            return errorResponse(
              res,
              503,
              'LIVE_PROVIDER_UNAVAILABLE',
              err instanceof Error ? err.message : 'External football provider unreachable.',
              rl.headers
            );
          }
        }

        // GET /api/v1/live/matches/:id
        const liveMatchRe = pathname.match(/^\/api\/v1\/live\/matches\/([^/]+)$/);
        if (req.method === 'GET' && liveMatchRe) {
          const matchId = decodeURIComponent(liveMatchRe[1]);
          const league = url.searchParams.get('league') || 'eng.1';
          try {
            const payload = await live.getMatchDetail(league, matchId);
            return jsonResponse(res, 200, payload, rl.headers);
          } catch (err) {
            return errorResponse(
              res,
              502,
              'LIVE_MATCH_DETAIL_FAILED',
              err instanceof Error ? err.message : 'Failed to retrieve live match detail.',
              rl.headers
            );
          }
        }

        // GET /api/v1/live/standings
        if (req.method === 'GET' && pathname === '/api/v1/live/standings') {
          const league = url.searchParams.get('league') || 'eng.1';
          const season = url.searchParams.get('season') || null;
          try {
            const payload = await live.getLeagueHub(league, season);
            return jsonResponse(res, 200, payload, rl.headers);
          } catch (err) {
            return errorResponse(
              res,
              502,
              'LIVE_STANDINGS_FAILED',
              err instanceof Error ? err.message : 'Failed to retrieve live league standings.',
              rl.headers
            );
          }
        }

        // GET /api/v1/health
        if (req.method === 'GET' && pathname === '/api/v1/health') {
          const counts = {
            competitions: db.prepare('SELECT COUNT(*) AS c FROM competitions').get().c,
            clubs: db.prepare('SELECT COUNT(*) AS c FROM clubs WHERE is_active_target = 1').get().c,
            standings: db.prepare('SELECT COUNT(*) AS c FROM standings').get().c,
            players: db.prepare('SELECT COUNT(*) AS c FROM players').get().c,
            reports: db.prepare('SELECT COUNT(*) AS c FROM saved_reports').get().c,
          };
          return jsonResponse(
            res,
            200,
            {
              status: 'ok',
              version: '1.0.0',
              engine: 'SQLite Relational Datalake',
              counts,
              latencyMs: Number((performance.now() - start).toFixed(2)),
            },
            rl.headers
          );
        }

        // GET /api/v1/competitions
        if (req.method === 'GET' && pathname === '/api/v1/competitions') {
          const rows = db.prepare('SELECT * FROM competitions ORDER BY tier ASC, name ASC').all();
          const data = rows.map((r) => ({
            id: r.id,
            name: r.name,
            country: r.country,
            tier: r.tier,
            seasons: JSON.parse(r.seasons_json),
          }));
          return jsonResponse(res, 200, { data, count: data.length }, rl.headers);
        }

        // GET /api/v1/standings
        if (req.method === 'GET' && pathname === '/api/v1/standings') {
          const { page, limit, offset } = parsePagination(url);
          const compId = url.searchParams.get('competition_id');
          const seasonId = url.searchParams.get('season_id');
          const clubId = url.searchParams.get('club_id');
          const sortMap = {
            rank: 'COALESCE(rank, 999)',
            pts: 'pts',
            gf: 'gf',
            ga: 'ga',
            gd: 'gd',
            wins: 'wins',
            season: 'season_id',
          };
          const sortCol = sortMap[url.searchParams.get('sort') || 'rank'] || sortMap.rank;
          const order = (url.searchParams.get('order') || 'asc').toLowerCase() === 'desc' ? 'DESC' : 'ASC';

          const where = [];
          const params = [];
          if (compId) {
            where.push('comp_id = ?');
            params.push(compId);
          }
          if (seasonId) {
            where.push('season_id = ?');
            params.push(Number(seasonId));
          }
          if (clubId) {
            where.push('club_id = ?');
            params.push(clubId);
          }
          const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
          const total = db.prepare(`SELECT COUNT(*) AS c FROM standings ${whereSql}`).get(...params).c;
          const rows = db
            .prepare(`SELECT * FROM standings ${whereSql} ORDER BY ${sortCol} ${order} LIMIT ? OFFSET ?`)
            .all(...params, limit, offset);

          return jsonResponse(
            res,
            200,
            { data: rows, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
            rl.headers
          );
        }

        // GET /api/v1/teams
        if (req.method === 'GET' && pathname === '/api/v1/teams') {
          const { page, limit, offset } = parsePagination(url);
          const compId = url.searchParams.get('competition_id');
          const q = url.searchParams.get('q')?.trim();
          const minVal = url.searchParams.get('min_value');
          const activeOnly = url.searchParams.get('active_only') !== 'false';
          const sortMap = {
            market_value: 'total_market_value',
            avg_age: 'avg_age',
            squad_count: 'squad_count',
            name: 'clean_name',
          };
          const sortCol = sortMap[url.searchParams.get('sort') || 'market_value'] || 'total_market_value';
          const order = (url.searchParams.get('order') || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';

          const where = [];
          const params = [];
          if (activeOnly) {
            where.push('is_active_target = 1');
          }
          if (compId) {
            where.push('competition_id = ?');
            params.push(compId);
          }
          if (q) {
            where.push('(LOWER(clean_name) LIKE ? OR LOWER(COALESCE(country, \'\')) LIKE ?)');
            params.push(`%${q.toLowerCase()}%`, `%${q.toLowerCase()}%`);
          }
          if (minVal) {
            where.push('total_market_value >= ?');
            params.push(Number(minVal));
          }
          const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
          const total = db.prepare(`SELECT COUNT(*) AS c FROM clubs ${whereSql}`).get(...params).c;
          const rows = db
            .prepare(`SELECT * FROM clubs ${whereSql} ORDER BY ${sortCol} ${order} LIMIT ? OFFSET ?`)
            .all(...params, limit, offset)
            .map((r) => ({ ...r, children: JSON.parse(r.children_json || '[]') }));

          return jsonResponse(
            res,
            200,
            { data: rows, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
            rl.headers
          );
        }

        // GET /api/v1/teams/:id/statistics
        const teamStatsMatch = pathname.match(/^\/api\/v1\/teams\/([^/]+)\/statistics$/);
        if (req.method === 'GET' && teamStatsMatch) {
          const teamId = decodeURIComponent(teamStatsMatch[1]);
          const club = db.prepare('SELECT * FROM clubs WHERE id = ?').get(teamId);
          if (!club) {
            return errorResponse(res, 404, 'TEAM_NOT_FOUND', `Club with id '${teamId}' was not found.`, rl.headers);
          }
          const seasons = db
            .prepare('SELECT * FROM standings WHERE club_id = ? ORDER BY season_id DESC')
            .all(teamId)
            .map((s) => ({
              ...s,
              ppg: s.matches ? Number((s.pts / s.matches).toFixed(2)) : 0,
              gf_per_match: s.matches ? Number((s.gf / s.matches).toFixed(2)) : 0,
              ga_per_match: s.matches ? Number((s.ga / s.matches).toFixed(2)) : 0,
              win_rate: s.matches ? Number(((s.wins / s.matches) * 100).toFixed(1)) : 0,
            }));

          const positionalLines = db
            .prepare(
              `SELECT main_pos AS line, COUNT(*) AS player_count, SUM(market_value) AS total_value,
               ROUND(AVG(age), 1) AS avg_age, SUM(days_missed) AS total_days_missed
               FROM players WHERE club_id = ? GROUP BY main_pos`
            )
            .all(teamId);

          return jsonResponse(
            res,
            200,
            {
              team: { id: club.id, clean_name: club.clean_name, competition_id: club.competition_id },
              seasons,
              positionalLines,
            },
            rl.headers
          );
        }

        // GET /api/v1/teams/:id
        const teamMatch = pathname.match(/^\/api\/v1\/teams\/([^/]+)$/);
        if (req.method === 'GET' && teamMatch) {
          const teamId = decodeURIComponent(teamMatch[1]);
          const club = db.prepare('SELECT * FROM clubs WHERE id = ?').get(teamId);
          if (!club) {
            return errorResponse(res, 404, 'TEAM_NOT_FOUND', `Club with id '${teamId}' was not found.`, rl.headers);
          }
          const squad = db
            .prepare('SELECT * FROM players WHERE club_id = ? ORDER BY market_value DESC')
            .all(teamId);
          const latestStanding = db
            .prepare('SELECT * FROM standings WHERE club_id = ? ORDER BY season_id DESC LIMIT 1')
            .get(teamId);

          return jsonResponse(
            res,
            200,
            {
              data: {
                ...club,
                children: JSON.parse(club.children_json || '[]'),
                latestStanding: latestStanding || null,
                squad,
              },
            },
            rl.headers
          );
        }

        // GET /api/v1/players
        if (req.method === 'GET' && pathname === '/api/v1/players') {
          const { page, limit, offset } = parsePagination(url);
          const compId = url.searchParams.get('competition_id');
          const clubId = url.searchParams.get('club_id');
          const mainPos = url.searchParams.get('main_pos');
          const foot = url.searchParams.get('foot');
          const minAge = url.searchParams.get('min_age');
          const maxAge = url.searchParams.get('max_age');
          const minVal = url.searchParams.get('min_value');
          const maxVal = url.searchParams.get('max_value');
          const minCaps = url.searchParams.get('min_caps');
          const q = url.searchParams.get('q')?.trim();

          const sortMap = {
            market_value: 'market_value',
            intl_caps: 'intl_caps',
            intl_goals: 'intl_goals',
            age: 'COALESCE(age, 99)',
            days_missed: 'days_missed',
            top_ppg: 'COALESCE(top_ppg, 0)',
          };
          const sortCol = sortMap[url.searchParams.get('sort') || 'market_value'] || 'market_value';
          const order = (url.searchParams.get('order') || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';

          const where = [];
          const params = [];
          if (compId) {
            where.push('comp_id = ?');
            params.push(compId);
          }
          if (clubId) {
            where.push('club_id = ?');
            params.push(clubId);
          }
          if (mainPos) {
            where.push('main_pos = ?');
            params.push(mainPos);
          }
          if (foot) {
            where.push('foot = ?');
            params.push(foot);
          }
          if (minAge) {
            where.push('age >= ?');
            params.push(Number(minAge));
          }
          if (maxAge) {
            where.push('age <= ?');
            params.push(Number(maxAge));
          }
          if (minVal) {
            where.push('market_value >= ?');
            params.push(Number(minVal));
          }
          if (maxVal) {
            where.push('market_value <= ?');
            params.push(Number(maxVal));
          }
          if (minCaps) {
            where.push('intl_caps >= ?');
            params.push(Number(minCaps));
          }
          if (q) {
            const like = `%${q.toLowerCase()}%`;
            where.push('(LOWER(clean_name) LIKE ? OR LOWER(club_name) LIKE ? OR LOWER(COALESCE(citizenship, \'\')) LIKE ?)');
            params.push(like, like, like);
          }

          const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
          const total = db.prepare(`SELECT COUNT(*) AS c FROM players ${whereSql}`).get(...params).c;
          const rows = db
            .prepare(`SELECT * FROM players ${whereSql} ORDER BY ${sortCol} ${order} LIMIT ? OFFSET ?`)
            .all(...params, limit, offset);

          return jsonResponse(
            res,
            200,
            { data: rows, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
            rl.headers
          );
        }

        // GET /api/v1/players/:id
        const playerMatch = pathname.match(/^\/api\/v1\/players\/([^/]+)$/);
        if (req.method === 'GET' && playerMatch) {
          const playerId = decodeURIComponent(playerMatch[1]);
          const player = db.prepare('SELECT * FROM players WHERE id = ?').get(playerId);
          if (!player) {
            return errorResponse(res, 404, 'PLAYER_NOT_FOUND', `Player with id '${playerId}' was not found.`, rl.headers);
          }
          const marketHistory = db
            .prepare('SELECT date, value FROM market_values WHERE player_id = ? ORDER BY date ASC')
            .all(playerId);
          const injuries = db
            .prepare('SELECT season, reason, from_date, end_date, days, games FROM injuries WHERE player_id = ? ORDER BY from_date DESC')
            .all(playerId);
          const national = db
            .prepare('SELECT team_id, matches, goals, shirt, debut, state FROM national_performances WHERE player_id = ?')
            .all(playerId);
          const teammates = db
            .prepare('SELECT teammate_id, teammate_name, ppg, jgp, mins, in_squad FROM teammates WHERE player_id = ? ORDER BY jgp DESC, ppg DESC')
            .all(playerId);
          const percentiles = computePercentiles(player);

          return jsonResponse(
            res,
            200,
            {
              data: {
                ...player,
                percentiles,
                marketHistory,
                injuries,
                national,
                teammates,
              },
            },
            rl.headers
          );
        }

        // GET /api/v1/explorer
        if (req.method === 'GET' && pathname === '/api/v1/explorer') {
          const compId = url.searchParams.get('competition_id') || 'GB1';
          const seasonId = Number(url.searchParams.get('season_id') || '2024');
          const metric = url.searchParams.get('metric') || 'gf_per_match';
          const clubIdsParam = url.searchParams.get('club_ids');
          const format = url.searchParams.get('format') || 'json';

          const clubFilter = clubIdsParam ? clubIdsParam.split(',').map((x) => x.trim()).filter(Boolean) : [];
          let sql = `
            SELECT s.club_id, COALESCE(c.clean_name, s.club_name) AS club_name, s.comp_id, s.comp_name,
                   s.season_id, s.season_label, s.rank, s.matches, s.wins, s.draws, s.losses,
                   s.gf, s.ga, s.gd, s.pts, s.manager,
                   COALESCE(c.total_market_value, 0) AS squad_value,
                   c.avg_age AS squad_avg_age,
                   COALESCE(c.total_days_missed, 0) AS squad_days_missed
            FROM standings s
            LEFT JOIN clubs c ON c.id = s.club_id
            WHERE s.comp_id = ? AND s.season_id = ?
          `;
          const params = [compId, seasonId];
          if (clubFilter.length) {
            sql += ` AND s.club_id IN (${clubFilter.map(() => '?').join(',')})`;
            params.push(...clubFilter);
          }

          const rows = db.prepare(sql).all(...params).map((r) => {
            const mp = r.matches || 0;
            const metrics = {
              pts: r.pts,
              ppg: mp ? Number((r.pts / mp).toFixed(2)) : 0,
              gf: r.gf,
              ga: r.ga,
              gd: r.gd,
              gf_per_match: mp ? Number((r.gf / mp).toFixed(2)) : 0,
              ga_per_match: mp ? Number((r.ga / mp).toFixed(2)) : 0,
              win_pct: mp ? Number(((r.wins / mp) * 100).toFixed(1)) : 0,
              squad_value: r.squad_value,
              squad_avg_age: r.squad_avg_age || 0,
              squad_days_missed: r.squad_days_missed,
            };
            return { ...r, value: metrics[metric] ?? metrics.pts, metrics };
          });

          rows.sort((a, b) => b.value - a.value);

          if (format === 'csv') {
            const headers = ['club_id', 'club_name', 'season', 'rank', 'matches', 'wins', 'draws', 'losses', 'gf', 'ga', 'gd', 'pts', metric];
            const lines = [
              headers.join(','),
              ...rows.map((r) =>
                [r.club_id, r.club_name, r.season_label, r.rank, r.matches, r.wins, r.draws, r.losses, r.gf, r.ga, r.gd, r.pts, r.value]
                  .map(csvEscape)
                  .join(',')
              ),
            ];
            res.writeHead(200, {
              'Content-Type': 'text/csv; charset=utf-8',
              'Content-Disposition': `attachment; filename="pitchvision-${compId}-${seasonId}-${metric}.csv"`,
              'Access-Control-Allow-Origin': '*',
              ...rl.headers,
            });
            res.end(lines.join('\n'));
            return;
          }

          return jsonResponse(res, 200, { competition_id: compId, season_id: seasonId, metric, data: rows }, rl.headers);
        }

        // GET /api/v1/reports
        if (req.method === 'GET' && pathname === '/api/v1/reports') {
          const rows = db
            .prepare('SELECT id, kind, title, author, summary, payload_json, created_at FROM saved_reports ORDER BY created_at DESC LIMIT 50')
            .all()
            .map((r) => ({ ...r, payload: JSON.parse(r.payload_json) }));
          return jsonResponse(res, 200, { data: rows }, rl.headers);
        }

        // POST /api/v1/reports
        if (req.method === 'POST' && pathname === '/api/v1/reports') {
          let body;
          try {
            body = await readJsonBody(req);
          } catch (e) {
            const status = e.message === 'PAYLOAD_TOO_LARGE' ? 413 : 400;
            return errorResponse(res, status, e.message, 'Invalid JSON request body.', rl.headers);
          }
          const allowedKinds = new Set([
            'team_report',
            'player_report',
            'explorer_query',
            'formation_setup',
            'scouting_shortlist',
          ]);
          if (!body.kind || !allowedKinds.has(body.kind)) {
            return errorResponse(res, 400, 'VALIDATION_ERROR', 'Valid report kind is required.', rl.headers);
          }
          if (!body.title || typeof body.title !== 'string' || !body.title.trim()) {
            return errorResponse(res, 400, 'VALIDATION_ERROR', 'Report title is required.', rl.headers);
          }

          const id = `${body.kind.slice(0, 4)}-${crypto.randomBytes(4).toString('hex')}`;
          const createdAt = new Date().toISOString();
          const title = body.title.trim().slice(0, 180);
          const author = (body.author || 'PITCHVISION Analyst').toString().trim().slice(0, 80);
          const summary = (body.summary || '').toString().trim().slice(0, 1000);
          const payloadJson = JSON.stringify(body.payload ?? {});

          db.prepare(
            'INSERT INTO saved_reports (id, kind, title, author, summary, payload_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
          ).run(id, body.kind, title, author, summary, payloadJson, createdAt);

          return jsonResponse(
            res,
            201,
            {
              data: { id, kind: body.kind, title, author, summary, payload: body.payload ?? {}, created_at: createdAt },
            },
            rl.headers
          );
        }

        // GET /api/v1/reports/:id
        const reportMatch = pathname.match(/^\/api\/v1\/reports\/([^/]+)$/);
        if (req.method === 'GET' && reportMatch) {
          const rid = decodeURIComponent(reportMatch[1]);
          const row = db.prepare('SELECT * FROM saved_reports WHERE id = ?').get(rid);
          if (!row) {
            return errorResponse(res, 404, 'REPORT_NOT_FOUND', `Report '${rid}' was not found.`, rl.headers);
          }
          return jsonResponse(
            res,
            200,
            {
              data: {
                id: row.id,
                kind: row.kind,
                title: row.title,
                author: row.author,
                summary: row.summary,
                payload: JSON.parse(row.payload_json),
                created_at: row.created_at,
              },
            },
            rl.headers
          );
        }

        return errorResponse(res, 404, 'ENDPOINT_NOT_FOUND', `Unknown API endpoint: ${pathname}`, rl.headers);
      }

      // Static SPA Serving (when enabled)
      if (serveStatic && fs.existsSync(DIST_DIR)) {
        const relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
        const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
        let fullPath = path.join(DIST_DIR, safePath);
        if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
          fullPath = path.join(DIST_DIR, 'index.html');
        }
        const ext = path.extname(fullPath).toLowerCase();
        const ct = MIME_TYPES[ext] || 'application/octet-stream';
        res.writeHead(200, { 'Content-Type': ct });
        fs.createReadStream(fullPath).pipe(res);
        return;
      }

      errorResponse(res, 404, 'NOT_FOUND', 'Resource not found.');
    } catch (err) {
      errorResponse(res, 500, 'INTERNAL_ERROR', err instanceof Error ? err.message : 'Unexpected server error.');
    }
  });

  server.on('close', () => {
    try {
      live.stop();
    } catch {
      // already stopped
    }
    try {
      db.close();
    } catch {
      // already closed
    }
  });

  return server;
}
