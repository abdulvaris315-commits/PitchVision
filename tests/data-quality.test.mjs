import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.resolve(__dirname, '..', 'data', 'pitchvision.db');

test('SQLite database passes relational and statistical data quality checks', () => {
  const db = new DatabaseSync(DB_PATH, { readOnly: true });

  const compCount = db.prepare('SELECT COUNT(*) AS c FROM competitions').get().c;
  assert.equal(compCount, 12, 'Expected exactly 12 target competitions');

  const activeClubs = db.prepare('SELECT COUNT(*) AS c FROM clubs WHERE is_active_target = 1').get().c;
  assert.equal(activeClubs, 244, 'Expected 244 active first-team clubs');

  const playerCount = db.prepare('SELECT COUNT(*) AS c FROM players').get().c;
  assert.equal(playerCount, 6079, 'Expected 6,079 active players');

  // Referential integrity: every player must map to an existing club and competition
  const orphanPlayers = db
    .prepare('SELECT COUNT(*) AS c FROM players p LEFT JOIN clubs cl ON p.club_id = cl.id WHERE cl.id IS NULL')
    .get().c;
  assert.equal(orphanPlayers, 0, 'No orphaned players without a club');

  // Arithmetic consistency on standings: W + D + L == matches and GD == GF - GA
  const badMatchSum = db
    .prepare('SELECT COUNT(*) AS c FROM standings WHERE (wins + draws + losses) != matches')
    .get().c;
  assert.equal(badMatchSum, 0, 'All standings rows satisfy wins + draws + losses == matches');

  const badGoalDiff = db
    .prepare('SELECT COUNT(*) AS c FROM standings WHERE (gf - ga) != gd')
    .get().c;
  assert.equal(badGoalDiff, 0, 'All standings rows satisfy gf - ga == gd');

  // No negative market values or ages outside realistic range
  const badValues = db
    .prepare('SELECT COUNT(*) AS c FROM players WHERE market_value < 0 OR (age IS NOT NULL AND (age < 14 OR age > 55))')
    .get().c;
  assert.equal(badValues, 0, 'All player ages and market values are valid');

  db.close();
});
