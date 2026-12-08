-- PITCHVISION Relational Database Schema (PostgreSQL 15+ compatible)
-- Matches the SQLite runtime schema used by server/seed-db.mjs & server/app.mjs

CREATE TABLE IF NOT EXISTS competitions (
  id VARCHAR(16) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  country VARCHAR(80) NOT NULL,
  tier INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS clubs (
  id VARCHAR(24) PRIMARY KEY,
  slug VARCHAR(120),
  name VARCHAR(160) NOT NULL,
  clean_name VARCHAR(160) NOT NULL,
  logo TEXT,
  country VARCHAR(80),
  competition_id VARCHAR(16) REFERENCES competitions(id),
  division VARCHAR(120),
  is_active_target BOOLEAN NOT NULL DEFAULT FALSE,
  squad_count INTEGER NOT NULL DEFAULT 0,
  total_market_value BIGINT NOT NULL DEFAULT 0,
  avg_age NUMERIC(4,1),
  total_days_missed INTEGER NOT NULL DEFAULT 0,
  children_json JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE TABLE IF NOT EXISTS standings (
  id SERIAL PRIMARY KEY,
  club_id VARCHAR(24) NOT NULL REFERENCES clubs(id),
  club_name VARCHAR(160) NOT NULL,
  comp_id VARCHAR(16) NOT NULL REFERENCES competitions(id),
  comp_name VARCHAR(120) NOT NULL,
  season_id INTEGER NOT NULL,
  season_label VARCHAR(16) NOT NULL,
  rank INTEGER,
  matches INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  draws INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  gf INTEGER NOT NULL DEFAULT 0,
  ga INTEGER NOT NULL DEFAULT 0,
  gd INTEGER NOT NULL DEFAULT 0,
  pts INTEGER NOT NULL DEFAULT 0,
  manager VARCHAR(120),
  UNIQUE (club_id, comp_id, season_id)
);

CREATE TABLE IF NOT EXISTS players (
  id VARCHAR(24) PRIMARY KEY,
  slug VARCHAR(140),
  name VARCHAR(160) NOT NULL,
  clean_name VARCHAR(160) NOT NULL,
  img TEXT,
  dob DATE,
  age INTEGER,
  birth_place VARCHAR(120),
  birth_country VARCHAR(80),
  height INTEGER,
  citizenship VARCHAR(80),
  pos VARCHAR(80) NOT NULL,
  main_pos VARCHAR(32) NOT NULL,
  foot VARCHAR(16),
  club_id VARCHAR(24) REFERENCES clubs(id),
  comp_id VARCHAR(16) REFERENCES competitions(id),
  joined DATE,
  contract_expires DATE,
  outfitter VARCHAR(80),
  agent VARCHAR(120),
  on_loan_from VARCHAR(160),
  market_value BIGINT NOT NULL DEFAULT 0,
  market_value_date DATE,
  intl_caps INTEGER NOT NULL DEFAULT 0,
  intl_goals INTEGER NOT NULL DEFAULT 0,
  days_missed INTEGER NOT NULL DEFAULT 0,
  games_missed INTEGER NOT NULL DEFAULT 0,
  top_ppg NUMERIC(4,2)
);

CREATE TABLE IF NOT EXISTS market_values (
  player_id VARCHAR(24) NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  value BIGINT NOT NULL,
  PRIMARY KEY (player_id, date)
);

CREATE TABLE IF NOT EXISTS injuries (
  id SERIAL PRIMARY KEY,
  player_id VARCHAR(24) NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  season VARCHAR(24),
  reason VARCHAR(180) NOT NULL,
  from_date DATE,
  end_date DATE,
  days INTEGER NOT NULL DEFAULT 0,
  games INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS national_performances (
  id SERIAL PRIMARY KEY,
  player_id VARCHAR(24) NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  team_id VARCHAR(24) NOT NULL,
  matches INTEGER NOT NULL DEFAULT 0,
  goals INTEGER NOT NULL DEFAULT 0,
  shirt INTEGER,
  debut DATE,
  state VARCHAR(48)
);

CREATE TABLE IF NOT EXISTS teammates (
  player_id VARCHAR(24) NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  teammate_id VARCHAR(24) NOT NULL,
  teammate_name VARCHAR(160) NOT NULL,
  ppg NUMERIC(4,2),
  jgp INTEGER NOT NULL DEFAULT 0,
  mins INTEGER,
  in_squad BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (player_id, teammate_id)
);

CREATE TABLE IF NOT EXISTS saved_reports (
  id VARCHAR(40) PRIMARY KEY,
  kind VARCHAR(40) NOT NULL,
  title VARCHAR(180) NOT NULL,
  author VARCHAR(80),
  summary TEXT,
  payload_json JSONB NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_standings_comp_season ON standings (comp_id, season_id, rank);
CREATE INDEX IF NOT EXISTS idx_players_club ON players (club_id);
CREATE INDEX IF NOT EXISTS idx_players_comp_pos_val ON players (comp_id, main_pos, market_value DESC);
