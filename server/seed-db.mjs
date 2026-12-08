import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const CORE_PATH = path.join(PROJECT_ROOT, 'public', 'data', 'core.json');
const CLUBS_DIR = path.join(PROJECT_ROOT, 'public', 'data', 'clubs');
const DEFAULT_DB_PATH = path.join(PROJECT_ROOT, 'data', 'pitchvision.db');

export function seedDatabase(dbPath = DEFAULT_DB_PATH) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  if (fs.existsSync(dbPath)) {
    fs.unlinkSync(dbPath);
  }

  const core = JSON.parse(fs.readFileSync(CORE_PATH, 'utf8'));
  const db = new DatabaseSync(dbPath);

  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE competitions (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      country TEXT NOT NULL,
      tier INTEGER NOT NULL DEFAULT 1,
      seasons_json TEXT NOT NULL
    );

    CREATE TABLE clubs (
      id TEXT PRIMARY KEY,
      slug TEXT,
      name TEXT NOT NULL,
      clean_name TEXT NOT NULL,
      logo TEXT,
      country TEXT,
      competition_id TEXT,
      competition_name TEXT,
      division TEXT,
      is_active_target INTEGER NOT NULL DEFAULT 0,
      squad_count INTEGER NOT NULL DEFAULT 0,
      total_market_value INTEGER NOT NULL DEFAULT 0,
      avg_age REAL,
      total_days_missed INTEGER NOT NULL DEFAULT 0,
      children_json TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE standings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      club_id TEXT NOT NULL,
      club_name TEXT NOT NULL,
      comp_id TEXT NOT NULL,
      comp_name TEXT NOT NULL,
      season_id INTEGER NOT NULL,
      season_label TEXT NOT NULL,
      rank INTEGER,
      matches INTEGER NOT NULL DEFAULT 0,
      wins INTEGER NOT NULL DEFAULT 0,
      draws INTEGER NOT NULL DEFAULT 0,
      losses INTEGER NOT NULL DEFAULT 0,
      gf INTEGER NOT NULL DEFAULT 0,
      ga INTEGER NOT NULL DEFAULT 0,
      gd INTEGER NOT NULL DEFAULT 0,
      pts INTEGER NOT NULL DEFAULT 0,
      manager TEXT,
      UNIQUE(club_id, comp_id, season_id)
    );

    CREATE TABLE players (
      id TEXT PRIMARY KEY,
      slug TEXT,
      name TEXT NOT NULL,
      clean_name TEXT NOT NULL,
      img TEXT,
      dob TEXT,
      age INTEGER,
      birth_place TEXT,
      birth_country TEXT,
      height INTEGER,
      citizenship TEXT,
      pos TEXT NOT NULL,
      main_pos TEXT NOT NULL,
      foot TEXT,
      club_id TEXT,
      club_name TEXT,
      comp_id TEXT,
      joined TEXT,
      contract_expires TEXT,
      outfitter TEXT,
      agent TEXT,
      on_loan_from TEXT,
      market_value INTEGER NOT NULL DEFAULT 0,
      market_value_date TEXT,
      intl_caps INTEGER NOT NULL DEFAULT 0,
      intl_goals INTEGER NOT NULL DEFAULT 0,
      days_missed INTEGER NOT NULL DEFAULT 0,
      games_missed INTEGER NOT NULL DEFAULT 0,
      top_ppg REAL
    );

    CREATE TABLE market_values (
      player_id TEXT NOT NULL,
      date TEXT NOT NULL,
      value INTEGER NOT NULL,
      PRIMARY KEY(player_id, date)
    );

    CREATE TABLE injuries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      player_id TEXT NOT NULL,
      season TEXT,
      reason TEXT NOT NULL,
      from_date TEXT,
      end_date TEXT,
      days INTEGER NOT NULL DEFAULT 0,
      games INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE national_performances (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      player_id TEXT NOT NULL,
      team_id TEXT NOT NULL,
      matches INTEGER NOT NULL DEFAULT 0,
      goals INTEGER NOT NULL DEFAULT 0,
      shirt INTEGER,
      debut TEXT,
      state TEXT
    );

    CREATE TABLE teammates (
      player_id TEXT NOT NULL,
      teammate_id TEXT NOT NULL,
      teammate_name TEXT NOT NULL,
      ppg REAL,
      jgp INTEGER NOT NULL DEFAULT 0,
      mins INTEGER,
      in_squad INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY(player_id, teammate_id)
    );

    CREATE TABLE position_benchmarks (
      main_pos TEXT PRIMARY KEY,
      count INTEGER NOT NULL,
      avg_value INTEGER NOT NULL,
      median_value INTEGER NOT NULL,
      p90_value INTEGER NOT NULL,
      max_value INTEGER NOT NULL,
      avg_caps REAL NOT NULL,
      max_caps INTEGER NOT NULL,
      avg_height REAL NOT NULL,
      avg_days_missed REAL NOT NULL,
      avg_top_ppg REAL NOT NULL
    );

    CREATE TABLE saved_reports (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      author TEXT,
      summary TEXT,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX idx_standings_comp_season ON standings(comp_id, season_id, rank);
    CREATE INDEX idx_standings_club ON standings(club_id, season_id);
    CREATE INDEX idx_players_club ON players(club_id);
    CREATE INDEX idx_players_comp_pos ON players(comp_id, main_pos, market_value DESC);
    CREATE INDEX idx_injuries_player ON injuries(player_id);
    CREATE INDEX idx_national_player ON national_performances(player_id);
  `);

  db.exec('BEGIN TRANSACTION');

  const insComp = db.prepare(
    'INSERT INTO competitions (id, name, country, tier, seasons_json) VALUES (?, ?, ?, ?, ?)'
  );
  for (const c of core.competitions) {
    insComp.run(c.id, c.name, c.country, c.tier, JSON.stringify(c.seasons));
  }

  const insClub = db.prepare(`
    INSERT INTO clubs (
      id, slug, name, clean_name, logo, country, competition_id, competition_name,
      division, is_active_target, squad_count, total_market_value, avg_age,
      total_days_missed, children_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const cl of core.clubs) {
    insClub.run(
      cl.id,
      cl.slug || '',
      cl.name,
      cl.cleanName,
      cl.logo,
      cl.country,
      cl.competitionId,
      cl.competitionName,
      cl.division,
      cl.isActiveTarget ? 1 : 0,
      cl.squadCount || 0,
      cl.totalMarketValue || 0,
      cl.avgAge,
      cl.totalDaysMissed || 0,
      JSON.stringify(cl.children || [])
    );
  }

  const insStand = db.prepare(`
    INSERT OR REPLACE INTO standings (
      club_id, club_name, comp_id, comp_name, season_id, season_label,
      rank, matches, wins, draws, losses, gf, ga, gd, pts, manager
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const s of core.standings) {
    insStand.run(
      s.clubId,
      s.clubName,
      s.compId,
      s.compName,
      s.seasonId,
      s.seasonLabel,
      s.rank,
      s.matches,
      s.wins,
      s.draws,
      s.losses,
      s.gf,
      s.ga,
      s.gd,
      s.pts,
      s.manager
    );
  }

  const insPlayer = db.prepare(`
    INSERT INTO players (
      id, slug, name, clean_name, img, dob, age, birth_place, birth_country,
      height, citizenship, pos, main_pos, foot, club_id, club_name, comp_id,
      joined, contract_expires, outfitter, agent, on_loan_from, market_value,
      market_value_date, intl_caps, intl_goals, days_missed, games_missed, top_ppg
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const p of core.players) {
    insPlayer.run(
      p.id,
      p.slug,
      p.name,
      p.cleanName,
      p.img,
      p.dob,
      p.age,
      p.birthPlace,
      p.birthCountry,
      p.height,
      p.citizenship,
      p.pos,
      p.mainPos,
      p.foot,
      p.clubId,
      p.clubName,
      p.compId,
      p.joined,
      p.contractExpires,
      p.outfitter,
      p.agent,
      p.onLoanFrom,
      p.marketValue || 0,
      p.marketValueDate,
      p.intlCaps || 0,
      p.intlGoals || 0,
      p.daysMissed || 0,
      p.gamesMissed || 0,
      p.topPpg
    );
  }

  const insBm = db.prepare(`
    INSERT INTO position_benchmarks (
      main_pos, count, avg_value, median_value, p90_value, max_value,
      avg_caps, max_caps, avg_height, avg_days_missed, avg_top_ppg
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const [pos, b] of Object.entries(core.positionBenchmarks)) {
    insBm.run(
      pos,
      b.count,
      b.avgValue,
      b.medianValue,
      b.p90Value,
      b.maxValue,
      b.avgCaps,
      b.maxCaps,
      b.avgHeight,
      b.avgDaysMissed,
      b.avgTopPpg
    );
  }

  const insMv = db.prepare('INSERT OR IGNORE INTO market_values (player_id, date, value) VALUES (?, ?, ?)');
  const insInj = db.prepare(
    'INSERT INTO injuries (player_id, season, reason, from_date, end_date, days, games) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  const insNat = db.prepare(
    'INSERT INTO national_performances (player_id, team_id, matches, goals, shirt, debut, state) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  const insTm = db.prepare(
    'INSERT OR IGNORE INTO teammates (player_id, teammate_id, teammate_name, ppg, jgp, mins, in_squad) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );

  const clubFiles = fs.readdirSync(CLUBS_DIR).filter((f) => f.endsWith('.json'));
  for (const file of clubFiles) {
    const detail = JSON.parse(fs.readFileSync(path.join(CLUBS_DIR, file), 'utf8'));
    for (const [pid, pd] of Object.entries(detail.players || {})) {
      for (const [d, v] of pd.marketHistory || []) {
        insMv.run(pid, d, v);
      }
      for (const inj of pd.injuries || []) {
        insInj.run(pid, inj.season, inj.reason, inj.from, inj.end, inj.days || 0, inj.games || 0);
      }
      for (const nat of pd.national || []) {
        insNat.run(pid, nat.teamId, nat.matches || 0, nat.goals || 0, nat.shirt, nat.debut, nat.state);
      }
      for (const tm of pd.teammates || []) {
        insTm.run(pid, tm.id, tm.name, tm.ppg, tm.jgp || 0, tm.mins, tm.inSquad ? 1 : 0);
      }
    }
  }

  // Seed one verified example public analysis report
  const insReport = db.prepare(`
    INSERT INTO saved_reports (id, kind, title, author, summary, payload_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insReport.run(
    'pl-2425-efficiency',
    'explorer_query',
    'Premier League 24/25 — Points vs. Scoring Output',
    'PITCHVISION Editorial',
    'Verified 38-match Premier League 2024/25 standings comparison highlighting top-flight scoring rate and goal differential leaders.',
    JSON.stringify({
      competitionId: 'GB1',
      seasonId: 2024,
      metric: 'gf_per_match',
      clubIds: ['31', '11', '281', '631', '762', '405'],
    }),
    '2025-10-01T12:00:00.000Z'
  );

  db.exec('COMMIT');

  const counts = {
    competitions: db.prepare('SELECT COUNT(*) AS c FROM competitions').get().c,
    clubs: db.prepare('SELECT COUNT(*) AS c FROM clubs').get().c,
    standings: db.prepare('SELECT COUNT(*) AS c FROM standings').get().c,
    players: db.prepare('SELECT COUNT(*) AS c FROM players').get().c,
    marketValues: db.prepare('SELECT COUNT(*) AS c FROM market_values').get().c,
    injuries: db.prepare('SELECT COUNT(*) AS c FROM injuries').get().c,
    teammates: db.prepare('SELECT COUNT(*) AS c FROM teammates').get().c,
  };

  db.close();
  return counts;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const counts = seedDatabase();
  console.log('Seeded SQLite database:', counts);
}
