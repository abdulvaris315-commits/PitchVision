import { useState } from 'react';
import {
  Check,
  Copy,
  FileText,
  Plus,
  Printer,
  ExternalLink,
} from 'lucide-react';
import type { SavedReport } from '../types';
import { formatDateShort } from '../utils/format';

interface ReportsSectionProps {
  reports: SavedReport[];
  activeReportId: string | null;
  onSelectReport: (id: string) => void;
  onCreateReport: (report: {
    kind: SavedReport['kind'];
    title: string;
    author: string;
    summary: string;
    payload: Record<string, unknown>;
  }) => Promise<SavedReport | null>;
  onOpenReportInWorkspace: (report: SavedReport) => void;
}

const KIND_LABELS: Record<SavedReport['kind'], string> = {
  explorer_query: 'Data Explorer',
  player_report: 'Scouting Dossier',
  team_report: 'Team Report',
  formation_setup: 'Tactical Setup',
  scouting_shortlist: 'Scouting Shortlist',
};

export function ReportsSection({
  reports,
  activeReportId,
  onSelectReport,
  onCreateReport,
  onOpenReportInWorkspace,
}: ReportsSectionProps) {
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('PITCHVISION Analyst');
  const [kind, setKind] = useState<SavedReport['kind']>('team_report');
  const [summary, setSummary] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const selected = reports.find((r) => r.id === activeReportId) || reports[0] || null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const saved = await onCreateReport({
      kind,
      title: title.trim(),
      author: author.trim() || 'PITCHVISION Analyst',
      summary: summary.trim(),
      payload: { createdFrom: 'my_analysis_workspace', notes: summary.trim() },
    });
    if (saved) {
      setTitle('');
      setSummary('');
      setCreating(false);
      onSelectReport(saved.id);
    }
  };

  const copyShareUrl = async (id: string) => {
    const shareUrl = `${window.location.origin}/?report=${encodeURIComponent(id)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      window.history.replaceState(null, '', `?report=${encodeURIComponent(id)}`);
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="data-surface-elevated rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
        <div>
          <div className="text-[11px] uppercase tracking-wider text-emerald-400 font-semibold">
            My Analysis &amp; Shareable Reports
          </div>
          <h2 className="font-display text-2xl font-bold text-white tracking-tight mt-0.5">
            Community &amp; Analyst Report Library
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Save analyses, add scouting notes, export print-ready PDFs, and share public report links
          </p>
        </div>

        <button
          onClick={() => setCreating((v) => !v)}
          className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#05120C] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer self-start"
        >
          <Plus className="w-4 h-4" />
          New Analysis Note
        </button>
      </div>

      {/* Create Custom Report Form */}
      {creating && (
        <form onSubmit={handleSubmit} className="data-surface rounded-xl p-5 space-y-4 print:hidden">
          <div className="font-display font-semibold text-base text-white">Create Shareable Analysis</div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="text-xs text-slate-400 flex flex-col gap-1">
              Report Title
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Arsenal vs Liverpool Tactical Depth"
                className="bg-[#090C10] border border-white/10 rounded-lg px-3 py-2 text-sm text-white"
              />
            </label>
            <label className="text-xs text-slate-400 flex flex-col gap-1">
              Report Type
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as SavedReport['kind'])}
                className="bg-[#090C10] border border-white/10 rounded-lg px-3 py-2 text-sm text-white"
              >
                <option value="team_report">Team Performance Report</option>
                <option value="player_report">Player Scouting Report</option>
                <option value="formation_setup">Tactical Formation Setup</option>
                <option value="explorer_query">Data Explorer Snapshot</option>
              </select>
            </label>
            <label className="text-xs text-slate-400 flex flex-col gap-1">
              Author / Scout Name
              <input
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                className="bg-[#090C10] border border-white/10 rounded-lg px-3 py-2 text-sm text-white"
              />
            </label>
          </div>
          <label className="block text-xs text-slate-400">
            Analytical Observations &amp; Findings
            <textarea
              rows={3}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Write verified observations based on the standings, squad valuations, or scouting metrics..."
              className="mt-1 w-full bg-[#090C10] border border-white/10 rounded-lg px-3 py-2 text-sm text-white"
            />
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="px-4 py-2 rounded-lg border border-white/10 text-xs text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#05120C] text-xs font-semibold cursor-pointer"
            >
              Publish Report
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Saved List (5 cols) */}
        <div className="xl:col-span-5 data-surface rounded-xl overflow-hidden print:hidden">
          <div className="px-5 py-4 border-b border-white/[0.07] flex items-center justify-between">
            <span className="font-display font-semibold text-base text-white">Saved Reports</span>
            <span className="font-mono-num text-xs text-slate-400">{reports.length}</span>
          </div>
          {reports.length ? (
            <div className="divide-y divide-white/[0.06] max-h-[540px] overflow-y-auto">
              {reports.map((r) => {
                const active = selected?.id === r.id;
                return (
                  <button
                    key={r.id}
                    onClick={() => onSelectReport(r.id)}
                    className={`w-full p-4 text-left transition-colors cursor-pointer space-y-1.5 ${
                      active ? 'bg-emerald-500/10 border-l-2 border-emerald-400' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="px-2 py-0.5 rounded bg-white/[0.06] text-emerald-300 font-medium">
                        {KIND_LABELS[r.kind] || r.kind}
                      </span>
                      <span className="font-mono-num text-slate-500">{formatDateShort(r.created_at)}</span>
                    </div>
                    <div className="font-display font-semibold text-sm text-white">{r.title}</div>
                    <div className="text-xs text-slate-400 line-clamp-2">{r.summary || 'No summary notes.'}</div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="p-8 text-center text-xs text-slate-400">
              No saved reports yet. Save a Scouting Dossier, Formation, or Data Explorer query to create one.
            </div>
          )}
        </div>

        {/* Printable / Shareable Report Preview (7 cols) */}
        <div className="xl:col-span-7 data-surface rounded-xl p-6 sm:p-8 space-y-6">
          {selected ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08] pb-5">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="px-2.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-medium">
                      {KIND_LABELS[selected.kind] || selected.kind}
                    </span>
                    <span className="font-mono-num text-slate-400">ID: {selected.id}</span>
                  </div>
                  <h3 className="font-display text-2xl font-bold text-white">{selected.title}</h3>
                  <div className="text-xs text-slate-400">
                    Prepared by <strong className="text-slate-200">{selected.author || 'PITCHVISION Analyst'}</strong> ·{' '}
                    {formatDateShort(selected.created_at)}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 print:hidden">
                  <button
                    onClick={() => copyShareUrl(selected.id)}
                    className="px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 text-xs text-white inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedId === selected.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-slate-300" />
                    )}
                    {copiedId === selected.id ? 'URL Copied' : 'Share URL'}
                  </button>
                  <button
                    onClick={() => window.print()}
                    className="px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 text-xs text-white inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5 text-emerald-400" />
                    PDF / Print
                  </button>
                  <button
                    onClick={() => onOpenReportInWorkspace(selected)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#05120C] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open in Workspace
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                  Executive Summary
                </div>
                <p className="text-sm text-slate-200 leading-relaxed">
                  {selected.summary || 'No executive summary provided.'}
                </p>
              </div>

              <div className="space-y-2">
                <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                  Structured Report Payload
                </div>
                <pre className="bg-[#080A0D] border border-white/[0.07] rounded-lg p-4 text-xs font-mono-num text-emerald-300/90 overflow-x-auto">
                  {JSON.stringify(selected.payload, null, 2)}
                </pre>
              </div>

              <div className="border-t border-white/[0.06] pt-4 text-[11px] text-slate-500 flex items-center justify-between">
                <span>PITCHVISION Football Intelligence Platform</span>
                <span>Verified Transfermarkt Reference Data</span>
              </div>
            </>
          ) : (
            <div className="py-12 text-center text-sm text-slate-400 flex flex-col items-center gap-2">
              <FileText className="w-6 h-6 text-slate-500" />
              Select a report to inspect, print to PDF, or share.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
