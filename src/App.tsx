import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, RefreshCw, X } from 'lucide-react';
import { useClubDetailsCache, useCoreDataset } from './data/useFootballData';
import { useLiveFootballStream } from './data/useLiveFootball';
import type { Club, NavSection, SavedReport } from './types';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { OverviewSection } from './components/OverviewSection';
import { MatchesSection } from './components/MatchesSection';
import { TeamsSection } from './components/TeamsSection';
import { ScoutingSection } from './components/ScoutingSection';
import { ExplorerSection, type ExplorerMetric } from './components/ExplorerSection';
import { TacticalLabSection } from './components/TacticalLabSection';
import { ReportsSection } from './components/ReportsSection';
import { ApiExplorerSection } from './components/ApiExplorerSection';
import { SearchModal } from './components/SearchModal';

const SHORTLIST_KEY = 'pitchvision_shortlist_v1';
const REPORTS_FALLBACK_KEY = 'pitchvision_reports_fallback_v1';

export function App() {
  const { data, loading, error, reload } = useCoreDataset();
  const { clubDetails, loadingIds, fetchClubDetail } = useClubDetailsCache();
  const liveStream = useLiveFootballStream();

  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [selectedCompId, setSelectedCompId] = useState<string>('GB1');
  const [selectedSeasonId, setSelectedSeasonId] = useState<number>(2024);
  const [selectedClubId, setSelectedClubId] = useState<string>('');
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>('');
  const [selectedLiveMatch, setSelectedLiveMatch] = useState<{ leagueId: string; matchId: string } | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);

  const [shortlistIds, setShortlistIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(SHORTLIST_KEY);
      return raw ? JSON.parse(raw) : ['937958', '418560'];
    } catch {
      return ['937958', '418560'];
    }
  });

  const [reports, setReports] = useState<SavedReport[]>([]);
  const [activeReportId, setActiveReportId] = useState<string | null>(null);
  const [explorerConfig, setExplorerConfig] = useState<{
    competitionId?: string;
    seasonId?: number;
    metric?: ExplorerMetric;
    clubIds?: string[];
  }>();

  const clubsById = useMemo(() => {
    const map = new Map<string, Club>();
    if (data) {
      for (const c of data.clubs) map.set(c.id, c);
    }
    return map;
  }, [data]);

  useEffect(() => {
    try {
      localStorage.setItem(SHORTLIST_KEY, JSON.stringify(shortlistIds));
    } catch {
      // ignore storage errors
    }
  }, [shortlistIds]);

  const toggleShortlist = useCallback((playerId: string) => {
    setShortlistIds((prev) =>
      prev.includes(playerId) ? prev.filter((id) => id !== playerId) : [...prev, playerId]
    );
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/v1/reports');
        if (res.ok) {
          const json = await res.json();
          if (Array.isArray(json.data)) {
            setReports(json.data);
            return;
          }
        }
      } catch {
        // fallback below
      }
      try {
        const cached = localStorage.getItem(REPORTS_FALLBACK_KEY);
        if (cached) setReports(JSON.parse(cached));
      } catch {
        // ignore
      }
    })();
  }, []);

  const handleSaveReport = useCallback(
    async (input: {
      kind: SavedReport['kind'];
      title: string;
      author?: string;
      summary: string;
      payload: Record<string, unknown>;
    }): Promise<SavedReport | null> => {
      try {
        const res = await fetch('/api/v1/reports', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        });
        if (res.ok) {
          const json = await res.json();
          const saved: SavedReport = json.data;
          setReports((prev) => [saved, ...prev]);
          setActiveReportId(saved.id);
          return saved;
        }
      } catch {
        // offline fallback
      }
      const fallback: SavedReport = {
        id: `local-${Date.now().toString(36)}`,
        kind: input.kind,
        title: input.title,
        author: input.author || 'PITCHVISION Analyst',
        summary: input.summary,
        payload: input.payload,
        created_at: new Date().toISOString(),
      };
      setReports((prev) => {
        const next = [fallback, ...prev];
        try {
          localStorage.setItem(REPORTS_FALLBACK_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      setActiveReportId(fallback.id);
      return fallback;
    },
    []
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const reportId = params.get('report');
    const view = params.get('view') as NavSection | null;

    if (reportId) {
      setActiveSection('reports');
      setActiveReportId(reportId);
      fetch(`/api/v1/reports/${encodeURIComponent(reportId)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          if (j?.data) {
            setReports((prev) => (prev.some((x) => x.id === j.data.id) ? prev : [j.data, ...prev]));
          }
        })
        .catch(() => {});
    } else if (view === 'explorer') {
      setActiveSection('explorer');
      setExplorerConfig({
        competitionId: params.get('comp') || undefined,
        seasonId: params.get('season') ? Number(params.get('season')) : undefined,
        metric: (params.get('metric') as ExplorerMetric) || undefined,
        clubIds: params.get('clubs') ? params.get('clubs')!.split(',').filter(Boolean) : undefined,
      });
    }
  }, []);

  useEffect(() => {
    if (!data) return;
    if (!selectedClubId) {
      const topClub = data.clubs
        .filter((c) => c.isActiveTarget)
        .sort((a, b) => b.totalMarketValue - a.totalMarketValue)[0];
      if (topClub) setSelectedClubId(topClub.id);
    }
    if (!selectedPlayerId && data.players[0]) {
      setSelectedPlayerId(data.players[0].id);
    }
  }, [data, selectedClubId, selectedPlayerId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        !searchOpen &&
        !(
          e.target instanceof HTMLInputElement ||
          e.target instanceof HTMLTextAreaElement ||
          e.target instanceof HTMLSelectElement
        )
      ) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchOpen]);

  const handleSelectComp = (compId: string) => {
    setSelectedCompId(compId);
    const comp = data?.competitions.find((c) => c.id === compId);
    if (comp && comp.seasons.length > 0) {
      const hasCurrent = comp.seasons.some((s) => s.id === selectedSeasonId);
      if (!hasCurrent) {
        const preferred = comp.seasons.find((s) => s.id === 2024) || comp.seasons[0];
        setSelectedSeasonId(preferred.id);
      }
    }
  };

  const navigateToSection = (section: NavSection) => {
    if (section !== 'matches') setSelectedLiveMatch(null);
    setActiveSection(section);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleInspectClub = (clubId: string) => {
    setSelectedClubId(clubId);
    navigateToSection('teams');
  };

  const handleInspectPlayer = (playerId: string) => {
    setSelectedPlayerId(playerId);
    navigateToSection('scouting');
  };

  const handleOpenLiveMatch = (leagueId: string, matchId: string) => {
    setSelectedLiveMatch({ leagueId, matchId });
    setActiveSection('matches');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenReportInWorkspace = (report: SavedReport) => {
    const p = report.payload || {};
    if (report.kind === 'explorer_query') {
      setExplorerConfig({
        competitionId: p.competitionId as string | undefined,
        seasonId: p.seasonId as number | undefined,
        metric: p.metric as ExplorerMetric | undefined,
        clubIds: p.clubIds as string[] | undefined,
      });
      navigateToSection('explorer');
    } else if (report.kind === 'player_report' && typeof p.playerId === 'string') {
      handleInspectPlayer(p.playerId);
    } else if (report.kind === 'team_report' && typeof p.clubId === 'string') {
      handleInspectClub(p.clubId);
    } else if (report.kind === 'formation_setup') {
      if (typeof p.clubId === 'string') setSelectedClubId(p.clubId);
      navigateToSection('tactical');
    } else {
      navigateToSection('scouting');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#080A0D] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-10 h-10 rounded-full border-2 border-emerald-500/30 border-t-emerald-400 animate-spin mb-4" />
        <div className="font-display text-lg font-semibold text-white tracking-wide">
          PITCH<span className="text-emerald-400">VISION</span>
        </div>
        <p className="text-xs text-slate-400 mt-1">Initializing Real-Time Football Intelligence Platform...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#080A0D] flex flex-col items-center justify-center p-6 text-center">
        <div className="glass-panel rounded-xl p-8 max-w-md space-y-4">
          <AlertTriangle className="w-8 h-8 text-rose-400 mx-auto" />
          <h1 className="font-display text-xl font-bold text-white">Unable to Load Football Data</h1>
          <p className="text-xs text-slate-400">{error || 'Dataset unavailable.'}</p>
          <button
            onClick={reload}
            className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#05120C] font-semibold text-xs inline-flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry Loading
          </button>
        </div>
      </div>
    );
  }

  const activeComp = data.competitions.find((c) => c.id === selectedCompId) || data.competitions[0];
  const activeSeason = activeComp?.seasons.find((s) => s.id === selectedSeasonId) || activeComp?.seasons[0];
  const liveCount = liveStream.matches.filter((m) => m.status === 'live' || m.status === 'halftime').length;

  return (
    <div className="min-h-screen bg-[#080A0D] text-slate-100 flex flex-col">
      <Navbar
        activeSection={activeSection}
        onNavigate={navigateToSection}
        onOpenSearch={() => setSearchOpen(true)}
        shortlistCount={shortlistIds.length}
        reportsCount={reports.length}
        liveCount={liveCount}
        sseStatus={liveStream.sseStatus}
      />

      {/* Real-time Deduplicated Goal & Card Toast Stack */}
      {liveStream.alerts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 space-y-2 max-w-sm w-full px-4 sm:px-0 print:hidden">
          {liveStream.alerts.map((al) => (
            <div
              key={al.key}
              className="glass-panel rounded-xl p-3.5 border-emerald-500/40 shadow-2xl flex items-start justify-between gap-3"
            >
              <div className="text-xs space-y-0.5">
                <div className="font-semibold text-emerald-300 uppercase tracking-wider text-[10px]">
                  {al.kind === 'goal' ? 'Goal Update' : 'Red Card'} · {al.clock} · {al.leagueName}
                </div>
                <div className="font-display font-bold text-white">
                  {al.homeName} {al.homeScore ?? 0} – {al.awayScore ?? 0} {al.awayName}
                </div>
                {al.player && <div className="text-slate-300">{al.player}</div>}
              </div>
              <button
                onClick={() => liveStream.dismissAlert(al.key)}
                className="text-slate-400 hover:text-white p-0.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {activeSection === 'overview' && <HeroSection meta={data.meta} onNavigate={navigateToSection} />}

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {activeSection === 'overview' && (
          <OverviewSection
            competitions={data.competitions}
            selectedCompId={selectedCompId}
            selectedSeasonId={activeSeason?.id ?? selectedSeasonId}
            onSelectComp={handleSelectComp}
            onSelectSeason={setSelectedSeasonId}
            standings={data.standings}
            clubsById={clubsById}
            players={data.players}
            onInspectClub={handleInspectClub}
            onInspectPlayer={handleInspectPlayer}
            liveMatches={liveStream.matches}
            onOpenLiveMatch={handleOpenLiveMatch}
            onOpenMatchCentre={() => navigateToSection('matches')}
          />
        )}

        {activeSection === 'matches' && (
          <MatchesSection
            competitions={data.competitions}
            selectedCompId={selectedCompId}
            selectedSeasonId={activeSeason?.id ?? selectedSeasonId}
            onSelectComp={handleSelectComp}
            onSelectSeason={setSelectedSeasonId}
            standings={data.standings}
            clubsById={clubsById}
            onInspectClub={handleInspectClub}
            liveLeagues={liveStream.leagues}
            liveMatches={liveStream.matches}
            liveMeta={liveStream.meta}
            sseStatus={liveStream.sseStatus}
            liveStale={liveStream.stale}
            recentlyChangedIds={liveStream.recentlyChangedIds}
            fetchFilteredMatches={liveStream.fetchFilteredMatches}
            selectedLiveMatch={selectedLiveMatch}
            onSelectLiveMatch={setSelectedLiveMatch}
          />
        )}

        {activeSection === 'teams' && (
          <TeamsSection
            competitions={data.competitions}
            clubs={data.clubs}
            clubsById={clubsById}
            standings={data.standings}
            players={data.players}
            selectedClubId={selectedClubId}
            onSelectClub={setSelectedClubId}
            onInspectPlayer={handleInspectPlayer}
            onSaveReport={handleSaveReport}
          />
        )}

        {activeSection === 'scouting' && (
          <ScoutingSection
            competitions={data.competitions}
            clubsById={clubsById}
            players={data.players}
            positionBenchmarks={data.positionBenchmarks}
            selectedPlayerId={selectedPlayerId}
            onSelectPlayer={setSelectedPlayerId}
            onInspectClub={handleInspectClub}
            clubDetails={clubDetails}
            loadingClubIds={loadingIds}
            fetchClubDetail={fetchClubDetail}
            shortlistIds={shortlistIds}
            onToggleShortlist={toggleShortlist}
            onSaveReport={handleSaveReport}
          />
        )}

        {activeSection === 'explorer' && (
          <ExplorerSection
            competitions={data.competitions}
            standings={data.standings}
            clubsById={clubsById}
            initialConfig={explorerConfig}
            onInspectClub={handleInspectClub}
            onSaveReport={handleSaveReport}
          />
        )}

        {activeSection === 'tactical' && (
          <TacticalLabSection
            clubs={data.clubs}
            clubsById={clubsById}
            standings={data.standings}
            players={data.players}
            initialClubAId={selectedClubId}
            clubDetails={clubDetails}
            loadingClubIds={loadingIds}
            fetchClubDetail={fetchClubDetail}
            onInspectPlayer={handleInspectPlayer}
            onSaveReport={handleSaveReport}
          />
        )}

        {activeSection === 'reports' && (
          <ReportsSection
            reports={reports}
            activeReportId={activeReportId}
            onSelectReport={setActiveReportId}
            onCreateReport={handleSaveReport}
            onOpenReportInWorkspace={handleOpenReportInWorkspace}
          />
        )}

        {activeSection === 'api' && <ApiExplorerSection />}
      </main>

      <footer className="border-t border-white/[0.06] bg-[#07090C] py-7 print:hidden">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-400">
          <div className="space-y-1">
            <div className="font-display font-bold tracking-[0.12em] text-slate-200">
              PITCH<span className="text-emerald-400">VISION</span>
            </div>
            <p className="max-w-2xl text-[11px] text-slate-500">{data.meta.snapshotNote}</p>
          </div>
          <div className="text-[11px] text-slate-500 font-mono-num shrink-0">
            {data.meta.activeClubs} clubs · {data.meta.totalPlayers.toLocaleString()} players · Real-Time SSE + REST API v1
          </div>
        </div>
      </footer>

      <SearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        clubs={data.clubs}
        players={data.players}
        onSelectClub={handleInspectClub}
        onSelectPlayer={handleInspectPlayer}
      />
    </div>
  );
}

export default App;
