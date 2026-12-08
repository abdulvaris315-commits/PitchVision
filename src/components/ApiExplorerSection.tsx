import { useState } from 'react';
import { Code2, Play, Server, ShieldAlert } from 'lucide-react';

interface EndpointSpec {
  id: string;
  method: 'GET' | 'POST';
  path: string;
  defaultQuery: string;
  summary: string;
  params: string[];
}

const ENDPOINTS: EndpointSpec[] = [
  {
    id: 'live_matches',
    method: 'GET',
    path: '/api/v1/live/matches',
    defaultQuery: '/api/v1/live/matches?league=all&status=all',
    summary: 'Normalized live, upcoming, completed, and disrupted matches across flagship competitions (cached + rate-limited).',
    params: ['league (all|eng.1|uefa.champions|esp.1|ger.1|ita.1|fra.1)', 'status (all|live|upcoming|completed|disrupted)'],
  },
  {
    id: 'live_match_detail',
    method: 'GET',
    path: '/api/v1/live/matches/:id',
    defaultQuery: '/api/v1/live/matches/401879212?league=eng.1',
    summary: 'Full match telemetry: timeline events, team stats, starting formations, lineups, player stats, and goal shot coordinates.',
    params: [':id (match_id)', 'league (e.g. eng.1, uefa.champions)'],
  },
  {
    id: 'live_standings',
    method: 'GET',
    path: '/api/v1/live/standings',
    defaultQuery: '/api/v1/live/standings?league=eng.1',
    summary: 'Live league standings, available seasons, top scorers, assist leaders, and schedule window.',
    params: ['league (e.g. eng.1, esp.1)', 'season (optional year)'],
  },
  {
    id: 'health',
    method: 'GET',
    path: '/api/v1/health',
    defaultQuery: '/api/v1/health',
    summary: 'Service status, relational row counts, and query latency.',
    params: [],
  },
  {
    id: 'competitions',
    method: 'GET',
    path: '/api/v1/competitions',
    defaultQuery: '/api/v1/competitions',
    summary: 'Lists all 12 tracked competitions and their available seasons.',
    params: [],
  },
  {
    id: 'standings',
    method: 'GET',
    path: '/api/v1/standings',
    defaultQuery: '/api/v1/standings?competition_id=GB1&season_id=2024&limit=10',
    summary: 'Paginated competition-season standings with manager and match rates.',
    params: ['competition_id', 'season_id', 'club_id', 'sort (rank|pts|gf|ga|gd)', 'order (asc|desc)', 'page', 'limit'],
  },
  {
    id: 'teams',
    method: 'GET',
    path: '/api/v1/teams',
    defaultQuery: '/api/v1/teams?competition_id=ES1&sort=market_value&limit=10',
    summary: 'Filterable list of active clubs with squad valuations and average age.',
    params: ['competition_id', 'q', 'min_value', 'sort (market_value|avg_age|squad_count|name)', 'page', 'limit'],
  },
  {
    id: 'team_stats',
    method: 'GET',
    path: '/api/v1/teams/:id/statistics',
    defaultQuery: '/api/v1/teams/418/statistics',
    summary: 'Multi-season per-match efficiency rates and positional valuation breakdown for a club.',
    params: [':id (club_id, e.g. 418 = Real Madrid, 11 = Arsenal FC)'],
  },
  {
    id: 'players',
    method: 'GET',
    path: '/api/v1/players',
    defaultQuery: '/api/v1/players?main_pos=Attack&min_value=100000000&sort=market_value&limit=10',
    summary: 'Scouting query endpoint with multi-criteria filtering, sorting, and pagination.',
    params: ['competition_id', 'club_id', 'main_pos', 'foot', 'min_age', 'max_age', 'min_value', 'min_caps', 'q', 'sort', 'page', 'limit'],
  },
  {
    id: 'player_detail',
    method: 'GET',
    path: '/api/v1/players/:id',
    defaultQuery: '/api/v1/players/937958',
    summary: 'Player dossier with within-position percentiles, market curve, injuries, and teammates.',
    params: [':id (player_id, e.g. 937958 = Lamine Yamal, 418560 = Erling Haaland)'],
  },
  {
    id: 'explorer',
    method: 'GET',
    path: '/api/v1/explorer',
    defaultQuery: '/api/v1/explorer?competition_id=GB1&season_id=2024&metric=gf_per_match',
    summary: 'Analytical club query across custom metrics; supports format=csv for CSV export.',
    params: ['competition_id', 'season_id', 'metric', 'club_ids (comma-separated)', 'format (json|csv)'],
  },
  {
    id: 'reports',
    method: 'GET',
    path: '/api/v1/reports',
    defaultQuery: '/api/v1/reports',
    summary: 'Lists saved My Analysis community & scouting reports (POST /api/v1/reports to publish).',
    params: [],
  },
];

export function ApiExplorerSection() {
  const [selectedId, setSelectedId] = useState<string>('players');
  const spec = ENDPOINTS.find((e) => e.id === selectedId) || ENDPOINTS[0];
  const [requestPath, setRequestPath] = useState(spec.defaultQuery);
  const [snippetTab, setSnippetTab] = useState<'curl' | 'js' | 'python'>('curl');
  const [loading, setLoading] = useState(false);
  const [responseState, setResponseState] = useState<{
    status: number;
    latencyMs: number;
    rateLimit: string | null;
    body: string;
  } | null>(null);

  const selectEndpoint = (ep: EndpointSpec) => {
    setSelectedId(ep.id);
    setRequestPath(ep.defaultQuery);
    setResponseState(null);
  };

  const runLiveRequest = async () => {
    setLoading(true);
    const t0 = performance.now();
    try {
      const res = await fetch(requestPath);
      const latencyMs = Math.round(performance.now() - t0);
      const ct = res.headers.get('content-type') || '';
      const raw = await res.text();
      let formatted = raw;
      if (ct.includes('application/json')) {
        try {
          formatted = JSON.stringify(JSON.parse(raw), null, 2);
        } catch {
          // keep raw
        }
      }
      const limit = res.headers.get('x-ratelimit-limit');
      const rem = res.headers.get('x-ratelimit-remaining');
      setResponseState({
        status: res.status,
        latencyMs,
        rateLimit: limit && rem ? `${rem} / ${limit} remaining` : null,
        body: formatted.slice(0, 8000),
      });
    } catch (err) {
      setResponseState({
        status: 0,
        latencyMs: 0,
        rateLimit: null,
        body: err instanceof Error ? err.message : 'Request failed (ensure PITCHVISION API server is running).',
      });
    } finally {
      setLoading(false);
    }
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1:4173';
  const fullUrl = `${origin}${requestPath}`;
  const snippet =
    snippetTab === 'curl'
      ? `curl -i "${fullUrl}"`
      : snippetTab === 'js'
        ? `const res = await fetch("${fullUrl}");\nconst data = await res.json();\nconsole.log(data);`
        : `import requests\n\nres = requests.get("${fullUrl}")\nprint(res.status_code, res.json())`;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="data-surface-elevated rounded-xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-400">
            <Server className="w-4 h-4" />
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-emerald-400 font-semibold">
              PITCHVISION Public REST API v1
            </div>
            <h2 className="font-display text-2xl font-bold text-white tracking-tight">
              Developer API Explorer &amp; Documentation
            </h2>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono-num">
          <span className="px-2.5 py-1 rounded bg-white/[0.04] border border-white/10 text-slate-300">
            SQLite Runtime + PostgreSQL DDL
          </span>
          <span className="px-2.5 py-1 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
            Rate Limit: 240 req/min
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Endpoint Sidebar (4 cols) */}
        <div className="xl:col-span-4 data-surface rounded-xl overflow-hidden">
          <div className="px-4 py-3.5 border-b border-white/[0.07] font-display font-semibold text-sm text-white">
            Endpoints (/api/v1)
          </div>
          <div className="divide-y divide-white/[0.05]">
            {ENDPOINTS.map((ep) => {
              const active = ep.id === spec.id;
              return (
                <button
                  key={ep.id}
                  onClick={() => selectEndpoint(ep)}
                  className={`w-full px-4 py-3 text-left transition-colors cursor-pointer space-y-1 ${
                    active ? 'bg-emerald-500/10 border-l-2 border-emerald-400' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-center gap-2 font-mono-num text-xs">
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-semibold text-[10px]">
                      {ep.method}
                    </span>
                    <span className="text-white font-medium truncate">{ep.path}</span>
                  </div>
                  <div className="text-[11px] text-slate-400 line-clamp-2">{ep.summary}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Interactive Runner & Docs (8 cols) */}
        <div className="xl:col-span-8 space-y-6">
          <div className="data-surface rounded-xl p-5 sm:p-6 space-y-4">
            <div>
              <div className="font-mono-num text-xs text-emerald-400">{spec.method} {spec.path}</div>
              <p className="text-sm text-slate-200 mt-1">{spec.summary}</p>
            </div>

            {spec.params.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                  Supported Parameters
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {spec.params.map((prm) => (
                    <span
                      key={prm}
                      className="px-2 py-0.5 rounded bg-white/[0.04] border border-white/[0.08] font-mono-num text-[11px] text-slate-300"
                    >
                      {prm}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Live Request Bar */}
            <div className="flex flex-col sm:flex-row gap-2 pt-2">
              <input
                type="text"
                value={requestPath}
                onChange={(e) => setRequestPath(e.target.value)}
                className="flex-1 bg-[#080A0D] border border-white/15 rounded-lg px-3 py-2 text-xs font-mono-num text-white focus:outline-none focus:border-emerald-500"
              />
              <button
                onClick={runLiveRequest}
                disabled={loading}
                className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#05120C] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                <Play className="w-3.5 h-3.5" />
                {loading ? 'Running...' : 'Send Live Request'}
              </button>
            </div>

            {/* Code Snippets */}
            <div className="space-y-2 pt-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold inline-flex items-center gap-1.5">
                  <Code2 className="w-3.5 h-3.5 text-emerald-400" />
                  Request Example
                </span>
                <div className="flex gap-1 text-[11px]">
                  {(['curl', 'js', 'python'] as const).map((t) => (
                    <button
                      key={t}
                      onClick={() => setSnippetTab(t)}
                      className={`px-2 py-0.5 rounded cursor-pointer uppercase ${
                        snippetTab === t ? 'bg-emerald-500/20 text-emerald-300' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
              <pre className="bg-[#080A0D] border border-white/[0.07] rounded-lg p-3.5 text-xs font-mono-num text-slate-200 overflow-x-auto">
                {snippet}
              </pre>
            </div>

            {/* Live Response Inspector */}
            {responseState && (
              <div className="space-y-2 pt-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-num">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded font-semibold ${
                        responseState.status >= 200 && responseState.status < 300
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-rose-500/20 text-rose-300'
                      }`}
                    >
                      HTTP {responseState.status || 'ERR'}
                    </span>
                    <span className="text-slate-400">{responseState.latencyMs} ms</span>
                  </div>
                  {responseState.rateLimit && (
                    <span className="text-slate-400">RateLimit: {responseState.rateLimit}</span>
                  )}
                </div>
                <pre className="bg-[#080A0D] border border-white/[0.08] rounded-lg p-4 text-xs font-mono-num text-emerald-300/90 max-h-80 overflow-auto">
                  {responseState.body}
                </pre>
              </div>
            )}
          </div>

          {/* Error & Rate Limit Contract */}
          <div className="data-surface rounded-xl p-5 flex items-start gap-3 text-xs text-slate-300">
            <ShieldAlert className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-semibold text-white">Consistent Error &amp; Rate-Limit Contract</div>
              <p className="text-slate-400">
                All non-2xx responses return{' '}
                <code className="text-emerald-300">{`{ "error": { "code", "message", "status" } }`}</code> along with{' '}
                <code className="text-slate-200">X-RateLimit-Limit</code>,{' '}
                <code className="text-slate-200">X-RateLimit-Remaining</code>, and{' '}
                <code className="text-slate-200">X-RateLimit-Reset</code> headers. PostgreSQL relational DDL is available in{' '}
                <code className="text-slate-200">server/schema.postgres.sql</code>.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
