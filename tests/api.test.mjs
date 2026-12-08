import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { createPitchVisionServer } from '../server/app.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.resolve(__dirname, '..', 'data', 'pitchvision.db');

async function withServer(opts, fn) {
  const server = createPitchVisionServer({ dbPath: DB_PATH, serveStatic: false, ...opts });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('GET /api/v1/health and /api/v1/competitions return valid relational payloads', async () => {
  await withServer({}, async (baseUrl) => {
    const hRes = await fetch(`${baseUrl}/api/v1/health`);
    assert.equal(hRes.status, 200);
    assert.ok(hRes.headers.get('x-ratelimit-limit'));
    const hJson = await hRes.json();
    assert.equal(hJson.status, 'ok');
    assert.equal(hJson.counts.competitions, 12);
    assert.equal(hJson.counts.players, 6079);

    const cRes = await fetch(`${baseUrl}/api/v1/competitions`);
    assert.equal(cRes.status, 200);
    const cJson = await cRes.json();
    assert.equal(cJson.count, 12);
    assert.ok(cJson.data.some((c) => c.id === 'GB1' && c.name === 'Premier League'));
  });
});

test('Teams, Standings, and Players endpoints support filtering, pagination, percentiles, and 404 contracts', async () => {
  await withServer({}, async (baseUrl) => {
    const stRes = await fetch(`${baseUrl}/api/v1/standings?competition_id=GB1&season_id=2024&limit=5`);
    assert.equal(stRes.status, 200);
    const stJson = await stRes.json();
    assert.equal(stJson.data.length, 5);
    assert.equal(stJson.pagination.total, 20);
    assert.equal(stJson.data[0].rank, 1);

    const tStats = await fetch(`${baseUrl}/api/v1/teams/${stJson.data[0].club_id}/statistics`);
    assert.equal(tStats.status, 200);
    const tStatsJson = await tStats.json();
    assert.ok(tStatsJson.seasons.length >= 1);
    assert.ok(tStatsJson.positionalLines.length >= 1);

    const pListRes = await fetch(`${baseUrl}/api/v1/players?main_pos=Attack&min_value=50000000&limit=5`);
    assert.equal(pListRes.status, 200);
    const pListJson = await pListRes.json();
    assert.ok(pListJson.data.length > 0);
    const firstId = pListJson.data[0].id;

    const pDetailRes = await fetch(`${baseUrl}/api/v1/players/${firstId}`);
    assert.equal(pDetailRes.status, 200);
    const pDetail = await pDetailRes.json();
    assert.equal(pDetail.data.id, firstId);
    assert.ok(pDetail.data.percentiles.marketValuePct >= 0);

    const errRes = await fetch(`${baseUrl}/api/v1/players/nonexistent-id-999999`);
    assert.equal(errRes.status, 404);
    const errJson = await errRes.json();
    assert.equal(errJson.error.code, 'PLAYER_NOT_FOUND');
  });
});

test('Explorer CSV export, Reports persistence, and Rate Limiting work correctly', async () => {
  await withServer({ rateLimitMax: 6 }, async (baseUrl) => {
    const expCsv = await fetch(`${baseUrl}/api/v1/explorer?competition_id=GB1&season_id=2024&metric=gf_per_match&format=csv`);
    assert.equal(expCsv.status, 200);
    assert.match(expCsv.headers.get('content-type') || '', /text\/csv/);
    const csvText = await expCsv.text();
    assert.match(csvText, /club_id,club_name,season/);

    const badPost = await fetch(`${baseUrl}/api/v1/reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'invalid_kind', title: '' }),
    });
    assert.equal(badPost.status, 400);

    const createRes = await fetch(`${baseUrl}/api/v1/reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'scouting_shortlist',
        title: 'Test U23 Wingers Shortlist',
        author: 'Automated Test',
        summary: 'Test report persistence',
        payload: { playerIds: ['937958'] },
      }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.ok(created.data.id);

    const getReport = await fetch(`${baseUrl}/api/v1/reports/${created.data.id}`);
    assert.equal(getReport.status, 200);
    const fetched = await getReport.json();
    assert.equal(fetched.data.title, 'Test U23 Wingers Shortlist');

    // Remove test artifact from SQLite DB
    const db = new DatabaseSync(DB_PATH);
    db.prepare('DELETE FROM saved_reports WHERE id = ?').run(created.data.id);
    db.close();

    // Already made 4 requests; 5th & 6th succeed, 7th triggers 429
    const r5 = await fetch(`${baseUrl}/api/v1/health`);
    assert.equal(r5.status, 200);
    const r6 = await fetch(`${baseUrl}/api/v1/health`);
    assert.equal(r6.status, 200);
    const r7 = await fetch(`${baseUrl}/api/v1/health`);
    assert.equal(r7.status, 429);
    const r7Json = await r7.json();
    assert.equal(r7Json.error.code, 'RATE_LIMIT_EXCEEDED');
  });
});
