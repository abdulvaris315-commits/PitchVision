# PITCHVISION — Real-Time Football Intelligence Platform

**Beyond the Scoreline.** PITCHVISION combines a real-time football match centre, live league standings and statistical leaders, a multi-league scouting centre, an interactive formation builder, a custom data explorer, shareable analyst reports, and a documented REST + SSE API.

## Architecture

- **Frontend (`src/`)**: React 19 + TypeScript + Tailwind CSS v4 + custom SVG data visualizations (`AttackDefenseScatter`, `ScoutingRadarChart`, `MarketValueChart`, `SeasonTrendChart`, `TacticalPitchMap`).
- **Backend (`server/`)**: Node.js 24 HTTP server + built-in `node:sqlite` relational datalake (`server/seed-db.mjs`) + PostgreSQL DDL (`server/schema.postgres.sql`).
- **Real-Time Engine (`server/live/`)**: Provider-independent adapter (`EspnSoccerProvider` by default; optional `FOOTBALL_DATA_API_KEY` server-side adapter) with TTL caching, rate-limit-aware polling, stale-cache outage fallback, and Server-Sent Events (`/api/v1/live/stream`) with deduplicated goal/card notifications.

## Running Locally (Full-Stack + Live API + SSE)

```bash
npm install
npm run seed:db
npm run build
npm start
```

Open `http://127.0.0.1:4173`.

## Automated Data Quality & API Tests

```bash
npm test
```

## Static GitHub Pages Note

GitHub Pages serves the static frontend bundle (`dist/`) via `.github/workflows/pages.yml` using the bundled Transfermarkt dataset (`public/data/core.json` and `public/data/clubs/*.json`). Live SSE match streaming and persistent SQLite `/api/v1/*` endpoints require running the Node.js server (`npm start`).
