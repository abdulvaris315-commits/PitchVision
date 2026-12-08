export type NavSection =
  | 'overview'
  | 'matches'
  | 'teams'
  | 'scouting'
  | 'explorer'
  | 'tactical'
  | 'reports'
  | 'api';

export interface SeasonSummary {
  id: number;
  label: string;
  maxMatches: number;
  teams: number;
}

export interface Competition {
  id: string;
  name: string;
  country: string;
  tier: number;
  seasons: SeasonSummary[];
}

export interface ClubChild {
  id: string;
  name: string;
}

export interface Club {
  id: string;
  slug: string;
  name: string;
  cleanName: string;
  logo: string;
  country: string | null;
  competitionId: string | null;
  competitionName: string | null;
  division: string | null;
  isActiveTarget: boolean;
  squadCount: number;
  totalMarketValue: number;
  avgAge: number | null;
  totalDaysMissed: number;
  children: ClubChild[];
}

export interface StandingRow {
  clubId: string;
  clubName: string;
  compId: string;
  compName: string;
  seasonId: number;
  seasonLabel: string;
  rank: number | null;
  matches: number;
  wins: number;
  draws: number;
  losses: number;
  gf: number;
  ga: number;
  gd: number;
  pts: number;
  manager: string | null;
}

export interface PlayerSummary {
  id: string;
  slug: string;
  name: string;
  cleanName: string;
  img: string | null;
  dob: string | null;
  age: number | null;
  birthPlace: string | null;
  birthCountry: string | null;
  height: number | null;
  citizenship: string | null;
  pos: string;
  mainPos: string;
  foot: string | null;
  clubId: string;
  clubName: string;
  compId: string | null;
  joined: string | null;
  contractExpires: string | null;
  outfitter: string | null;
  agent: string | null;
  onLoanFrom: string | null;
  marketValue: number;
  marketValueDate: string | null;
  intlCaps: number;
  intlGoals: number;
  daysMissed: number;
  gamesMissed: number;
  topPpg: number | null;
}

export interface PositionBenchmark {
  count: number;
  avgValue: number;
  medianValue: number;
  p90Value: number;
  maxValue: number;
  avgCaps: number;
  maxCaps: number;
  avgHeight: number;
  avgDaysMissed: number;
  avgTopPpg: number;
}

export interface CoreDataset {
  meta: {
    source: string;
    snapshotNote: string;
    generatedAt: string;
    totalPlayers: number;
    totalClubs: number;
    activeClubs: number;
    totalStandingsRows: number;
  };
  competitions: Competition[];
  clubs: Club[];
  standings: StandingRow[];
  players: PlayerSummary[];
  positionBenchmarks: Record<string, PositionBenchmark>;
}

export interface InjuryRecord {
  season: string;
  reason: string;
  from: string | null;
  end: string | null;
  days: number;
  games: number;
}

export interface NationalRecord {
  teamId: string;
  matches: number;
  goals: number;
  shirt: number | null;
  debut: string | null;
  state: string | null;
}

export interface TeammateRecord {
  id: string;
  name: string;
  ppg: number | null;
  jgp: number;
  mins: number | null;
  inSquad: boolean;
}

export interface PlayerDetailData {
  marketHistory: [string, number][];
  injuries: InjuryRecord[];
  national: NationalRecord[];
  teammates: TeammateRecord[];
}

export interface ClubDetailPayload {
  clubId: string;
  players: Record<string, PlayerDetailData>;
}

export interface SavedReport {
  id: string;
  kind: 'team_report' | 'player_report' | 'explorer_query' | 'formation_setup' | 'scouting_shortlist';
  title: string;
  author: string;
  summary: string;
  payload: Record<string, unknown>;
  created_at: string;
}

export interface FormationSlot {
  slotId: string;
  label: string;
  role: string;
  x: number;
  y: number;
  playerId: string | null;
}

export type LiveMatchStatus =
  | 'live'
  | 'halftime'
  | 'completed'
  | 'scheduled'
  | 'postponed'
  | 'cancelled'
  | 'interrupted';

export interface LiveLeague {
  id: string;
  tmId: string;
  fdCode: string;
  name: string;
  country: string;
}

export interface LiveMoment {
  id: string;
  clock: string;
  kind: 'goal' | 'red_card' | 'yellow_card' | 'other';
  teamId: string | null;
  player: string | null;
  assist: string | null;
  text: string;
}

export interface LiveMatchCard {
  id: string;
  leagueId: string;
  leagueName: string;
  country: string;
  date: string;
  status: LiveMatchStatus;
  statusDetail: string;
  clock: string;
  venue: string | null;
  home: {
    id: string;
    name: string;
    shortName: string;
    logo: string | null;
    score: number | null;
    form: string | null;
    record: string | null;
  };
  away: {
    id: string;
    name: string;
    shortName: string;
    logo: string | null;
    score: number | null;
    form: string | null;
    record: string | null;
  };
  keyMoments: LiveMoment[];
}

export interface LiveTeamStats {
  possessionPct: number | null;
  totalShots: number | null;
  shotsOnTarget: number | null;
  corners: number | null;
  fouls: number | null;
  yellowCards: number | null;
  redCards: number | null;
  offsides: number | null;
  saves: number | null;
  accuratePasses: number | null;
  totalPasses: number | null;
  passAccuracyPct: number | null;
  expectedGoals: number | null;
}

export interface LiveLineupPlayer {
  id: string;
  name: string;
  shortName: string;
  jersey: string | null;
  position: string;
  starter: boolean;
  formationPlace: number | null;
  subbedIn: boolean;
  subbedOut: boolean;
  stats: {
    goals: number | null;
    assists: number | null;
    shots: number | null;
    shotsOnTarget: number | null;
    foulsCommitted: number | null;
    yellowCards: number | null;
    redCards: number | null;
    saves: number | null;
  };
}

export interface LiveLineup {
  formation: string | null;
  starters: LiveLineupPlayer[];
  substitutes: LiveLineupPlayer[];
}

export interface LiveTimelineEvent {
  id: string;
  clock: string;
  clockSeconds: number | null;
  period: number | null;
  kind: string;
  typeText: string;
  text: string;
  teamId: string | null;
  teamName: string | null;
  primaryPlayer: string | null;
  secondaryPlayer: string | null;
  scoringPlay: boolean;
  shotCoords: { x: number; y: number; targetX: number; targetY: number } | null;
}

export interface LiveMatchDetail {
  id: string;
  leagueId: string;
  leagueName: string;
  date: string | null;
  status: LiveMatchStatus;
  statusDetail: string;
  clock: string;
  venue: string | null;
  attendance: number | null;
  referee: string | null;
  home: {
    id: string;
    name: string;
    shortName: string;
    logo: string | null;
    score: number | null;
    stats: LiveTeamStats | null;
    lineup: LiveLineup | null;
    form: { id: string; opponent: string; opponentAbbr: string; score: string; result: string }[];
  };
  away: {
    id: string;
    name: string;
    shortName: string;
    logo: string | null;
    score: number | null;
    stats: LiveTeamStats | null;
    lineup: LiveLineup | null;
    form: { id: string; opponent: string; opponentAbbr: string; score: string; result: string }[];
  };
  timeline: LiveTimelineEvent[];
}

export interface LiveStandingEntry {
  rank: number;
  teamId: string;
  teamName: string;
  shortName: string;
  logo: string | null;
  note: string | null;
  matches: number;
  wins: number;
  draws: number;
  losses: number;
  gf: number;
  ga: number;
  gd: number;
  pts: number;
  form: string | null;
}

export interface LiveLeaderEntry {
  rank: number;
  playerId: string;
  name: string;
  shortName: string;
  teamName: string;
  teamAbbr: string;
  teamLogo: string | null;
  appearances: number;
  goals: number;
  assists: number;
  value: number;
  displayValue: string;
}

export interface LiveMetaState {
  provider: string;
  providerStatus: 'initializing' | 'online' | 'degraded' | 'offline';
  lastSuccessfulUpdate: string | null;
  lastError: string | null;
  pollingIntervalSec: number;
  liveMatchesCount: number;
}

