import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  BarChart3,
  ClipboardList,
  Users,
  Plus,
  Trash2,
  Download,
  RefreshCw,
  Search,
  Filter,
  CheckCircle2,
  Calendar,
  TrendingUp,
  Layers,
  Database,
  X,
  FileText,
  ExternalLink,
  FileSpreadsheet,
  Upload,
  Eye,
  Camera
} from 'lucide-react';
import {
  InterviewTrackerConfig,
  DailyUpdateLogEntry,
  CandidateTrackerEntry,
  ShortlistedCandidateItem,
  TrackerEvaluationFormData,
  TrackerSourceOption,
  TrackerRoundStatus,
  TrackerFinalStatus
} from '../../types';
import { interviewTrackerApi } from '../../services/api';
import { getSocket } from '../../services/socket';
import { useRecruitment } from '../../context/RecruitmentContext';
import { Pagination } from '../common';
import { TrackerEvaluationFormModal } from '../modals';

type TrackerTab = 'dashboard' | 'update-log' | 'candidate-tracker';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const SOURCE_OPTIONS: TrackerSourceOption[] = [
  'Naukri',
  'LinkedIn',
  'Apna',
  'Referrals',
  'Company Website',
  'Indeed',
  'Newspaper AD',
  'Other'
];

const ROUND_STATUS_OPTIONS: TrackerRoundStatus[] = [
  '',
  'Cleared',
  'Rejected',
  'Pending',
  'HOLD',
  'No Show'
];

const R2_STATUS_OPTIONS: TrackerRoundStatus[] = [
  '',
  'Cleared',
  'Rejected',
  'Pending',
  'HOLD',
  'Not Interested'
];

const FINAL_STATUS_OPTIONS: TrackerFinalStatus[] = [
  '',
  'In Pipeline (R1 Pending)',
  'R1 Cleared / R2 Pending',
  'R2 Cleared / Offer Pending',
  'Selected',
  'Joined',
  'Rejected',
  'Not Interested',
  'Hold',
  'Pending',
  'Offered Not accepted'
];

const DEFAULT_RECRUITERS = ['Satyaveer Singh'];

const LOCAL_STORAGE_KEY = 'urbangaon_interview_tracker_v1';

const getTodayIso = () => {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const toSafeNum = (val: unknown): number => {
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

const getFinalStatusBadgeClass = (status: string): string => {
  switch (status) {
    case 'Selected':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200 font-semibold';
    case 'Joined':
      return 'bg-teal-100 text-teal-800 border-teal-200 font-semibold';
    case 'Rejected':
      return 'bg-rose-100 text-rose-700 border-rose-200 font-semibold';
    case 'Not Interested':
    case 'Offered Not accepted':
      return 'bg-orange-50 text-orange-700 border-orange-200 font-medium';
    case 'In Pipeline (R1 Pending)':
      return 'bg-sky-50 text-sky-700 border-sky-200 font-medium';
    case 'R1 Cleared / R2 Pending':
      return 'bg-blue-50 text-blue-700 border-blue-200 font-medium';
    case 'R2 Cleared / Offer Pending':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200 font-medium';
    case 'Hold':
    case 'Pending':
      return 'bg-amber-50 text-amber-800 border-amber-200 font-medium';
    default:
      return 'bg-white text-slate-500 border-slate-200';
  }
};

const getRoundStatusBadgeClass = (status: string): string => {
  switch (status) {
    case 'Cleared':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 font-medium';
    case 'Rejected':
      return 'bg-rose-50 text-rose-700 border-rose-200 font-medium';
    case 'HOLD':
      return 'bg-amber-50 text-amber-700 border-amber-200 font-medium';
    case 'Pending':
      return 'bg-sky-50 text-sky-700 border-sky-200 font-medium';
    case 'No Show':
    case 'Not Interested':
      return 'bg-slate-100 text-slate-600 border-slate-200 font-medium';
    default:
      return 'bg-white text-slate-400 border-slate-200';
  }
};

interface DiagonalRatioBoxProps {
  selectedValue: number;
  totalValue: number;
  selectedTitle: string;
  totalTitle: string;
  editable?: boolean;
  onSelectedChange?: (val: number) => void;
  onTotalChange?: (val: number) => void;
  isTotalsRow?: boolean;
}

const DiagonalRatioBox: React.FC<DiagonalRatioBoxProps> = ({
  selectedValue,
  totalValue,
  selectedTitle,
  totalTitle,
  editable = false,
  onSelectedChange,
  onTotalChange,
  isTotalsRow = false
}) => {
  const exceedsTotal = totalValue > 0 && selectedValue > totalValue;

  return (
    <div
      className={`relative mx-auto w-[96px] h-[44px] rounded-lg border overflow-hidden select-none transition-colors ${exceedsTotal
        ? 'border-amber-400 bg-amber-50/30'
        : isTotalsRow
          ? 'border-slate-300 bg-white shadow-2xs'
          : 'border-slate-300/90 bg-white hover:border-blue-400'
        }`}
    >
      {/* Diagonal divider from bottom-left to top-right */}
      <svg
        className="pointer-events-none absolute inset-0 w-full h-full"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <line
          x1="0"
          y1="100"
          x2="100"
          y2="0"
          stroke={exceedsTotal ? '#f59e0b' : '#cbd5e1'}
          strokeWidth="1.6"
        />
      </svg>

      {/* Top-Left: Selected / Cleared to next round */}
      <div className="absolute top-0.5 left-1 w-[46px] h-[20px] flex items-center justify-start">
        {editable ? (
          <input
            type="number"
            min={0}
            value={selectedValue}
            title={selectedTitle}
            aria-label={selectedTitle}
            onFocus={(e) => e.target.select()}
            onChange={(e) => onSelectedChange?.(toSafeNum(e.target.value))}
            className="no-spinner w-full h-full px-1 rounded bg-transparent hover:bg-emerald-50/70 focus:bg-emerald-50 focus:outline-none focus:ring-1 focus:ring-emerald-500 text-left text-[11px] font-bold text-emerald-700"
          />
        ) : (
          <span
            title={selectedTitle}
            className="px-1 text-[11px] font-bold text-emerald-700 leading-none"
          >
            {selectedValue}
          </span>
        )}
      </div>

      {/* Bottom-Right: Total Done in this round */}
      <div className="absolute bottom-0.5 right-1 w-[46px] h-[20px] flex items-center justify-end">
        {editable ? (
          <input
            type="number"
            min={0}
            value={totalValue}
            title={totalTitle}
            aria-label={totalTitle}
            onFocus={(e) => e.target.select()}
            onChange={(e) => onTotalChange?.(toSafeNum(e.target.value))}
            className="no-spinner w-full h-full px-1 rounded bg-transparent hover:bg-blue-50/70 focus:bg-blue-50 focus:outline-none focus:ring-1 focus:ring-blue-500 text-right text-[11px] font-bold text-slate-800"
          />
        ) : (
          <span
            title={totalTitle}
            className="px-1 text-[11px] font-bold text-slate-900 leading-none"
          >
            {totalValue}
          </span>
        )}
      </div>
    </div>
  );
};

export const InterviewTracker: React.FC<{ ceoOnly?: boolean }> = ({ ceoOnly = false }) => {
  const { showToast, jobs, candidates: atsCandidates, setPreviewResumeCandidate } = useRecruitment();

  const [activeTab, setActiveTab] = useState<TrackerTab>('dashboard');
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncingAts, setIsSyncingAts] = useState(false);
  const [isSavingDb, setIsSavingDb] = useState(false);
  const [dbConnected, setDbConnected] = useState(true);
  const [filterByReportingMonth, setFilterByReportingMonth] = useState(false);

  const [config, setConfig] = useState<InterviewTrackerConfig>({
    id: 'default',
    reportingMonth: MONTHS[new Date().getMonth()] || 'November',
    reportingYear: new Date().getFullYear() || 2026,
    monthlyHiringTarget: 10
  });
  const [dailyLogs, setDailyLogs] = useState<DailyUpdateLogEntry[]>([]);
  const [candidateEntries, setCandidateEntries] = useState<CandidateTrackerEntry[]>([]);
  const lastLocalEditAtRef = useRef<number>(0);
  const inFlightSavesRef = useRef<number>(0);

  // Filters for Update Log
  const [logRecruiterFilter, setLogRecruiterFilter] = useState<string>('all');
  const [logSearch, setLogSearch] = useState<string>('');
  const [logDateFrom, setLogDateFrom] = useState<string>('');
  const [logDateTo, setLogDateTo] = useState<string>('');
  const [logPage, setLogPage] = useState<number>(1);
  const [logPageSize, setLogPageSize] = useState<number>(10);

  // Filters for Candidate Tracker
  const [candSearch, setCandSearch] = useState<string>('');
  const [candSourceFilter, setCandSourceFilter] = useState<string>('all');
  const [candStatusFilter, setCandStatusFilter] = useState<string>('all');
  const [candRecruiterFilter, setCandRecruiterFilter] = useState<string>('all');
  const [candDateField, setCandDateField] = useState<'cvReceivedDate' | 'r1InterviewDate' | 'r2InterviewDate' | 'offerJoiningDate'>('cvReceivedDate');
  const [candDateFrom, setCandDateFrom] = useState<string>('');
  const [candDateTo, setCandDateTo] = useState<string>('');
  const [candPage, setCandPage] = useState<number>(1);
  const [candPageSize, setCandPageSize] = useState<number>(10);

  // Shortlisted Candidates Popup State (always open inline for CEO-only view)
  const [shortlistModalTarget, setShortlistModalTarget] = useState<{ mode: 'row'; logId: string } | { mode: 'all' } | null>(
    ceoOnly ? { mode: 'all' } : null
  );
  const [uploadingCvId, setUploadingCvId] = useState<string | null>(null);
  const [uploadingPhotoId, setUploadingPhotoId] = useState<string | null>(null);
  const [cvPreviewTarget, setCvPreviewTarget] = useState<{
    name: string;
    fileName: string;
    mime: string;
    blobUrl: string;
    docxHtml?: string;
    loading?: boolean;
  } | null>(null);
  const [activeEvalTarget, setActiveEvalTarget] = useState<{
    id: string;
    sourceType: 'dailyLog' | 'candidateTracker';
    logId?: string;
    trackerId?: string;
    name: string;
    position?: string;
    phone?: string;
    email?: string;
    evaluationFormData?: TrackerEvaluationFormData;
    atsCandidate?: (typeof atsCandidates)[number];
  } | null>(null);
  const [newShortlistDraft, setNewShortlistDraft] = useState<{
    candidateId: string;
    name: string;
    position: string;
    phone: string;
    cvGdriveUrl: string;
    resumeCvId: string;
    resumeUrl: string;
    resumeFileName: string;
    resumeFileData: string;
    photoId: string;
    photoUrl: string;
    photoFileName: string;
    photoData: string;
    evaluationGdriveUrl: string;
  }>({
    candidateId: '',
    name: '',
    position: '',
    phone: '',
    cvGdriveUrl: '',
    resumeCvId: '',
    resumeUrl: '',
    resumeFileName: '',
    resumeFileData: '',
    photoId: '',
    photoUrl: '',
    photoFileName: '',
    photoData: '',
    evaluationGdriveUrl: ''
  });

  // Inline quick-add row state for Candidate Tracker
  const [isAddingCandidate, setIsAddingCandidate] = useState(false);
  const [newCandDraft, setNewCandDraft] = useState<Omit<CandidateTrackerEntry, 'id' | 'sNo'>>({
    candidateName: '',
    positionAppliedFor: '',
    source: 'Naukri',
    cvReceivedDate: getTodayIso(),
    r1InterviewDate: '',
    r1Status: '',
    r2InterviewDate: '',
    r2Status: '',
    finalStatus: 'In Pipeline (R1 Pending)',
    offerJoiningDate: '',
    recruiter: 'Satyaveer Singh',
    remarks: ''
  });

  // Persist local cache whenever state updates (strip heavy legacy base64 payloads so localStorage never hits 5MB quota)
  const saveLocalCache = useCallback(
    (nextConfig: InterviewTrackerConfig, nextLogs: DailyUpdateLogEntry[], nextCands: CandidateTrackerEntry[]) => {
      try {
        const lightweightLogs = nextLogs.map((l) => ({
          ...l,
          shortlistedCandidates: Array.isArray(l.shortlistedCandidates)
            ? l.shortlistedCandidates.map((s) => ({
              ...s,
              resumeFileData:
                s.resumeCvId || (s.resumeFileData && s.resumeFileData.length > 150_000)
                  ? ''
                  : s.resumeFileData,
              photoData:
                s.photoId || (s.photoData && s.photoData.length > 150_000)
                  ? ''
                  : s.photoData
            }))
            : []
        }));
        const lightweightCands = nextCands.map((c) => ({
          ...c,
          resumeFileData:
            c.resumeCvId || (c.resumeFileData && c.resumeFileData.length > 150_000)
              ? ''
              : c.resumeFileData,
          photoData:
            c.photoId || (c.photoData && c.photoData.length > 150_000)
              ? ''
              : c.photoData
        }));
        localStorage.setItem(
          LOCAL_STORAGE_KEY,
          JSON.stringify({ config: nextConfig, dailyLogs: lightweightLogs, candidateEntries: lightweightCands })
        );
      } catch {
        // ignore quota errors
      }
    },
    []
  );

  const loadTrackerData = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const data = await interviewTrackerApi.fetchAll();
      if (data) {
        setConfig(data.config);
        setDailyLogs(Array.isArray(data.dailyLogs) ? data.dailyLogs : []);
        setCandidateEntries(Array.isArray(data.candidateEntries) ? data.candidateEntries : []);
        if (typeof (data as any).dbConnected === 'boolean') {
          setDbConnected((data as any).dbConnected);
        }
        saveLocalCache(data.config, data.dailyLogs || [], data.candidateEntries || []);
      }
    } catch {
      // Fallback to localStorage cache if backend unreachable
      try {
        const cached = localStorage.getItem(LOCAL_STORAGE_KEY);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (parsed.config) setConfig(parsed.config);
          if (Array.isArray(parsed.dailyLogs)) setDailyLogs(parsed.dailyLogs);
          if (Array.isArray(parsed.candidateEntries)) setCandidateEntries(parsed.candidateEntries);
        }
      } catch {
        // ignore parse error
      }
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, [saveLocalCache]);

  useEffect(() => {
    loadTrackerData();
  }, [loadTrackerData]);

  // Real-time WebSocket sync + serverless polling fallback (non-clobbering while typing)
  useEffect(() => {
    const socket = getSocket();
    const handleRemoteUpdate = (payload?: { scope?: string; config?: any; entry?: any; deletedId?: string }) => {
      if (inFlightSavesRef.current > 0 || Date.now() - lastLocalEditAtRef.current < 1500) {
        return;
      }
      if (payload?.scope === 'config' && payload.config) {
        setConfig(payload.config);
        return;
      }
      if (payload?.scope === 'dailyLogs' && payload.entry) {
        setDailyLogs((prev) => {
          const exists = prev.some((l) => l.id === payload.entry.id || (payload.entry.date && l.date === payload.entry.date));
          const merged = exists
            ? prev.map((l) =>
                l.id === payload.entry.id || (payload.entry.date && l.date === payload.entry.date)
                  ? payload.entry
                  : l
              )
            : [...prev, payload.entry];
          return merged.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
        });
        return;
      }
      if (payload?.scope === 'dailyLogs' && payload.deletedId) {
        setDailyLogs((prev) => prev.filter((l) => l.id !== payload.deletedId));
        return;
      }
      if (payload?.scope === 'candidateEntries' && payload.entry) {
        setCandidateEntries((prev) => {
          const exists = prev.some((c) => c.id === payload.entry.id);
          return exists
            ? prev.map((c) => (c.id === payload.entry.id ? payload.entry : c))
            : [...prev, payload.entry];
        });
        return;
      }
      if (payload?.scope === 'candidateEntries' && payload.deletedId) {
        setCandidateEntries((prev) => prev.filter((c) => c.id !== payload.deletedId));
        return;
      }
      loadTrackerData(true);
    };

    if (socket) {
      socket.on('INTERVIEW_TRACKER_UPDATED', handleRemoteUpdate);
    }

    const pollTimer = setInterval(() => {
      if (inFlightSavesRef.current === 0 && Date.now() - lastLocalEditAtRef.current > 2500) {
        loadTrackerData(true);
      }
    }, 10000);

    return () => {
      if (socket) {
        socket.off('INTERVIEW_TRACKER_UPDATED', handleRemoteUpdate);
      }
      clearInterval(pollTimer);
    };
  }, [loadTrackerData]);

  // Recruiter options (Satyaveer Singh only)
  const recruiterOptions = DEFAULT_RECRUITERS;

  // Position suggestions from open jobs + existing entries
  const positionOptions = useMemo(() => {
    const set = new Set<string>();
    jobs.forEach((j) => {
      if (j.title?.trim()) set.add(j.title.trim());
    });
    candidateEntries.forEach((c) => {
      if (c.positionAppliedFor?.trim()) set.add(c.positionAppliedFor.trim());
    });
    return Array.from(set);
  }, [jobs, candidateEntries]);

  // Helper: does YYYY-MM-DD fall inside the selected reporting month/year?
  const matchesSelectedMonth = useCallback(
    (isoDate?: string) => {
      if (!filterByReportingMonth) return true;
      if (!isoDate) return false;
      const monthIdx = MONTHS.indexOf(config.reportingMonth);
      if (monthIdx < 0) return true;
      const d = new Date(`${isoDate}T00:00:00`);
      if (Number.isNaN(d.getTime())) return false;
      return d.getMonth() === monthIdx && d.getFullYear() === Number(config.reportingYear);
    },
    [filterByReportingMonth, config.reportingMonth, config.reportingYear]
  );

  // Scoped datasets for Dashboard auto-calculations
  const dashboardLogs = useMemo(
    () => dailyLogs.filter((l) => matchesSelectedMonth(l.date)),
    [dailyLogs, matchesSelectedMonth]
  );

  const dashboardCandidates = useMemo(
    () => candidateEntries.filter((c) => matchesSelectedMonth(c.cvReceivedDate || c.r1InterviewDate)),
    [candidateEntries, matchesSelectedMonth]
  );

  // --- Auto-calculated Dashboard Metrics ---
  const dashboardMetrics = useMemo(() => {
    const funnel = dashboardLogs.reduce(
      (acc, l) => {
        acc.totalCallsMade += toSafeNum(l.callsMade);
        acc.newCvsReceived += toSafeNum(l.newCvsReceived);
        acc.newCvsScreened += toSafeNum(l.newCvsScreened);
        acc.r1Done += toSafeNum(l.r1Done);
        acc.clearedToR2 += toSafeNum(l.clearedToR2);
        acc.r2Done += toSafeNum(l.r2Done);
        acc.clearedToR3 += toSafeNum(l.clearedToR3);
        acc.r3Done += toSafeNum(l.r3Done);
        acc.finallySelected += toSafeNum(l.finallySelected);
        acc.srcNaukri += toSafeNum(l.srcNaukri);
        acc.srcLinkedin += toSafeNum(l.srcLinkedin);
        acc.srcApna += toSafeNum(l.srcApna);
        acc.srcReferrals += toSafeNum(l.srcReferrals);
        acc.srcOther += toSafeNum(l.srcOther);
        return acc;
      },
      {
        totalCallsMade: 0,
        newCvsReceived: 0,
        newCvsScreened: 0,
        r1Done: 0,
        clearedToR2: 0,
        r2Done: 0,
        clearedToR3: 0,
        r3Done: 0,
        finallySelected: 0,
        srcNaukri: 0,
        srcLinkedin: 0,
        srcApna: 0,
        srcReferrals: 0,
        srcOther: 0
      }
    );

    const totalSourceCvs =
      funnel.srcNaukri + funnel.srcLinkedin + funnel.srcApna + funnel.srcReferrals + funnel.srcOther;

    const r1ToR2Conversion =
      funnel.r1Done > 0 ? ((funnel.clearedToR2 / funnel.r1Done) * 100).toFixed(1) : '0.0';
    const r2ToR3Conversion =
      funnel.r2Done > 0 ? ((funnel.clearedToR3 / funnel.r2Done) * 100).toFixed(1) : '0.0';
    const r3ToSelectionConversion =
      funnel.r3Done > 0 ? ((funnel.finallySelected / funnel.r3Done) * 100).toFixed(1) : '0.0';

    const countFinalStatus = (label: string) =>
      dashboardCandidates.filter(
        (c) => (c.finalStatus || '').trim().toLowerCase() === label.toLowerCase()
      ).length;

    const pipeline = {
      inPipelineR1Pending: countFinalStatus('In Pipeline (R1 Pending)'),
      r1ClearedR2Pending: countFinalStatus('R1 Cleared / R2 Pending'),
      r2ClearedOfferPending: countFinalStatus('R2 Cleared / Offer Pending'),
      selected: countFinalStatus('Selected'),
      joined: countFinalStatus('Joined'),
      rejected: countFinalStatus('Rejected'),
      dropped: countFinalStatus('Not Interested'),
      hold: countFinalStatus('Hold'),
      pending: countFinalStatus('Pending'),
      offeredNotAccepted: countFinalStatus('Offered Not accepted')
    };

    const closedSoFar = pipeline.selected + pipeline.joined;
    const target = toSafeNum(config.monthlyHiringTarget);
    const stillOpen = Math.max(0, target - closedSoFar);
    const pctAchieved = target > 0 ? Math.min(999, (closedSoFar / target) * 100) : 0;

    // Days left in selected reporting month
    const monthIdx = MONTHS.indexOf(config.reportingMonth);
    const yearNum = Number(config.reportingYear) || new Date().getFullYear();
    const totalDaysInMonth = monthIdx >= 0 ? new Date(yearNum, monthIdx + 1, 0).getDate() : 30;
    const now = new Date();
    let daysLeftInMonth = totalDaysInMonth;
    if (monthIdx >= 0) {
      if (yearNum < now.getFullYear() || (yearNum === now.getFullYear() && monthIdx < now.getMonth())) {
        daysLeftInMonth = 0;
      } else if (yearNum === now.getFullYear() && monthIdx === now.getMonth()) {
        daysLeftInMonth = Math.max(0, totalDaysInMonth - now.getDate());
      } else {
        daysLeftInMonth = totalDaysInMonth;
      }
    }

    return {
      funnel,
      totalSourceCvs,
      r1ToR2Conversion,
      r2ToR3Conversion,
      r3ToSelectionConversion,
      pipeline,
      closedSoFar,
      stillOpen,
      daysLeftInMonth,
      pctAchieved
    };
  }, [dashboardLogs, dashboardCandidates, config]);

  // --- Handlers: Config ---
  const handleConfigChange = async (updates: Partial<InterviewTrackerConfig>) => {
    lastLocalEditAtRef.current = Date.now();
    inFlightSavesRef.current += 1;
    setIsSavingDb(true);
    const nextConfig = { ...config, ...updates };
    setConfig(nextConfig);
    saveLocalCache(nextConfig, dailyLogs, candidateEntries);
    try {
      const res = await interviewTrackerApi.updateConfig(updates);
      if (res?.config) {
        setConfig(res.config);
        saveLocalCache(res.config, dailyLogs, candidateEntries);
      }
      setDbConnected(true);
    } catch (err: any) {
      showToast('error', 'MongoDB Sync Failed', err?.message || 'Could not save config to MongoDB.');
    } finally {
      lastLocalEditAtRef.current = Date.now();
      inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1);
      if (inFlightSavesRef.current === 0) setIsSavingDb(false);
    }
  };

  // --- Handlers: Daily Update Log ---
  const handleAddDailyLog = async () => {
    lastLocalEditAtRef.current = Date.now();
    inFlightSavesRef.current += 1;
    setIsSavingDb(true);
    const draft: DailyUpdateLogEntry = {
      id: `dlog-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: getTodayIso(),
      submittedBy: 'Satyaveer Singh',
      callsMade: 0,
      newCvsReceived: 0,
      newCvsScreened: 0,
      srcNaukri: 0,
      srcLinkedin: 0,
      srcApna: 0,
      srcReferrals: 0,
      srcOther: 0,
      r1Done: 0,
      clearedToR2: 0,
      r2Done: 0,
      clearedToR3: 0,
      r3Done: 0,
      finallySelected: 0,
      shortlistedCandidates: [],
      remarks: ''
    };

    const nextLogs = [...dailyLogs, draft];
    setDailyLogs(nextLogs);
    saveLocalCache(config, nextLogs, candidateEntries);

    try {
      const res = await interviewTrackerApi.createDailyLog(draft);
      if (res?.entry) {
        setDailyLogs((prev) => {
          const synced = prev.map((l) => (l.id === draft.id ? res.entry : l));
          saveLocalCache(config, synced, candidateEntries);
          return synced;
        });
      }
      setDbConnected(true);
      showToast('success', 'Daily Row Saved', 'New daily update log synced to MongoDB.');
    } catch (err: any) {
      showToast('error', 'MongoDB Sync Failed', err?.message || 'Could not save daily log to MongoDB.');
    } finally {
      lastLocalEditAtRef.current = Date.now();
      inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1);
      if (inFlightSavesRef.current === 0) setIsSavingDb(false);
    }
  };

  const handleUpdateDailyLogField = async (
    id: string,
    field: keyof DailyUpdateLogEntry,
    value: string | number
  ) => {
    lastLocalEditAtRef.current = Date.now();
    inFlightSavesRef.current += 1;
    setIsSavingDb(true);
    const normalized =
      field === 'date' || field === 'submittedBy' || field === 'remarks'
        ? String(value)
        : toSafeNum(value);

    const existingRow = dailyLogs.find((l) => l.id === id);
    const patch: Partial<DailyUpdateLogEntry> = { [field]: normalized };

    if (existingRow && typeof normalized === 'number') {
      const baseR1 = toSafeNum(existingRow.r1Done);
      const baseR2 = toSafeNum(existingRow.r2Done);
      const baseC3 = toSafeNum(existingRow.clearedToR3);
      const baseR3 = toSafeNum(existingRow.r3Done);
      const baseSel = toSafeNum(existingRow.finallySelected);
      const shortlistedCount = Array.isArray(existingRow.shortlistedCandidates)
        ? existingRow.shortlistedCandidates.length
        : 0;

      if (field === 'clearedToR2') {
        if (baseR1 < normalized) patch.r1Done = normalized;
        patch.r2Done = normalized;
        if (baseC3 > normalized) {
          patch.clearedToR3 = normalized;
          patch.r3Done = normalized;
          if (baseSel > normalized && shortlistedCount <= normalized) {
            patch.finallySelected = normalized;
          }
        }
      } else if (field === 'clearedToR3') {
        if (baseR2 < normalized) patch.r2Done = normalized;
        patch.r3Done = normalized;
        if (baseSel > normalized && shortlistedCount <= normalized) {
          patch.finallySelected = normalized;
        }
      } else if (field === 'finallySelected') {
        if (baseR3 < normalized) patch.r3Done = normalized;
      }
    }

    const nextLogs = dailyLogs.map((l) => (l.id === id ? { ...l, ...patch } : l));
    setDailyLogs(nextLogs);
    saveLocalCache(config, nextLogs, candidateEntries);

    try {
      const res = await interviewTrackerApi.updateDailyLog(id, patch);
      if (res?.entry) {
        setDailyLogs((prev) => {
          const synced = prev.map((l) => (l.id === id ? res.entry : l));
          saveLocalCache(config, synced, candidateEntries);
          return synced;
        });
      }
      setDbConnected(true);
    } catch (err: any) {
      showToast('error', 'MongoDB Sync Failed', err?.message || 'Could not save daily log edit.');
    } finally {
      lastLocalEditAtRef.current = Date.now();
      inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1);
      if (inFlightSavesRef.current === 0) setIsSavingDb(false);
    }
  };

  const handleDeleteDailyLog = async (id: string) => {
    lastLocalEditAtRef.current = Date.now();
    inFlightSavesRef.current += 1;
    setIsSavingDb(true);
    const nextLogs = dailyLogs.filter((l) => l.id !== id);
    setDailyLogs(nextLogs);
    saveLocalCache(config, nextLogs, candidateEntries);

    try {
      await interviewTrackerApi.deleteDailyLog(id);
      setDbConnected(true);
      showToast('info', 'Row Deleted', 'Daily update log removed from MongoDB.');
    } catch (err: any) {
      showToast('error', 'Delete Sync Failed', err?.message || 'Could not delete daily log from MongoDB.');
    } finally {
      lastLocalEditAtRef.current = Date.now();
      inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1);
      if (inFlightSavesRef.current === 0) setIsSavingDb(false);
    }
  };

  // --- Handlers: Shortlisted Candidates Popup ---
  const findAtsCandidate = useCallback(
    (item: { candidateId?: string; name?: string }) => {
      if (item.candidateId) {
        const byId = atsCandidates.find((c) => c.id === item.candidateId);
        if (byId) return byId;
      }
      const cleanName = (item.name || '').trim().toLowerCase();
      if (!cleanName) return undefined;
      return atsCandidates.find((c) => (c.name || '').trim().toLowerCase() === cleanName);
    },
    [atsCandidates]
  );

  const activeShortlistLog = useMemo(() => {
    if (!shortlistModalTarget || shortlistModalTarget.mode !== 'row') return null;
    return dailyLogs.find((l) => l.id === shortlistModalTarget.logId) || null;
  }, [shortlistModalTarget, dailyLogs]);

  // Combined view list for the Shortlisted Popup
  type ModalShortlistItem = ShortlistedCandidateItem & {
    sourceType: 'dailyLog' | 'candidateTracker';
    logId?: string;
    logDate?: string;
    trackerId?: string;
    atsCandidate?: (typeof atsCandidates)[number];
  };

  const modalShortlistedItems = useMemo<ModalShortlistItem[]>(() => {
    if (!shortlistModalTarget) return [];

    if (shortlistModalTarget.mode === 'row') {
      const row = dailyLogs.find((l) => l.id === shortlistModalTarget.logId);
      const list = Array.isArray(row?.shortlistedCandidates) ? row.shortlistedCandidates : [];
      return list.map((item) => {
        const ats = findAtsCandidate(item);
        return {
          ...item,
          sourceType: 'dailyLog',
          logId: row?.id || '',
          logDate: row?.date || '',
          phone: item.phone || ats?.phone || '',
          position: item.position || ats?.jobAppliedFor || '',
          atsCandidate: ats
        };
      });
    }

    // 'all' mode: aggregate from all dailyLogs + Selected/Joined Candidate Tracker rows (deduped)
    const result: ModalShortlistItem[] = [];
    const seen = new Set<string>();

    dailyLogs.forEach((log) => {
      const list = Array.isArray(log.shortlistedCandidates) ? log.shortlistedCandidates : [];
      list.forEach((item) => {
        const ats = findAtsCandidate(item);
        const key = (item.name || '').trim().toLowerCase();
        if (key) seen.add(key);
        result.push({
          ...item,
          sourceType: 'dailyLog',
          logId: log.id,
          logDate: log.date,
          phone: item.phone || ats?.phone || '',
          position: item.position || ats?.jobAppliedFor || '',
          atsCandidate: ats
        });
      });
    });

    candidateEntries
      .filter((c) => !c.hiddenFromShortlist)
      .filter((c) => ['Selected', 'Joined', 'R2 Cleared / Offer Pending'].includes((c.finalStatus || '').trim()))
      .forEach((c) => {
        const key = (c.candidateName || '').trim().toLowerCase();
        if (!key || seen.has(key)) return;
        seen.add(key);
        const ats = findAtsCandidate({ candidateId: c.candidateId, name: c.candidateName });
        result.push({
          id: c.id,
          candidateId: c.candidateId || ats?.id,
          name: c.candidateName,
          position: c.positionAppliedFor || ats?.jobAppliedFor || '',
          phone: ats?.phone || '',
          cvGdriveUrl: c.cvGdriveUrl || '',
          resumeCvId: c.resumeCvId || '',
          resumeUrl: c.resumeUrl || '',
          resumeFileName: c.resumeFileName || '',
          resumeFileData: c.resumeFileData || '',
          photoId: c.photoId || '',
          photoUrl: c.photoUrl || '',
          photoFileName: c.photoFileName || '',
          photoData: c.photoData || '',
          decisionStatus: c.decisionStatus || '',
          evaluationGdriveUrl: c.evaluationGdriveUrl || '',
          evaluationFormData: c.evaluationFormData,
          sourceType: 'candidateTracker',
          trackerId: c.id,
          logDate: c.offerJoiningDate || c.r2InterviewDate || c.cvReceivedDate || '',
          atsCandidate: ats
        });
      });

    return result;
  }, [shortlistModalTarget, dailyLogs, candidateEntries, findAtsCandidate]);

  const persistRowShortlistedList = async (logId: string, nextList: ShortlistedCandidateItem[]) => {
    lastLocalEditAtRef.current = Date.now();
    inFlightSavesRef.current += 1;
    const targetRow = dailyLogs.find((l) => l.id === logId);
    const nextFinallySelected = Math.max(Number(targetRow?.finallySelected ?? 0), nextList.length);

    const nextLogs = dailyLogs.map((l) =>
      l.id === logId
        ? { ...l, shortlistedCandidates: nextList, finallySelected: nextFinallySelected }
        : l
    );
    setDailyLogs(nextLogs);
    saveLocalCache(config, nextLogs, candidateEntries);

    let saved = true;
    try {
      const res = await interviewTrackerApi.updateDailyLog(logId, {
        shortlistedCandidates: nextList,
        finallySelected: nextFinallySelected
      });
      if (res?.entry) {
        setDailyLogs((prev) => {
          const synced = prev.map((l) => (l.id === logId ? res.entry : l));
          saveLocalCache(config, synced, candidateEntries);
          return synced;
        });
      }
    } catch (err: any) {
      saved = false;
      showToast('error', 'Sync Failed', err?.message || 'Could not sync shortlisted list to database.');
    } finally {
      lastLocalEditAtRef.current = Date.now();
      inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1);
    }
    return saved;
  };

  const handleAddShortlistedCandidate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newShortlistDraft.name.trim()) {
      showToast('warning', 'Candidate Name Required', 'Please enter or pick a candidate name.');
      return;
    }

    const targetLogId =
      shortlistModalTarget?.mode === 'row'
        ? shortlistModalTarget.logId
        : dailyLogs[dailyLogs.length - 1]?.id;

    if (!targetLogId) {
      showToast('warning', 'No Daily Log Row', 'Add a Daily Update Log row first to attach shortlisted candidates.');
      return;
    }

    const existingRow = dailyLogs.find((l) => l.id === targetLogId);
    const existingList = Array.isArray(existingRow?.shortlistedCandidates)
      ? existingRow.shortlistedCandidates
      : [];

    const newItem: ShortlistedCandidateItem = {
      id: `sl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      candidateId: newShortlistDraft.candidateId || '',
      name: newShortlistDraft.name.trim(),
      position: newShortlistDraft.position.trim(),
      phone: newShortlistDraft.phone.trim(),
      cvGdriveUrl: newShortlistDraft.cvGdriveUrl.trim(),
      resumeCvId: newShortlistDraft.resumeCvId,
      resumeUrl: newShortlistDraft.resumeUrl,
      resumeFileName: newShortlistDraft.resumeFileName,
      resumeFileData: newShortlistDraft.resumeFileData,
      photoId: newShortlistDraft.photoId,
      photoUrl: newShortlistDraft.photoUrl,
      photoFileName: newShortlistDraft.photoFileName,
      photoData: newShortlistDraft.photoData,
      evaluationGdriveUrl: newShortlistDraft.evaluationGdriveUrl.trim()
    };

    await persistRowShortlistedList(targetLogId, [...existingList, newItem]);
    setNewShortlistDraft({
      candidateId: '',
      name: '',
      position: '',
      phone: '',
      cvGdriveUrl: '',
      resumeCvId: '',
      resumeUrl: '',
      resumeFileName: '',
      resumeFileData: '',
      photoId: '',
      photoUrl: '',
      photoFileName: '',
      photoData: '',
      evaluationGdriveUrl: ''
    });
    showToast('success', 'Shortlisted Added', `${newItem.name} added to Shortlisted list.`);
  };

  const handleRemoveShortlistedCandidate = async (logId: string, itemId: string) => {
    const existingRow = dailyLogs.find((l) => l.id === logId);
    const existingList = Array.isArray(existingRow?.shortlistedCandidates)
      ? existingRow.shortlistedCandidates
      : [];
    const nextList = existingList.filter((item) => item.id !== itemId);

    lastLocalEditAtRef.current = Date.now();
    inFlightSavesRef.current += 1;
    setIsSavingDb(true);
    const nextLogs = dailyLogs.map((l) =>
      l.id === logId
        ? { ...l, shortlistedCandidates: nextList, finallySelected: nextList.length }
        : l
    );
    setDailyLogs(nextLogs);
    saveLocalCache(config, nextLogs, candidateEntries);

    try {
      const res = await interviewTrackerApi.updateDailyLog(logId, {
        shortlistedCandidates: nextList,
        finallySelected: nextList.length
      });
      if (res?.entry) {
        setDailyLogs((prev) => {
          const synced = prev.map((l) => (l.id === logId ? res.entry : l));
          saveLocalCache(config, synced, candidateEntries);
          return synced;
        });
      }
      setDbConnected(true);
    } catch (err: any) {
      showToast('error', 'MongoDB Sync Failed', err?.message || 'Could not remove shortlisted candidate from MongoDB.');
    } finally {
      lastLocalEditAtRef.current = Date.now();
      inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1);
      if (inFlightSavesRef.current === 0) setIsSavingDb(false);
    }
  };

  const inferCvMimeFromFileName = (fileName: string, rawMime = '') => {
    const clean = (rawMime || '').trim().toLowerCase();
    if (clean && clean !== 'application/octet-stream' && clean !== 'binary/octet-stream') {
      return clean;
    }
    const lower = (fileName || '').toLowerCase();
    if (lower.endsWith('.pdf')) return 'application/pdf';
    if (lower.endsWith('.docx')) {
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    }
    if (lower.endsWith('.doc')) return 'application/msword';
    if (lower.endsWith('.png')) return 'image/png';
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
    if (lower.endsWith('.webp')) return 'image/webp';
    return 'application/pdf';
  };

  const handleManualResumeUpload = async (
    item: (typeof modalShortlistedItems)[number],
    file?: File | null
  ) => {
    if (!file) return;
    setUploadingCvId(item.id);
    inFlightSavesRef.current += 1;
    lastLocalEditAtRef.current = Date.now();
    try {
      const uploadRes = await interviewTrackerApi.uploadCandidateCv(file, {
        candidateName: item.name,
        candidateId: item.candidateId,
        logId: item.sourceType === 'dailyLog' ? item.logId : undefined,
        itemId: item.sourceType === 'dailyLog' ? item.id : undefined,
        trackerId: item.sourceType === 'candidateTracker' ? item.trackerId : undefined
      });

      if (item.sourceType === 'dailyLog' && item.logId) {
        if (uploadRes.dailyLogEntry && !uploadRes.fallbackDataUrl) {
          setDailyLogs((prev) => {
            const nextLogs = prev.map((l) => (l.id === item.logId ? uploadRes.dailyLogEntry! : l));
            saveLocalCache(config, nextLogs, candidateEntries);
            return nextLogs;
          });
        } else {
          const row = dailyLogs.find((l) => l.id === item.logId);
          const list = Array.isArray(row?.shortlistedCandidates) ? row.shortlistedCandidates : [];
          const nextList = list.map((x) =>
            x.id === item.id
              ? {
                ...x,
                resumeCvId: uploadRes.cvId || '',
                resumeUrl: uploadRes.resumeUrl || '',
                resumeFileName: uploadRes.fileName,
                resumeFileData: uploadRes.fallbackDataUrl || ''
              }
              : x
          );
          const ok = await persistRowShortlistedList(item.logId, nextList);
          if (!ok) return;
        }
      } else if (item.sourceType === 'candidateTracker' && item.trackerId) {
        if (uploadRes.candidateEntry && !uploadRes.fallbackDataUrl) {
          setCandidateEntries((prev) => {
            const nextEntries = prev.map((c) =>
              c.id === item.trackerId ? uploadRes.candidateEntry! : c
            );
            saveLocalCache(config, dailyLogs, nextEntries);
            return nextEntries;
          });
        } else {
          const payload = {
            resumeCvId: uploadRes.cvId || '',
            resumeUrl: uploadRes.resumeUrl || '',
            resumeFileName: uploadRes.fileName,
            resumeFileData: uploadRes.fallbackDataUrl || ''
          };
          const updated = await interviewTrackerApi.updateCandidateEntry(item.trackerId, payload);
          const nextEntries = candidateEntries.map((c) =>
            c.id === item.trackerId ? (updated?.entry || { ...c, ...payload }) : c
          );
          setCandidateEntries(nextEntries);
          saveLocalCache(config, dailyLogs, nextEntries);
        }
      }
      showToast('success', 'CV Saved in Real Time', `${uploadRes.fileName} uploaded and synced to ${item.name}.`);
    } catch (err: any) {
      showToast('error', 'CV Upload Failed', err?.message || 'Could not upload and save CV file.');
    } finally {
      lastLocalEditAtRef.current = Date.now();
      inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1);
      setUploadingCvId((curr) => (curr === item.id ? null : curr));
    }
  };

  const handleManualPhotoUpload = async (
    item: (typeof modalShortlistedItems)[number],
    file?: File | null
  ) => {
    if (!file) return;
    setUploadingPhotoId(item.id);
    inFlightSavesRef.current += 1;
    lastLocalEditAtRef.current = Date.now();
    try {
      const uploadRes = await interviewTrackerApi.uploadCandidatePhoto(file, {
        candidateName: item.name,
        candidateId: item.candidateId,
        logId: item.sourceType === 'dailyLog' ? item.logId : undefined,
        itemId: item.sourceType === 'dailyLog' ? item.id : undefined,
        trackerId: item.sourceType === 'candidateTracker' ? item.trackerId : undefined
      });

      if (item.sourceType === 'dailyLog' && item.logId) {
        if (uploadRes.dailyLogEntry && !uploadRes.fallbackDataUrl) {
          setDailyLogs((prev) => {
            const nextLogs = prev.map((l) => (l.id === item.logId ? uploadRes.dailyLogEntry! : l));
            saveLocalCache(config, nextLogs, candidateEntries);
            return nextLogs;
          });
        } else {
          const row = dailyLogs.find((l) => l.id === item.logId);
          const list = Array.isArray(row?.shortlistedCandidates) ? row.shortlistedCandidates : [];
          const nextList = list.map((x) =>
            x.id === item.id
              ? {
                ...x,
                photoId: uploadRes.photoId || '',
                photoUrl: uploadRes.photoUrl || '',
                photoFileName: uploadRes.fileName,
                photoData: uploadRes.fallbackDataUrl || ''
              }
              : x
          );
          const ok = await persistRowShortlistedList(item.logId, nextList);
          if (!ok) return;
        }
      } else if (item.sourceType === 'candidateTracker' && item.trackerId) {
        if (uploadRes.candidateEntry && !uploadRes.fallbackDataUrl) {
          setCandidateEntries((prev) => {
            const nextEntries = prev.map((c) =>
              c.id === item.trackerId ? uploadRes.candidateEntry! : c
            );
            saveLocalCache(config, dailyLogs, nextEntries);
            return nextEntries;
          });
        } else {
          const payload = {
            photoId: uploadRes.photoId || '',
            photoUrl: uploadRes.photoUrl || '',
            photoFileName: uploadRes.fileName,
            photoData: uploadRes.fallbackDataUrl || ''
          };
          const updated = await interviewTrackerApi.updateCandidateEntry(item.trackerId, payload);
          const nextEntries = candidateEntries.map((c) =>
            c.id === item.trackerId ? (updated?.entry || { ...c, ...payload }) : c
          );
          setCandidateEntries(nextEntries);
          saveLocalCache(config, dailyLogs, nextEntries);
        }
      }
      showToast('success', 'Passport Photo Saved', `Passport photo saved in real time for ${item.name}.`);
    } catch (err: any) {
      showToast('error', 'Photo Upload Failed', err?.message || 'Could not upload passport photo.');
    } finally {
      lastLocalEditAtRef.current = Date.now();
      inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1);
      setUploadingPhotoId((curr) => (curr === item.id ? null : curr));
    }
  };

  const handleOpenCandidatePhoto = async (item: (typeof modalShortlistedItems)[number]) => {
    const fileName = item.photoFileName || `${item.name}_passport_photo.jpg`;
    if (item.photoId || item.photoUrl) {
      setCvPreviewTarget((prev) => {
        if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
        return {
          name: `${item.name} (Passport Photo)`,
          fileName,
          mime: inferCvMimeFromFileName(fileName, 'image/jpeg'),
          blobUrl: '',
          loading: true
        };
      });
      try {
        const ref = item.photoId || item.photoUrl!;
        const { blob, contentType } = await interviewTrackerApi.fetchCvBlob(ref);
        await openBlobInViewer(`${item.name} (Passport Photo)`, blob, fileName, contentType || 'image/jpeg');
      } catch (err: any) {
        setCvPreviewTarget(null);
        showToast('error', 'Photo Load Failed', err?.message || 'Could not load passport photo.');
      }
      return;
    }
    if (item.photoData) {
      await openDataUrlInViewer(`${item.name} (Passport Photo)`, item.photoData, fileName);
      return;
    }
    showToast('info', 'No Photo Uploaded', 'Click Passport Photo to upload a passport-size photo.');
  };

  const closeCvPreview = () => {
    if (cvPreviewTarget?.blobUrl) {
      URL.revokeObjectURL(cvPreviewTarget.blobUrl);
    }
    setCvPreviewTarget(null);
  };

  const openBlobInViewer = async (
    candidateName: string,
    rawBlob: Blob,
    fileName: string,
    providedMime = ''
  ) => {
    const resolvedFileName = fileName || `${candidateName}_CV.pdf`;
    const mime = inferCvMimeFromFileName(resolvedFileName, providedMime || rawBlob.type);
    const arrayBuffer = await rawBlob.arrayBuffer();
    const typedBlob = new Blob([arrayBuffer], { type: mime });
    const blobUrl = URL.createObjectURL(typedBlob);

    let docxHtml: string | undefined;
    const isDocx =
      /wordprocessingml/i.test(mime) || /\.docx$/i.test(resolvedFileName);
    if (isDocx) {
      try {
        const mammothMod: any = await import('mammoth');
        const convertToHtml = mammothMod?.convertToHtml || mammothMod?.default?.convertToHtml;
        if (typeof convertToHtml === 'function') {
          const result = await convertToHtml({ arrayBuffer });
          docxHtml = result?.value || '<p>Empty Word document.</p>';
        }
      } catch {
        docxHtml = undefined;
      }
    }

    if (cvPreviewTarget?.blobUrl) {
      URL.revokeObjectURL(cvPreviewTarget.blobUrl);
    }
    setCvPreviewTarget({
      name: candidateName,
      fileName: resolvedFileName,
      mime,
      blobUrl,
      docxHtml,
      loading: false
    });
  };

  const openDataUrlInViewer = async (candidateName: string, dataUrl: string, fileName: string) => {
    try {
      const [header, base64] = dataUrl.split(',');
      const mimeMatch = header?.match(/data:([^;]+);base64/i);
      const mime = inferCvMimeFromFileName(fileName, mimeMatch?.[1] || '');
      const binary = atob(base64 || '');
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: mime });
      await openBlobInViewer(candidateName, blob, fileName, mime);
    } catch {
      showToast('error', 'Preview Error', 'Could not open uploaded resume file.');
    }
  };

  const handleOpenCandidateCv = async (item: (typeof modalShortlistedItems)[number]) => {
    if (item.resumeCvId || item.resumeUrl) {
      const resolvedName = item.resumeFileName || `${item.name}_CV.pdf`;
      setCvPreviewTarget((prev) => {
        if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
        return {
          name: item.name,
          fileName: resolvedName,
          mime: inferCvMimeFromFileName(resolvedName),
          blobUrl: '',
          loading: true
        };
      });
      try {
        const ref = item.resumeCvId || item.resumeUrl!;
        const { blob, contentType, fileName } = await interviewTrackerApi.fetchCvBlob(ref);
        await openBlobInViewer(item.name, blob, item.resumeFileName || fileName || resolvedName, contentType);
      } catch (err: any) {
        setCvPreviewTarget(null);
        showToast('error', 'CV Load Failed', err?.message || 'Could not fetch uploaded CV from server.');
      }
      return;
    }
    if (item.resumeFileData) {
      await openDataUrlInViewer(item.name, item.resumeFileData, item.resumeFileName || `${item.name}_CV`);
      return;
    }
    const url = item.atsCandidate?.resumeUrl || item.cvGdriveUrl;
    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }
    if (item.atsCandidate) {
      setPreviewResumeCandidate(item.atsCandidate);
      return;
    }
    showToast('info', 'No CV Uploaded Yet', 'Click Upload CV to manually upload this candidate’s resume.');
  };

  const handleDecisionChange = async (
    item: (typeof modalShortlistedItems)[number],
    nextDecision: '' | 'Selected' | 'Rejected'
  ) => {
    if (item.sourceType === 'dailyLog' && item.logId) {
      const row = dailyLogs.find((l) => l.id === item.logId);
      const list = Array.isArray(row?.shortlistedCandidates) ? row.shortlistedCandidates : [];
      const nextList = list.map((x) => (x.id === item.id ? { ...x, decisionStatus: nextDecision } : x));
      const ok = await persistRowShortlistedList(item.logId, nextList);
      if (ok) {
        showToast(
          nextDecision === 'Rejected' ? 'warning' : 'success',
          'Decision Saved',
          `${item.name} marked as ${nextDecision || 'Pending'} and synced to MongoDB.`
        );
      }
      return;
    }
    if (item.sourceType === 'candidateTracker' && item.trackerId) {
      lastLocalEditAtRef.current = Date.now();
      inFlightSavesRef.current += 1;
      setIsSavingDb(true);
      const nextEntries = candidateEntries.map((c) =>
        c.id === item.trackerId ? { ...c, decisionStatus: nextDecision } : c
      );
      setCandidateEntries(nextEntries);
      saveLocalCache(config, dailyLogs, nextEntries);
      try {
        const res = await interviewTrackerApi.updateCandidateEntry(item.trackerId, { decisionStatus: nextDecision });
        if (res?.entry) {
          setCandidateEntries((prev) => {
            const synced = prev.map((c) => (c.id === item.trackerId ? res.entry : c));
            saveLocalCache(config, dailyLogs, synced);
            return synced;
          });
        }
        setDbConnected(true);
        showToast(
          nextDecision === 'Rejected' ? 'warning' : 'success',
          'Decision Saved',
          `${item.name} marked as ${nextDecision || 'Pending'} and synced to MongoDB.`
        );
      } catch (err: any) {
        showToast('error', 'Decision Sync Failed', err?.message || 'Could not save decision to MongoDB.');
      } finally {
        lastLocalEditAtRef.current = Date.now();
        inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1);
        if (inFlightSavesRef.current === 0) setIsSavingDb(false);
      }
    }
  };

  const handleHideTrackerFromShortlist = async (trackerId: string, name: string) => {
    if (!window.confirm(`Remove ${name} from Shortlisted list? (Candidate Tracker record is kept.)`)) return;
    lastLocalEditAtRef.current = Date.now();
    inFlightSavesRef.current += 1;
    setIsSavingDb(true);
    const nextEntries = candidateEntries.map((c) =>
      c.id === trackerId ? { ...c, hiddenFromShortlist: true } : c
    );
    setCandidateEntries(nextEntries);
    saveLocalCache(config, dailyLogs, nextEntries);
    try {
      const res = await interviewTrackerApi.updateCandidateEntry(trackerId, { hiddenFromShortlist: true });
      if (res?.entry) {
        setCandidateEntries((prev) => {
          const synced = prev.map((c) => (c.id === trackerId ? res.entry : c));
          saveLocalCache(config, dailyLogs, synced);
          return synced;
        });
      }
      setDbConnected(true);
      showToast('info', 'Removed from Shortlist', `${name} removed from Shortlisted list.`);
    } catch (err: any) {
      setCandidateEntries(candidateEntries);
      saveLocalCache(config, dailyLogs, candidateEntries);
      showToast('error', 'Remove Failed', err?.message || 'Could not update MongoDB.');
    } finally {
      lastLocalEditAtRef.current = Date.now();
      inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1);
      if (inFlightSavesRef.current === 0) setIsSavingDb(false);
    }
  };

  const handleOpenEvaluationForm = (item: (typeof modalShortlistedItems)[number]) => {
    setActiveEvalTarget({
      id: item.id,
      sourceType: item.sourceType,
      logId: item.logId,
      trackerId: item.trackerId,
      name: item.name,
      position: item.position,
      phone: item.phone,
      email: item.email || item.atsCandidate?.email || '',
      evaluationFormData: item.evaluationFormData,
      atsCandidate: item.atsCandidate
    });
  };

  const handleSaveEvaluationForm = async (formData: TrackerEvaluationFormData) => {
    if (!activeEvalTarget) return;
    if (activeEvalTarget.sourceType === 'dailyLog' && activeEvalTarget.logId) {
      const row = dailyLogs.find((l) => l.id === activeEvalTarget.logId);
      const list = Array.isArray(row?.shortlistedCandidates) ? row.shortlistedCandidates : [];
      const nextList = list.map((x) =>
        x.id === activeEvalTarget.id
          ? {
            ...x,
            name: formData.candidateName || x.name,
            position: formData.positionAppliedFor || x.position,
            phone: formData.contactNumber || x.phone,
            email: formData.emailId || x.email,
            evaluationFormData: formData
          }
          : x
      );
      await persistRowShortlistedList(activeEvalTarget.logId, nextList);
    } else if (activeEvalTarget.sourceType === 'candidateTracker' && activeEvalTarget.trackerId) {
      lastLocalEditAtRef.current = Date.now();
      inFlightSavesRef.current += 1;
      setIsSavingDb(true);
      const nextEntries = candidateEntries.map((c) =>
        c.id === activeEvalTarget.trackerId ? { ...c, evaluationFormData: formData } : c
      );
      setCandidateEntries(nextEntries);
      saveLocalCache(config, dailyLogs, nextEntries);
      try {
        const res = await interviewTrackerApi.updateCandidateEntry(activeEvalTarget.trackerId, {
          evaluationFormData: formData
        } as any);
        if (res?.entry) {
          setCandidateEntries((prev) => {
            const synced = prev.map((c) => (c.id === activeEvalTarget.trackerId ? res.entry : c));
            saveLocalCache(config, dailyLogs, synced);
            return synced;
          });
        }
        setDbConnected(true);
      } catch (err: any) {
        showToast('error', 'Evaluation Sync Failed', err?.message || 'Could not save evaluation form to MongoDB.');
        return;
      } finally {
        lastLocalEditAtRef.current = Date.now();
        inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1);
        if (inFlightSavesRef.current === 0) setIsSavingDb(false);
      }
    }
    setActiveEvalTarget((prev) => (prev ? { ...prev, evaluationFormData: formData } : null));
    showToast('success', 'Evaluation Saved', `Evaluation form saved in MongoDB for ${formData.candidateName}.`);
  };

  // --- Handlers: Candidate Tracker ---
  const handleCreateCandidateRow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCandDraft.candidateName.trim()) {
      showToast('warning', 'Missing Name', 'Please enter Candidate Name.');
      return;
    }

    lastLocalEditAtRef.current = Date.now();
    inFlightSavesRef.current += 1;
    setIsSavingDb(true);
    const maxSNo = candidateEntries.reduce((max, c) => Math.max(max, Number(c.sNo) || 0), 0);
    const entry: CandidateTrackerEntry = {
      ...newCandDraft,
      id: `ctrk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sNo: maxSNo + 1,
      candidateName: newCandDraft.candidateName.trim(),
      positionAppliedFor: newCandDraft.positionAppliedFor.trim()
    };

    const nextEntries = [...candidateEntries, entry];
    setCandidateEntries(nextEntries);
    saveLocalCache(config, dailyLogs, nextEntries);
    setIsAddingCandidate(false);
    setNewCandDraft({
      candidateName: '',
      positionAppliedFor: '',
      source: 'Naukri',
      cvReceivedDate: getTodayIso(),
      r1InterviewDate: '',
      r1Status: '',
      r2InterviewDate: '',
      r2Status: '',
      finalStatus: 'In Pipeline (R1 Pending)',
      offerJoiningDate: '',
      recruiter: 'Satyaveer Singh',
      remarks: ''
    });

    const upsertSyncedDailyLogs = (logsToUpsert: Array<DailyUpdateLogEntry | null | undefined>) => {
      const valid = logsToUpsert.filter((l): l is DailyUpdateLogEntry => Boolean(l && l.id));
      if (valid.length === 0) return;
      setDailyLogs((prev) => {
        const next = [...prev];
        for (const incoming of valid) {
          const idx = next.findIndex(
            (l) => l.id === incoming.id || (incoming.date && l.date === incoming.date)
          );
          if (idx >= 0) {
            next[idx] = incoming;
          } else {
            next.push(incoming);
          }
        }
        next.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
        saveLocalCache(config, next, candidateEntries);
        return next;
      });
    };

    try {
      const res = await interviewTrackerApi.createCandidateEntry(entry);
      if (res?.entry) {
        setCandidateEntries((prev) => {
          const synced = prev.map((c) => (c.id === entry.id ? res.entry : c));
          saveLocalCache(config, dailyLogs, synced);
          return synced;
        });
      }
      if (res?.syncedDailyLog) {
        upsertSyncedDailyLogs([res.syncedDailyLog]);
      }
      setDbConnected(true);
      showToast('success', 'Candidate Saved', `${entry.candidateName} synced to MongoDB.`);
    } catch (err: any) {
      showToast('error', 'MongoDB Sync Failed', err?.message || `Could not save ${entry.candidateName} to MongoDB.`);
    } finally {
      lastLocalEditAtRef.current = Date.now();
      inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1);
      if (inFlightSavesRef.current === 0) setIsSavingDb(false);
    }
  };

  const handleUpdateCandidateField = async (
    id: string,
    field: keyof CandidateTrackerEntry,
    value: string
  ) => {
    lastLocalEditAtRef.current = Date.now();
    inFlightSavesRef.current += 1;
    setIsSavingDb(true);
    const nextEntries = candidateEntries.map((c) => (c.id === id ? { ...c, [field]: value } : c));
    setCandidateEntries(nextEntries);
    saveLocalCache(config, dailyLogs, nextEntries);

    try {
      const res = await interviewTrackerApi.updateCandidateEntry(id, { [field]: value });
      if (res?.entry) {
        setCandidateEntries((prev) => {
          const synced = prev.map((c) => (c.id === id ? res.entry : c));
          saveLocalCache(config, dailyLogs, synced);
          return synced;
        });
      }
      const logsToMerge = Array.isArray(res?.syncedDailyLogs) && res.syncedDailyLogs.length > 0
        ? res.syncedDailyLogs
        : res?.syncedDailyLog
          ? [res.syncedDailyLog]
          : [];
      if (logsToMerge.length > 0) {
        setDailyLogs((prev) => {
          const next = [...prev];
          for (const incoming of logsToMerge) {
            const idx = next.findIndex(
              (l) => l.id === incoming.id || (incoming.date && l.date === incoming.date)
            );
            if (idx >= 0) next[idx] = incoming;
            else next.push(incoming);
          }
          next.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
          saveLocalCache(config, next, candidateEntries);
          return next;
        });
      }
      setDbConnected(true);
    } catch (err: any) {
      showToast('error', 'MongoDB Sync Failed', err?.message || 'Could not save candidate update.');
    } finally {
      lastLocalEditAtRef.current = Date.now();
      inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1);
      if (inFlightSavesRef.current === 0) setIsSavingDb(false);
    }
  };

  const handleDeleteCandidateRow = async (id: string) => {
    lastLocalEditAtRef.current = Date.now();
    inFlightSavesRef.current += 1;
    setIsSavingDb(true);
    const nextEntries = candidateEntries.filter((c) => c.id !== id);
    setCandidateEntries(nextEntries);
    saveLocalCache(config, dailyLogs, nextEntries);

    try {
      const res = await interviewTrackerApi.deleteCandidateEntry(id);
      if (res?.syncedDailyLog) {
        const incoming = res.syncedDailyLog;
        setDailyLogs((prev) => {
          const next = prev.some((l) => l.id === incoming.id || l.date === incoming.date)
            ? prev.map((l) => (l.id === incoming.id || l.date === incoming.date ? incoming : l))
            : [...prev, incoming];
          next.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
          saveLocalCache(config, next, nextEntries);
          return next;
        });
      }
      setDbConnected(true);
      showToast('info', 'Candidate Removed', 'Row deleted from MongoDB.');
    } catch (err: any) {
      showToast('error', 'Delete Sync Failed', err?.message || 'Could not delete candidate from MongoDB.');
    } finally {
      lastLocalEditAtRef.current = Date.now();
      inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1);
      if (inFlightSavesRef.current === 0) setIsSavingDb(false);
    }
  };

  const handleSyncFromAts = async () => {
    setIsSyncingAts(true);
    try {
      const res = await interviewTrackerApi.syncFromAts();
      const nextCands = res?.candidateEntries || candidateEntries;
      const nextLogs = Array.isArray(res?.dailyLogs) ? res.dailyLogs : dailyLogs;
      if (res?.candidateEntries) {
        setCandidateEntries(nextCands);
      }
      if (Array.isArray(res?.dailyLogs)) {
        setDailyLogs(nextLogs);
      }
      saveLocalCache(config, nextLogs, nextCands);
      showToast(
        'success',
        'ATS Sync Complete',
        res.addedCount > 0
          ? `Imported ${res.addedCount} candidate(s) from ATS into Candidate Tracker.`
          : 'All ATS candidates are already present in the Candidate Tracker.'
      );
    } catch (err: any) {
      showToast('error', 'Sync Failed', err?.message || 'Could not sync candidates from ATS.');
    } finally {
      setIsSyncingAts(false);
    }
  };

  const handleExportExcel = () => {
    const url = interviewTrackerApi.getExportExcelUrl();
    window.open(url, '_blank');
    showToast('success', 'Exporting Tracker', 'Downloading 3-sheet Interview Tracker (.xlsx)...');
  };

  // Filtered Daily Logs for Tab 2
  const filteredDailyLogs = useMemo(() => {
    return dailyLogs.filter((l) => {
      if (filterByReportingMonth && !matchesSelectedMonth(l.date)) return false;
      if (logDateFrom && (!l.date || l.date < logDateFrom)) return false;
      if (logDateTo && (!l.date || l.date > logDateTo)) return false;
      if (logRecruiterFilter !== 'all' && l.submittedBy !== logRecruiterFilter) return false;
      if (logSearch.trim()) {
        const q = logSearch.toLowerCase();
        const hit =
          (l.submittedBy || '').toLowerCase().includes(q) ||
          (l.date || '').toLowerCase().includes(q) ||
          (l.remarks || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [dailyLogs, filterByReportingMonth, matchesSelectedMonth, logDateFrom, logDateTo, logRecruiterFilter, logSearch]);

  const logTotalPages = Math.max(1, Math.ceil(filteredDailyLogs.length / logPageSize));
  const safeLogPage = Math.min(Math.max(1, logPage), logTotalPages);
  const paginatedDailyLogs = useMemo(() => {
    const start = (safeLogPage - 1) * logPageSize;
    return filteredDailyLogs.slice(start, start + logPageSize);
  }, [filteredDailyLogs, safeLogPage, logPageSize]);

  useEffect(() => {
    setLogPage(1);
  }, [filterByReportingMonth, logDateFrom, logDateTo, logRecruiterFilter, logSearch]);

  // Totals row for Daily Update Log table
  const filteredLogTotals = useMemo(() => {
    return filteredDailyLogs.reduce(
      (acc, l) => {
        acc.callsMade += toSafeNum(l.callsMade);
        acc.newCvsReceived += toSafeNum(l.newCvsReceived);
        acc.newCvsScreened += toSafeNum(l.newCvsScreened);
        acc.srcNaukri += toSafeNum(l.srcNaukri);
        acc.srcLinkedin += toSafeNum(l.srcLinkedin);
        acc.srcApna += toSafeNum(l.srcApna);
        acc.srcReferrals += toSafeNum(l.srcReferrals);
        acc.srcOther += toSafeNum(l.srcOther);
        acc.r1Done += toSafeNum(l.r1Done);
        acc.clearedToR2 += toSafeNum(l.clearedToR2);
        acc.r2Done += toSafeNum(l.r2Done);
        acc.clearedToR3 += toSafeNum(l.clearedToR3);
        acc.r3Done += toSafeNum(l.r3Done);
        acc.finallySelected += toSafeNum(l.finallySelected);
        return acc;
      },
      {
        callsMade: 0,
        newCvsReceived: 0,
        newCvsScreened: 0,
        srcNaukri: 0,
        srcLinkedin: 0,
        srcApna: 0,
        srcReferrals: 0,
        srcOther: 0,
        r1Done: 0,
        clearedToR2: 0,
        r2Done: 0,
        clearedToR3: 0,
        r3Done: 0,
        finallySelected: 0
      }
    );
  }, [filteredDailyLogs]);

  // Filtered Candidate Entries for Tab 3
  const filteredCandidates = useMemo(() => {
    return candidateEntries.filter((c) => {
      if (filterByReportingMonth && !matchesSelectedMonth(c.cvReceivedDate || c.r1InterviewDate)) {
        return false;
      }
      if (candDateFrom || candDateTo) {
        const targetDate = c[candDateField] || '';
        if (!targetDate) return false;
        if (candDateFrom && targetDate < candDateFrom) return false;
        if (candDateTo && targetDate > candDateTo) return false;
      }
      if (candSourceFilter !== 'all' && c.source !== candSourceFilter) return false;
      if (candStatusFilter !== 'all' && (c.finalStatus || '') !== candStatusFilter) return false;
      if (candRecruiterFilter !== 'all' && c.recruiter !== candRecruiterFilter) return false;
      if (candSearch.trim()) {
        const q = candSearch.toLowerCase();
        const hit =
          (c.candidateName || '').toLowerCase().includes(q) ||
          (c.positionAppliedFor || '').toLowerCase().includes(q) ||
          (c.recruiter || '').toLowerCase().includes(q) ||
          (c.remarks || '').toLowerCase().includes(q) ||
          (c.source || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [
    candidateEntries,
    filterByReportingMonth,
    matchesSelectedMonth,
    candDateField,
    candDateFrom,
    candDateTo,
    candSourceFilter,
    candStatusFilter,
    candRecruiterFilter,
    candSearch
  ]);

  const candTotalPages = Math.max(1, Math.ceil(filteredCandidates.length / candPageSize));
  const safeCandPage = Math.min(Math.max(1, candPage), candTotalPages);
  const paginatedCandidates = useMemo(() => {
    const start = (safeCandPage - 1) * candPageSize;
    return filteredCandidates.slice(start, start + candPageSize);
  }, [filteredCandidates, safeCandPage, candPageSize]);

  useEffect(() => {
    setCandPage(1);
  }, [filterByReportingMonth, candDateField, candDateFrom, candDateTo, candSourceFilter, candStatusFilter, candRecruiterFilter, candSearch]);

  const sourceSplitRows = [
    { label: 'Naukri', count: dashboardMetrics.funnel.srcNaukri, color: 'bg-blue-600' },
    { label: 'LinkedIn', count: dashboardMetrics.funnel.srcLinkedin, color: 'bg-sky-500' },
    { label: 'Apna', count: dashboardMetrics.funnel.srcApna, color: 'bg-emerald-500' },
    { label: 'Referrals', count: dashboardMetrics.funnel.srcReferrals, color: 'bg-purple-500' },
    { label: 'Other', count: dashboardMetrics.funnel.srcOther, color: 'bg-slate-400' }
  ];

  return (
    <div className="space-y-4 font-sans pb-8">
      {ceoOnly && isLoading && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-12 max-w-6xl mx-auto flex flex-col items-center justify-center gap-3 text-slate-500">
          <RefreshCw size={22} className="animate-spin text-blue-600" />
          <span className="text-xs font-medium">Loading Shortlisted Candidates...</span>
        </div>
      )}

      {!ceoOnly && (
        <>
          {/* Top Banner Header matching the Tracker Sheet identity */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="bg-[#1e3a6d] text-white px-5 py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
              <div>
                <h1 className="text-base sm:text-lg font-bold tracking-wide uppercase">
                  TALENT ACQUISITION — INTERVIEW TRACKER &amp; HIRING STATUS
                </h1>
                <p className="text-[11px] sm:text-xs text-blue-100/90 italic mt-0.5">
                  Auto-updates from &apos;Daily Update Log&apos; and &apos;Candidate Tracker&apos; — edits sync live across all tabs
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Month Scope Toggle */}
                <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs cursor-pointer select-none transition">
                  <input
                    type="checkbox"
                    checked={filterByReportingMonth}
                    onChange={(e) => setFilterByReportingMonth(e.target.checked)}
                    className="rounded border-white/40 accent-blue-400"
                  />
                  <span>Filter by {config.reportingMonth} {config.reportingYear}</span>
                </label>

                <button
                  onClick={handleExportExcel}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-[#1e3a6d] hover:bg-blue-50 font-semibold text-xs transition shadow-xs cursor-pointer"
                  title="Download 3-sheet Excel workbook"
                >
                  <Download size={14} />
                  <span>Export Excel</span>
                </button>
              </div>
            </div>

            {/* 3-Tab Navigation Bar */}
            <div className="px-4 py-2.5 bg-slate-50/80 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-slate-200/80 shadow-2xs">
                <button
                  onClick={() => setActiveTab('dashboard')}
                  className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${activeTab === 'dashboard'
                    ? 'bg-[#2563eb] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                >
                  <BarChart3 size={14} />
                  <span>Dashboard</span>
                </button>

                <button
                  onClick={() => setActiveTab('update-log')}
                  className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${activeTab === 'update-log'
                    ? 'bg-[#2563eb] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                >
                  <ClipboardList size={14} />
                  <span>Daily Update Log</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] ${activeTab === 'update-log' ? 'bg-blue-800/80 text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                  >
                    {dailyLogs.length}
                  </span>
                </button>

                <button
                  onClick={() => setActiveTab('candidate-tracker')}
                  className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${activeTab === 'candidate-tracker'
                    ? 'bg-[#2563eb] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                >
                  <Users size={14} />
                  <span>Candidate Tracker</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] ${activeTab === 'candidate-tracker' ? 'bg-blue-800/80 text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                  >
                    {candidateEntries.length}
                  </span>
                </button>
              </div>

              <div className="flex items-center gap-2 text-[11px] text-slate-500">
                {isSavingDb ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 font-medium border border-blue-200/70">
                    <RefreshCw size={12} className="animate-spin" />
                    Syncing...
                  </span>
                ) : dbConnected ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-medium border border-emerald-200/70">
                    <CheckCircle2 size={12} />
                    Auto-Synced
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 font-medium border border-amber-200/70">
                    <Database size={12} />
                    Reconnecting...
                  </span>
                )}
              </div>
            </div>
          </div>

          {isLoading ? (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-12 flex flex-col items-center justify-center gap-3 text-slate-500">
              <RefreshCw size={22} className="animate-spin text-blue-600" />
              <span className="text-xs font-medium">Loading Interview Tracker workspace...</span>
            </div>
          ) : (
            <>
              {/* ================================================================= */}
              {/* TAB 1: DASHBOARD                                                  */}
              {/* ================================================================= */}
              {activeTab === 'dashboard' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* Left Column (7 cols): Hiring Status + Interview Funnel + Candidate Pipeline */}
                  <div className="lg:col-span-7 space-y-5">
                    {/* 1. MONTH-TO-DATE HIRING STATUS */}
                    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
                      <div className="bg-[#2b4c8c] text-white px-4 py-2.5 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Calendar size={15} />
                          <h2 className="text-xs font-bold tracking-wider uppercase">
                            MONTH-TO-DATE HIRING STATUS
                          </h2>
                        </div>
                        <span className="text-[11px] text-blue-100 font-medium">
                          {dashboardMetrics.pctAchieved.toFixed(1)}% Achieved
                        </span>
                      </div>

                      <div className="divide-y divide-slate-100 text-xs">
                        {/* Reporting Month */}
                        <div className="grid grid-cols-12 items-center px-4 py-2.5 hover:bg-slate-50/70">
                          <div className="col-span-7 font-medium text-slate-700">Reporting Month</div>
                          <div className="col-span-5 flex items-center justify-end gap-1.5">
                            <select
                              value={config.reportingMonth}
                              onChange={(e) => handleConfigChange({ reportingMonth: e.target.value })}
                              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 focus:outline-none focus:border-blue-500"
                            >
                              {MONTHS.map((m) => (
                                <option key={m} value={m}>{m}</option>
                              ))}
                            </select>
                            <input
                              type="number"
                              min={2020}
                              max={2035}
                              value={config.reportingYear}
                              onChange={(e) => handleConfigChange({ reportingYear: Number(e.target.value) || 2026 })}
                              className="w-16 px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 text-center focus:outline-none focus:border-blue-500"
                            />
                          </div>
                        </div>

                        {/* Monthly Hiring Target (positions) */}
                        <div className="grid grid-cols-12 items-center px-4 py-2.5 bg-amber-50/40">
                          <div className="col-span-7 font-medium text-slate-800">
                            Monthly Hiring Target (positions)
                          </div>
                          <div className="col-span-5 flex justify-end">
                            <input
                              type="number"
                              min={0}
                              value={config.monthlyHiringTarget}
                              onChange={(e) =>
                                handleConfigChange({ monthlyHiringTarget: toSafeNum(e.target.value) })
                              }
                              className="w-24 px-3 py-1 rounded-lg border border-amber-300 bg-amber-100/70 text-blue-700 font-bold text-xs text-center focus:outline-none focus:ring-2 focus:ring-amber-400/50"
                            />
                          </div>
                        </div>

                        {/* Closed So Far (Selected/Joined) */}
                        <div className="grid grid-cols-12 items-center px-4 py-2.5 hover:bg-slate-50/70">
                          <div className="col-span-7 font-medium text-slate-700">
                            Closed So Far (Selected/Joined)
                          </div>
                          <div className="col-span-5 text-right font-bold text-emerald-700 text-sm pr-2">
                            {dashboardMetrics.closedSoFar}
                          </div>
                        </div>

                        {/* Still Open */}
                        <div className="grid grid-cols-12 items-center px-4 py-2.5 hover:bg-slate-50/70">
                          <div className="col-span-7 font-medium text-slate-700">Still Open</div>
                          <div className="col-span-5 text-right font-bold text-slate-800 text-sm pr-2">
                            {dashboardMetrics.stillOpen}
                          </div>
                        </div>

                        {/* Days Left in Month */}
                        <div className="grid grid-cols-12 items-center px-4 py-2.5 hover:bg-slate-50/70">
                          <div className="col-span-7 font-medium text-slate-700">Days Left in Month</div>
                          <div className="col-span-5 text-right font-bold text-slate-800 text-sm pr-2">
                            {dashboardMetrics.daysLeftInMonth}
                          </div>
                        </div>

                        {/* % of Target Achieved */}
                        <div className="px-4 py-3 bg-slate-50/60 space-y-2">
                          <div className="grid grid-cols-12 items-center">
                            <div className="col-span-7 font-bold text-slate-800">% of Target Achieved</div>
                            <div className="col-span-5 text-right font-bold text-blue-700 text-sm pr-2">
                              {dashboardMetrics.pctAchieved.toFixed(1)}%
                            </div>
                          </div>
                          <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-blue-600 to-emerald-500 rounded-full transition-all duration-500"
                              style={{ width: `${Math.min(100, dashboardMetrics.pctAchieved)}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* 2. INTERVIEW FUNNEL — MONTH TO DATE */}
                    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
                      <div className="bg-[#2b4c8c] text-white px-4 py-2.5 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <TrendingUp size={15} />
                          <h2 className="text-xs font-bold tracking-wider uppercase">
                            INTERVIEW FUNNEL — MONTH TO DATE
                          </h2>
                        </div>
                        <span className="text-[11px] text-blue-100">From Daily Update Log</span>
                      </div>

                      {/* Visual Round Funnel Boxes (Selected / Total) synced live from Daily Update Log */}
                      <div className="px-4 py-3 bg-slate-50/70 border-b border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="flex flex-col items-center gap-1.5">
                          <span className="text-[11px] font-bold text-slate-700">R1 Done</span>
                          <DiagonalRatioBox
                            selectedValue={dashboardMetrics.funnel.clearedToR2}
                            totalValue={dashboardMetrics.funnel.r1Done}
                            selectedTitle="Cleared to R2"
                            totalTitle="Total R1 Done"
                            isTotalsRow
                          />
                          <span className="text-[10px] text-slate-500">Cleared / Total</span>
                        </div>

                        <div className="flex flex-col items-center gap-1.5">
                          <span className="text-[11px] font-bold text-slate-700">R2 Done</span>
                          <DiagonalRatioBox
                            selectedValue={dashboardMetrics.funnel.clearedToR3}
                            totalValue={dashboardMetrics.funnel.r2Done}
                            selectedTitle="Cleared to R3"
                            totalTitle="Total R2 Done"
                            isTotalsRow
                          />
                          <span className="text-[10px] text-slate-500">Cleared / Total</span>
                        </div>

                        <div className="flex flex-col items-center gap-1.5">
                          <span className="text-[11px] font-bold text-slate-700">R3 Done</span>
                          <DiagonalRatioBox
                            selectedValue={dashboardMetrics.funnel.finallySelected}
                            totalValue={dashboardMetrics.funnel.r3Done}
                            selectedTitle="Finally Selected"
                            totalTitle="Total R3 Done"
                            isTotalsRow
                          />
                          <span className="text-[10px] text-slate-500">Selected / Total</span>
                        </div>

                        <div className="flex flex-col items-center gap-1.5">
                          <span className="text-[11px] font-bold text-emerald-700">Shortlisted</span>
                          <button
                            type="button"
                            onClick={() => setShortlistModalTarget({ mode: 'all' })}
                            className="w-[96px] h-[44px] rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 flex items-center justify-center gap-1.5 font-bold text-sm text-emerald-700 shadow-2xs transition cursor-pointer"
                            title="Click to view all Shortlisted Candidates, CVs & Evaluation Forms"
                          >
                            <span>{dashboardMetrics.funnel.finallySelected}</span>
                            <ExternalLink size={12} className="text-emerald-600" />
                          </button>
                          <span className="text-[10px] text-emerald-600 font-medium">Finalized • View List</span>
                        </div>
                      </div>

                      <div className="divide-y divide-slate-100 text-xs">
                        {[
                          { label: 'Total Calls Made', value: dashboardMetrics.funnel.totalCallsMade },
                          { label: 'New CVs Received', value: dashboardMetrics.funnel.newCvsReceived },
                          { label: 'New CVs Screened/Called', value: dashboardMetrics.funnel.newCvsScreened },
                          { label: 'R1 Interviews Done', value: dashboardMetrics.funnel.r1Done },
                          { label: 'Cleared to R2', value: dashboardMetrics.funnel.clearedToR2 },
                          { label: 'R2 Interviews Done', value: dashboardMetrics.funnel.r2Done },
                          { label: 'Cleared to R3', value: dashboardMetrics.funnel.clearedToR3 },
                          { label: 'R3 Interviews Done', value: dashboardMetrics.funnel.r3Done },
                          { label: 'Finally Selected', value: dashboardMetrics.funnel.finallySelected, highlight: true },
                          { label: 'R1 → R2 Conversion', value: `${dashboardMetrics.r1ToR2Conversion}%`, isPct: true },
                          { label: 'R2 → R3 Conversion', value: `${dashboardMetrics.r2ToR3Conversion}%`, isPct: true },
                          { label: 'R3 → Selection Conversion', value: `${dashboardMetrics.r3ToSelectionConversion}%`, isPct: true }
                        ].map((row) => (
                          <div
                            key={row.label}
                            className={`grid grid-cols-12 items-center px-4 py-2.5 ${row.isPct ? 'bg-blue-50/40' : 'hover:bg-slate-50/70'
                              }`}
                          >
                            <div className={`col-span-8 ${row.isPct || row.highlight ? 'font-bold text-slate-900' : 'font-medium text-slate-700'}`}>
                              {row.label}
                            </div>
                            <div
                              className={`col-span-4 text-right pr-2 font-bold text-sm ${row.highlight
                                ? 'text-emerald-700'
                                : row.isPct
                                  ? 'text-blue-700'
                                  : 'text-slate-800'
                                }`}
                            >
                              {row.value}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Right Column (5 cols): Source Split + Candidate Pipeline */}
                  <div className="lg:col-span-5 space-y-5">
                    {/* 3. NEW CVs — SOURCE SPLIT (MTD) */}
                    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
                      <div className="bg-[#2b4c8c] text-white px-4 py-2.5 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Layers size={15} />
                          <h2 className="text-xs font-bold tracking-wider uppercase">
                            NEW CVs — SOURCE SPLIT (MTD)
                          </h2>
                        </div>
                        <span className="text-[11px] text-blue-100">From Daily Update Log</span>
                      </div>

                      <div className="divide-y divide-slate-100 text-xs">
                        {sourceSplitRows.map((src) => {
                          const share =
                            dashboardMetrics.totalSourceCvs > 0
                              ? Math.round((src.count / dashboardMetrics.totalSourceCvs) * 100)
                              : 0;
                          return (
                            <div key={src.label} className="px-4 py-2.5 hover:bg-slate-50/70 space-y-1.5">
                              <div className="flex items-center justify-between">
                                <span className="font-medium text-slate-700">{src.label}</span>
                                <div className="flex items-center gap-2">
                                  <span className="text-[11px] text-slate-400">{share}%</span>
                                  <span className="font-bold text-slate-800 text-sm w-10 text-right">
                                    {src.count}
                                  </span>
                                </div>
                              </div>
                              <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className={`h-full ${src.color} rounded-full transition-all duration-300`}
                                  style={{ width: `${share}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}

                        <div className="flex items-center justify-between px-4 py-3 bg-slate-50 font-bold text-slate-900">
                          <span>Total New CVs</span>
                          <span className="text-sm text-blue-700">{dashboardMetrics.totalSourceCvs}</span>
                        </div>
                      </div>
                    </div>

                    {/* 4. CANDIDATE PIPELINE — CURRENT STATUS */}
                    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
                      <div className="bg-[#2b4c8c] text-white px-4 py-2.5 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Users size={15} />
                          <h2 className="text-xs font-bold tracking-wider uppercase">
                            CANDIDATE PIPELINE — CURRENT STATUS
                          </h2>
                        </div>
                        <span className="text-[11px] text-blue-100">From Candidate Tracker</span>
                      </div>

                      <div className="divide-y divide-slate-100 text-xs">
                        {[
                          { label: 'In Pipeline (R1 Pending)', count: dashboardMetrics.pipeline.inPipelineR1Pending, tone: 'text-sky-700' },
                          { label: 'R1 Cleared / R2 Pending', count: dashboardMetrics.pipeline.r1ClearedR2Pending, tone: 'text-blue-700' },
                          { label: 'R2 Cleared / Offer Pending', count: dashboardMetrics.pipeline.r2ClearedOfferPending, tone: 'text-indigo-700' },
                          { label: 'Selected', count: dashboardMetrics.pipeline.selected, tone: 'text-emerald-700' },
                          { label: 'Joined', count: dashboardMetrics.pipeline.joined, tone: 'text-teal-700' },
                          { label: 'Rejected', count: dashboardMetrics.pipeline.rejected, tone: 'text-rose-700' },
                          { label: 'Not Interested', count: dashboardMetrics.pipeline.dropped, tone: 'text-slate-600' }
                        ].map((row) => (
                          <div key={row.label} className="grid grid-cols-12 items-center px-4 py-2.5 hover:bg-slate-50/70">
                            <div className="col-span-9 font-medium text-slate-700">{row.label}</div>
                            <div className={`col-span-3 text-right pr-2 font-bold text-sm ${row.tone}`}>
                              {row.count}
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Secondary status summary if Hold / Pending / Offered Not accepted exist */}
                      {(dashboardMetrics.pipeline.hold > 0 ||
                        dashboardMetrics.pipeline.pending > 0 ||
                        dashboardMetrics.pipeline.offeredNotAccepted > 0) && (
                          <div className="px-4 py-2.5 bg-slate-50/80 border-t border-slate-100 flex flex-wrap gap-2 text-[11px]">
                            {dashboardMetrics.pipeline.hold > 0 && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-medium">
                                Hold: {dashboardMetrics.pipeline.hold}
                              </span>
                            )}
                            {dashboardMetrics.pipeline.pending > 0 && (
                              <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 font-medium">
                                Pending: {dashboardMetrics.pipeline.pending}
                              </span>
                            )}
                            {dashboardMetrics.pipeline.offeredNotAccepted > 0 && (
                              <span className="px-2 py-0.5 rounded-full bg-orange-100 text-orange-800 font-medium">
                                Offered Not Accepted: {dashboardMetrics.pipeline.offeredNotAccepted}
                              </span>
                            )}
                          </div>
                        )}
                    </div>
                  </div>
                </div>
              )}

              {/* ================================================================= */}
              {/* TAB 2: DAILY TALENT UPDATE LOG                                    */}
              {/* ================================================================= */}
              {activeTab === 'update-log' && (
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
                  {/* Sub-header & Toolbar */}
                  <div className="px-4 py-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
                    <div>
                      <h2 className="text-sm font-bold text-[#1e3a6d] tracking-wide uppercase">
                        DAILY TALENT UPDATE LOG
                      </h2>
                      <p className="text-[11px] text-slate-500 italic">
                        Fill in ONE row per working day. Numeric cells feed the Dashboard automatically.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative">
                        <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={logSearch}
                          onChange={(e) => setLogSearch(e.target.value)}
                          placeholder="Search date, recruiter, remarks..."
                          className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:border-blue-500 w-48"
                        />
                      </div>

                      <select
                        value={logRecruiterFilter}
                        onChange={(e) => setLogRecruiterFilter(e.target.value)}
                        className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-700 focus:outline-none focus:border-blue-500"
                      >
                        <option value="all">All Recruiters</option>
                        {recruiterOptions.map((r) => (
                          <option key={r} value={r}>{r}</option>
                        ))}
                      </select>

                      {/* Date Range Filter */}
                      <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-2 py-1">
                        <Calendar size={12} className="text-slate-400 shrink-0" />
                        <input
                          type="date"
                          value={logDateFrom}
                          onChange={(e) => setLogDateFrom(e.target.value)}
                          title="From Date"
                          aria-label="Log From Date"
                          className="text-xs text-slate-700 bg-transparent focus:outline-none"
                        />
                        <span className="text-slate-400 text-[11px]">to</span>
                        <input
                          type="date"
                          value={logDateTo}
                          onChange={(e) => setLogDateTo(e.target.value)}
                          title="To Date"
                          aria-label="Log To Date"
                          className="text-xs text-slate-700 bg-transparent focus:outline-none"
                        />
                        {(logDateFrom || logDateTo) && (
                          <button
                            type="button"
                            onClick={() => {
                              setLogDateFrom('');
                              setLogDateTo('');
                            }}
                            title="Clear date filter"
                            className="p-0.5 rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                          >
                            <X size={12} />
                          </button>
                        )}
                      </div>

                      <button
                        onClick={handleAddDailyLog}
                        className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#2563eb] hover:bg-blue-700 text-white font-semibold text-xs shadow-xs transition cursor-pointer"
                      >
                        <Plus size={14} />
                        <span>Add Daily Row</span>
                      </button>
                    </div>
                  </div>

                  {/* 16-Column Spreadsheet Table with Diagonal-Split Round Funnel Boxes */}
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-xs min-w-[1440px]">
                      <thead>
                        {/* Group Header Row */}
                        <tr className="bg-[#2b4c8c] text-white">
                          <th colSpan={3} className="py-1.5 px-2 border-r border-blue-800/60" />
                          <th
                            colSpan={5}
                            className="py-1.5 px-2 text-center font-bold tracking-wide text-[11px] uppercase border-r border-blue-800/60 bg-[#1e3a6d]"
                          >
                            Source Split — New CVs
                          </th>
                          <th
                            colSpan={4}
                            className="py-1.5 px-2 text-center font-bold tracking-wide text-[10px] uppercase border-r border-blue-800/60 bg-[#1e3a6d]"
                          >
                            Interview Rounds (Selected / Total)
                          </th>
                          <th colSpan={2} className="py-1.5 px-2" />
                        </tr>
                        {/* Column Header Row */}
                        <tr className="bg-[#1e3a6d] text-white text-[11px] font-semibold">
                          <th className="py-2.5 px-2 border-r border-blue-800/50 text-center w-32">Date</th>
                          <th className="py-2.5 px-2 border-r border-blue-800/50 text-left w-40">Submitted By</th>
                          <th className="py-2.5 px-2 border-r border-blue-800/50 text-center w-20">Calls Made</th>
                          <th className="py-2.5 px-2 border-r border-blue-800/50 text-center w-20 bg-[#24437a]">Src: Naukri</th>
                          <th className="py-2.5 px-2 border-r border-blue-800/50 text-center w-20 bg-[#24437a]">Src: LinkedIn</th>
                          <th className="py-2.5 px-2 border-r border-blue-800/50 text-center w-20 bg-[#24437a]">Src: Apna</th>
                          <th className="py-2.5 px-2 border-r border-blue-800/50 text-center w-24 bg-[#24437a]">Src: Referrals</th>
                          <th className="py-2.5 px-2 border-r border-blue-800/50 text-center w-20 bg-[#24437a]">Src: Other</th>
                          <th className="py-2 px-2 border-r border-blue-800/50 text-center w-28">
                            <div>R1 Done</div>
                            <div className="text-[9px] font-normal text-blue-200/90">Cleared / Total</div>
                          </th>
                          <th className="py-2 px-2 border-r border-blue-800/50 text-center w-28">
                            <div>R2 Done</div>
                            <div className="text-[9px] font-normal text-blue-200/90">Cleared / Total</div>
                          </th>
                          <th className="py-2 px-2 border-r border-blue-800/50 text-center w-28">
                            <div>R3 Done</div>
                            <div className="text-[9px] font-normal text-blue-200/90">Selected / Total</div>
                          </th>
                          <th className="py-2 px-2 border-r border-blue-800/50 text-center w-28">
                            <div>Shortlisted</div>
                            <div className="text-[9px] font-normal text-emerald-200/90">Finalized • View List</div>
                          </th>
                          <th className="py-2.5 px-2 border-r border-blue-800/50 text-left min-w-[200px]">Remarks</th>
                          <th className="py-2.5 px-2 text-center w-12">Del</th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-slate-200/80">
                        {filteredDailyLogs.length === 0 ? (
                          <tr>
                            <td colSpan={14} className="py-12 text-center text-slate-400">
                              <div className="flex flex-col items-center gap-2">
                                <ClipboardList size={28} className="text-slate-300" />
                                <p className="text-xs font-medium text-slate-500">
                                  No daily update log rows yet.
                                </p>
                                <button
                                  onClick={handleAddDailyLog}
                                  className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 text-blue-700 hover:bg-blue-100 font-semibold text-xs transition cursor-pointer"
                                >
                                  <Plus size={13} />
                                  <span>Add First Daily Log Row</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        ) : (
                          paginatedDailyLogs.map((row) => (
                            <tr key={row.id} className="hover:bg-blue-50/30 transition-colors">
                              <td className="p-1 border-r border-slate-200/70">
                                <input
                                  type="date"
                                  value={row.date || ''}
                                  onChange={(e) => handleUpdateDailyLogField(row.id, 'date', e.target.value)}
                                  className="w-full px-1.5 py-1 rounded bg-transparent hover:bg-white focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500 text-center text-slate-700"
                                />
                              </td>
                              <td className="p-1 border-r border-slate-200/70">
                                <input
                                  type="text"
                                  list="tracker-recruiters-datalist"
                                  value={row.submittedBy || ''}
                                  onChange={(e) => handleUpdateDailyLogField(row.id, 'submittedBy', e.target.value)}
                                  placeholder="Recruiter name"
                                  className="w-full px-2 py-1 rounded bg-transparent hover:bg-white focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-800 font-medium"
                                />
                              </td>
                              {(
                                [
                                  'callsMade',
                                  'srcNaukri',
                                  'srcLinkedin',
                                  'srcApna',
                                  'srcReferrals',
                                  'srcOther'
                                ] as Array<keyof DailyUpdateLogEntry>
                              ).map((field) => (
                                <td
                                  key={field}
                                  className={`p-1 border-r border-slate-200/70 ${field.startsWith('src') ? 'bg-blue-50/20' : ''
                                    }`}
                                >
                                  <input
                                    type="number"
                                    min={0}
                                    value={Number(row[field] ?? 0)}
                                    onChange={(e) =>
                                      handleUpdateDailyLogField(row.id, field, toSafeNum(e.target.value))
                                    }
                                    className="w-full px-1 py-1 rounded bg-transparent hover:bg-white focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500 text-center font-medium text-slate-800"
                                  />
                                </td>
                              ))}

                              {/* R1 Done Diagonal Box: Cleared to R2 (top-left) / Total R1 Done (bottom-right) */}
                              <td className="p-1.5 border-r border-slate-200/70 text-center">
                                <DiagonalRatioBox
                                  selectedValue={Number(row.clearedToR2 ?? 0)}
                                  totalValue={Number(row.r1Done ?? 0)}
                                  selectedTitle="Selected / Cleared to R2"
                                  totalTitle="Total R1 Done"
                                  editable
                                  onSelectedChange={(val) => handleUpdateDailyLogField(row.id, 'clearedToR2', val)}
                                  onTotalChange={(val) => handleUpdateDailyLogField(row.id, 'r1Done', val)}
                                />
                              </td>

                              {/* R2 Done Diagonal Box: Cleared to R3 (top-left) / Total R2 Done (bottom-right) */}
                              <td className="p-1.5 border-r border-slate-200/70 text-center">
                                <DiagonalRatioBox
                                  selectedValue={Number(row.clearedToR3 ?? 0)}
                                  totalValue={Number(row.r2Done ?? 0)}
                                  selectedTitle="Selected / Cleared to R3"
                                  totalTitle="Total R2 Done"
                                  editable
                                  onSelectedChange={(val) => handleUpdateDailyLogField(row.id, 'clearedToR3', val)}
                                  onTotalChange={(val) => handleUpdateDailyLogField(row.id, 'r2Done', val)}
                                />
                              </td>

                              {/* R3 Done Diagonal Box: Finally Selected (top-left) / Total R3 Done (bottom-right) */}
                              <td className="p-1.5 border-r border-slate-200/70 text-center">
                                <DiagonalRatioBox
                                  selectedValue={Number(row.finallySelected ?? 0)}
                                  totalValue={Number(row.r3Done ?? 0)}
                                  selectedTitle="Selected / Finalized from R3"
                                  totalTitle="Total R3 Done"
                                  editable
                                  onSelectedChange={(val) => handleUpdateDailyLogField(row.id, 'finallySelected', val)}
                                  onTotalChange={(val) => handleUpdateDailyLogField(row.id, 'r3Done', val)}
                                />
                              </td>

                              {/* Shortlisted (Finalized) Box — synced in real time & opens Shortlisted Candidates Popup */}
                              <td className="p-1.5 border-r border-slate-200/70 text-center">
                                <div className="mx-auto w-[108px] h-[44px] rounded-lg border border-emerald-200 bg-emerald-50/50 flex items-center overflow-hidden">
                                  <input
                                    type="number"
                                    min={0}
                                    value={Number(row.finallySelected ?? 0)}
                                    title="Shortlisted / Finalized Count"
                                    aria-label="Shortlisted Count"
                                    onFocus={(e) => e.target.select()}
                                    onChange={(e) =>
                                      handleUpdateDailyLogField(row.id, 'finallySelected', toSafeNum(e.target.value))
                                    }
                                    className="no-spinner w-11 h-full px-1 bg-transparent focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500 text-center font-bold text-emerald-700 border-r border-emerald-200/80"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setShortlistModalTarget({ mode: 'row', logId: row.id })}
                                    className="flex-1 h-full px-1.5 flex items-center justify-center gap-1 text-[10px] font-bold text-emerald-800 hover:bg-emerald-100/90 transition cursor-pointer"
                                    title="Open Shortlisted Candidates popup (CV & Evaluation Form)"
                                  >
                                    <Users size={11} className="shrink-0" />
                                    <span>
                                      List
                                      {Array.isArray(row.shortlistedCandidates) && row.shortlistedCandidates.length > 0
                                        ? ` (${row.shortlistedCandidates.length})`
                                        : ''}
                                    </span>
                                  </button>
                                </div>
                              </td>
                              <td className="p-1 border-r border-slate-200/70">
                                <input
                                  type="text"
                                  value={row.remarks || ''}
                                  onChange={(e) => handleUpdateDailyLogField(row.id, 'remarks', e.target.value)}
                                  placeholder="Add remarks..."
                                  className="w-full px-2 py-1 rounded bg-transparent hover:bg-white focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-700"
                                />
                              </td>
                              <td className="p-1 text-center">
                                <button
                                  onClick={() => handleDeleteDailyLog(row.id)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                                  title="Delete row"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>

                      {/* Totals Footer Row */}
                      {filteredDailyLogs.length > 0 && (
                        <tfoot>
                          <tr className="bg-slate-100 border-t-2 border-slate-300 font-bold text-slate-900">
                            <td colSpan={2} className="py-2.5 px-3 border-r border-slate-200 text-left uppercase text-[11px] tracking-wider">
                              MTD Totals ({filteredDailyLogs.length} rows)
                            </td>
                            <td className="py-2.5 px-2 border-r border-slate-200 text-center">{filteredLogTotals.callsMade}</td>
                            <td className="py-2.5 px-2 border-r border-slate-200 text-center text-blue-700">{filteredLogTotals.srcNaukri}</td>
                            <td className="py-2.5 px-2 border-r border-slate-200 text-center text-blue-700">{filteredLogTotals.srcLinkedin}</td>
                            <td className="py-2.5 px-2 border-r border-slate-200 text-center text-blue-700">{filteredLogTotals.srcApna}</td>
                            <td className="py-2.5 px-2 border-r border-slate-200 text-center text-blue-700">{filteredLogTotals.srcReferrals}</td>
                            <td className="py-2.5 px-2 border-r border-slate-200 text-center text-blue-700">{filteredLogTotals.srcOther}</td>
                            <td className="py-2 px-1.5 border-r border-slate-200 text-center">
                              <DiagonalRatioBox
                                selectedValue={filteredLogTotals.clearedToR2}
                                totalValue={filteredLogTotals.r1Done}
                                selectedTitle="Total Cleared to R2"
                                totalTitle="Total R1 Done"
                                isTotalsRow
                              />
                            </td>
                            <td className="py-2 px-1.5 border-r border-slate-200 text-center">
                              <DiagonalRatioBox
                                selectedValue={filteredLogTotals.clearedToR3}
                                totalValue={filteredLogTotals.r2Done}
                                selectedTitle="Total Cleared to R3"
                                totalTitle="Total R2 Done"
                                isTotalsRow
                              />
                            </td>
                            <td className="py-2 px-1.5 border-r border-slate-200 text-center">
                              <DiagonalRatioBox
                                selectedValue={filteredLogTotals.finallySelected}
                                totalValue={filteredLogTotals.r3Done}
                                selectedTitle="Total Finalized from R3"
                                totalTitle="Total R3 Done"
                                isTotalsRow
                              />
                            </td>
                            <td className="py-2 px-1.5 border-r border-slate-200 text-center">
                              <button
                                type="button"
                                onClick={() => setShortlistModalTarget({ mode: 'all' })}
                                className="mx-auto w-[108px] h-[44px] rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 flex items-center justify-center gap-1.5 font-bold text-xs text-emerald-700 shadow-2xs transition cursor-pointer"
                                title="Open all Shortlisted Candidates popup"
                              >
                                <span>{filteredLogTotals.finallySelected}</span>
                                <span className="text-[10px] font-semibold underline">Shortlisted</span>
                              </button>
                            </td>
                            <td colSpan={2} className="py-2.5 px-2" />
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>

                  {filteredDailyLogs.length > 0 && (
                    <Pagination
                      currentPage={safeLogPage}
                      totalItems={filteredDailyLogs.length}
                      pageSize={logPageSize}
                      onPageChange={setLogPage}
                      onPageSizeChange={setLogPageSize}
                      pageSizeOptions={[10, 20, 50, 100]}
                      itemLabel="logs"
                    />
                  )}
                </div>
              )}

              {/* ================================================================= */}
              {/* TAB 3: CANDIDATE-WISE INTERVIEW TRACKER                           */}
              {/* ================================================================= */}
              {activeTab === 'candidate-tracker' && (
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
                  {/* Sub-header & Controls */}
                  <div className="px-4 py-3 border-b border-slate-200 flex flex-col gap-3 bg-slate-50/50">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-bold text-[#1e3a6d] tracking-wide uppercase">
                          CANDIDATE-WISE INTERVIEW TRACKER
                        </h2>
                        <p className="text-[11px] text-slate-500 italic">
                          One row per candidate. &apos;Final Status&apos; drives the Dashboard pipeline counts — use the exact dropdown values.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          onClick={handleSyncFromAts}
                          disabled={isSyncingAts}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-semibold text-xs transition cursor-pointer disabled:opacity-60"
                          title="Pull existing ATS candidates into this tracker"
                        >
                          <Database size={13} className={isSyncingAts ? 'animate-pulse text-blue-600' : 'text-blue-600'} />
                          <span>{isSyncingAts ? 'Syncing...' : 'Sync from ATS'}</span>
                        </button>

                        <button
                          onClick={() => setIsAddingCandidate((v) => !v)}
                          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#2563eb] hover:bg-blue-700 text-white font-semibold text-xs shadow-xs transition cursor-pointer"
                        >
                          <Plus size={14} />
                          <span>Add Candidate Row</span>
                        </button>
                      </div>
                    </div>

                    {/* Filter Row */}
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative flex-1 min-w-[200px] max-w-xs">
                        <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={candSearch}
                          onChange={(e) => setCandSearch(e.target.value)}
                          placeholder="Search candidate, position, remarks..."
                          className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:border-blue-500"
                        />
                      </div>

                      <div className="flex items-center gap-1.5 text-slate-400">
                        <Filter size={13} />
                      </div>

                      <select
                        value={candSourceFilter}
                        onChange={(e) => setCandSourceFilter(e.target.value)}
                        className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-700 focus:outline-none focus:border-blue-500"
                      >
                        <option value="all">All Sources</option>
                        {SOURCE_OPTIONS.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>

                      <select
                        value={candStatusFilter}
                        onChange={(e) => setCandStatusFilter(e.target.value)}
                        className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-700 focus:outline-none focus:border-blue-500"
                      >
                        <option value="all">All Final Statuses</option>
                        {FINAL_STATUS_OPTIONS.filter(Boolean).map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>

                      <select
                        value={candRecruiterFilter}
                        onChange={(e) => setCandRecruiterFilter(e.target.value)}
                        className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-700 focus:outline-none focus:border-blue-500"
                      >
                        <option value="all">All Recruiters</option>
                        {recruiterOptions.map((r) => (
                          <option key={r} value={r}>{r}</option>
                        ))}
                      </select>

                      {/* Date Filter Option */}
                      <div className="flex flex-wrap items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-2 py-1">
                        <Calendar size={12} className="text-slate-400 shrink-0" />
                        <select
                          value={candDateField}
                          onChange={(e) =>
                            setCandDateField(
                              e.target.value as 'cvReceivedDate' | 'r1InterviewDate' | 'r2InterviewDate' | 'offerJoiningDate'
                            )
                          }
                          aria-label="Filter by date field"
                          className="text-xs font-medium text-slate-700 bg-transparent pr-1 focus:outline-none cursor-pointer"
                        >
                          <option value="cvReceivedDate">CV Received Date</option>
                          <option value="r1InterviewDate">R1 Interview Date</option>
                          <option value="r2InterviewDate">R2 Interview Date</option>
                          <option value="offerJoiningDate">Offer/Joining Date</option>
                        </select>
                        <span className="text-slate-300">|</span>
                        <input
                          type="date"
                          value={candDateFrom}
                          onChange={(e) => setCandDateFrom(e.target.value)}
                          title="From Date"
                          aria-label="Candidate From Date"
                          className="text-xs text-slate-700 bg-transparent focus:outline-none"
                        />
                        <span className="text-slate-400 text-[11px]">to</span>
                        <input
                          type="date"
                          value={candDateTo}
                          onChange={(e) => setCandDateTo(e.target.value)}
                          title="To Date"
                          aria-label="Candidate To Date"
                          className="text-xs text-slate-700 bg-transparent focus:outline-none"
                        />
                        {(candDateFrom || candDateTo) && (
                          <button
                            type="button"
                            onClick={() => {
                              setCandDateFrom('');
                              setCandDateTo('');
                            }}
                            title="Clear date filter"
                            className="p-0.5 rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                          >
                            <X size={12} />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Quick Add Candidate Form */}
                    {isAddingCandidate && (
                      <form
                        onSubmit={handleCreateCandidateRow}
                        className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-200/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs"
                      >
                        <input
                          type="text"
                          required
                          placeholder="Candidate Name *"
                          value={newCandDraft.candidateName}
                          onChange={(e) => setNewCandDraft((p) => ({ ...p, candidateName: e.target.value }))}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-blue-500"
                        />
                        <input
                          type="text"
                          list="tracker-positions-datalist"
                          placeholder="Position Applied For"
                          value={newCandDraft.positionAppliedFor}
                          onChange={(e) => setNewCandDraft((p) => ({ ...p, positionAppliedFor: e.target.value }))}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-blue-500"
                        />
                        <select
                          value={newCandDraft.source}
                          onChange={(e) => setNewCandDraft((p) => ({ ...p, source: e.target.value }))}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-blue-500"
                        >
                          {SOURCE_OPTIONS.map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                        <input
                          type="date"
                          title="CV Received Date"
                          value={newCandDraft.cvReceivedDate}
                          onChange={(e) => setNewCandDraft((p) => ({ ...p, cvReceivedDate: e.target.value }))}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-blue-500"
                        />
                        <select
                          value={newCandDraft.finalStatus}
                          onChange={(e) => setNewCandDraft((p) => ({ ...p, finalStatus: e.target.value }))}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-blue-500"
                        >
                          {FINAL_STATUS_OPTIONS.map((st) => (
                            <option key={st || 'none'} value={st}>{st || 'Final Status (Select)'}</option>
                          ))}
                        </select>
                        <input
                          type="text"
                          list="tracker-recruiters-datalist"
                          placeholder="Recruiter"
                          value={newCandDraft.recruiter}
                          onChange={(e) => setNewCandDraft((p) => ({ ...p, recruiter: e.target.value }))}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-blue-500"
                        />
                        <input
                          type="text"
                          placeholder="Remarks"
                          value={newCandDraft.remarks}
                          onChange={(e) => setNewCandDraft((p) => ({ ...p, remarks: e.target.value }))}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-blue-500"
                        />
                        <div className="flex items-center gap-2 justify-end">
                          <button
                            type="button"
                            onClick={() => setIsAddingCandidate(false)}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 font-medium cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="px-3.5 py-1.5 rounded-lg bg-[#2563eb] hover:bg-blue-700 text-white font-semibold cursor-pointer"
                          >
                            Save Row
                          </button>
                        </div>
                      </form>
                    )}
                  </div>

                  {/* 13-Column Candidate Tracker Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-xs min-w-[1520px]">
                      <thead>
                        <tr className="bg-[#1e3a6d] text-white text-[11px] font-semibold">
                          <th className="py-2.5 px-2 border-r border-blue-800/50 text-center w-14">S.No</th>
                          <th className="py-2.5 px-2 border-r border-blue-800/50 text-left w-44">Candidate Name</th>
                          <th className="py-2.5 px-2 border-r border-blue-800/50 text-left w-44">Position Applied For</th>
                          <th className="py-2.5 px-2 border-r border-blue-800/50 text-center w-36">Source</th>
                          <th className="py-2.5 px-2 border-r border-blue-800/50 text-center w-32">CV Received Date</th>
                          <th className="py-2.5 px-2 border-r border-blue-800/50 text-center w-32">R1 Interview Date</th>
                          <th className="py-2.5 px-2 border-r border-blue-800/50 text-center w-28">R1 Status</th>
                          <th className="py-2.5 px-2 border-r border-blue-800/50 text-center w-32">R2 Interview Date</th>
                          <th className="py-2.5 px-2 border-r border-blue-800/50 text-center w-28">R2 Status</th>
                          <th className="py-2.5 px-2 border-r border-blue-800/50 text-center w-48">Final Status</th>
                          <th className="py-2.5 px-2 border-r border-blue-800/50 text-center w-32">Offer/Joining Date</th>
                          <th className="py-2.5 px-2 border-r border-blue-800/50 text-center w-40">Recruiter</th>
                          <th className="py-2.5 px-2 border-r border-blue-800/50 text-left min-w-[190px]">Remarks</th>
                          <th className="py-2.5 px-2 text-center w-12">Del</th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-slate-200/80">
                        {filteredCandidates.length === 0 ? (
                          <tr>
                            <td colSpan={14} className="py-12 text-center text-slate-400">
                              <div className="flex flex-col items-center gap-2">
                                <Users size={28} className="text-slate-300" />
                                <p className="text-xs font-medium text-slate-500">
                                  No candidates in the tracker yet.
                                </p>
                                <div className="flex items-center gap-2 mt-1">
                                  <button
                                    onClick={() => setIsAddingCandidate(true)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 text-blue-700 hover:bg-blue-100 font-semibold text-xs transition cursor-pointer"
                                  >
                                    <Plus size={13} />
                                    <span>Add Candidate Row</span>
                                  </button>
                                  <button
                                    onClick={handleSyncFromAts}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 font-semibold text-xs transition cursor-pointer"
                                  >
                                    <Database size={13} />
                                    <span>Sync from ATS</span>
                                  </button>
                                </div>
                              </div>
                            </td>
                          </tr>
                        ) : (
                          paginatedCandidates.map((row, idx) => (
                            <tr key={row.id} className="hover:bg-blue-50/25 transition-colors">
                              {/* 1. S.No */}
                              <td className="p-1.5 border-r border-slate-200/70 text-center font-semibold text-slate-500">
                                {(safeCandPage - 1) * candPageSize + idx + 1}
                              </td>

                              {/* 2. Candidate Name */}
                              <td className="p-1 border-r border-slate-200/70">
                                <input
                                  type="text"
                                  value={row.candidateName || ''}
                                  onChange={(e) =>
                                    handleUpdateCandidateField(row.id, 'candidateName', e.target.value)
                                  }
                                  className="w-full px-2 py-1 rounded bg-transparent hover:bg-white focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500 font-semibold text-slate-800"
                                />
                              </td>

                              {/* 3. Position Applied For */}
                              <td className="p-1 border-r border-slate-200/70">
                                <input
                                  type="text"
                                  list="tracker-positions-datalist"
                                  value={row.positionAppliedFor || ''}
                                  onChange={(e) =>
                                    handleUpdateCandidateField(row.id, 'positionAppliedFor', e.target.value)
                                  }
                                  className="w-full px-2 py-1 rounded bg-transparent hover:bg-white focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-700"
                                />
                              </td>

                              {/* 4. Source */}
                              <td className="p-1 border-r border-slate-200/70">
                                <select
                                  value={row.source || 'Naukri'}
                                  onChange={(e) => handleUpdateCandidateField(row.id, 'source', e.target.value)}
                                  className="w-full px-2 py-1 rounded-lg border border-slate-200/80 bg-white text-xs text-slate-700 focus:outline-none focus:border-blue-500"
                                >
                                  {SOURCE_OPTIONS.map((s) => (
                                    <option key={s} value={s}>{s}</option>
                                  ))}
                                  {row.source && !SOURCE_OPTIONS.includes(row.source as TrackerSourceOption) && (
                                    <option value={row.source}>{row.source}</option>
                                  )}
                                </select>
                              </td>

                              {/* 5. CV Received Date */}
                              <td className="p-1 border-r border-slate-200/70">
                                <input
                                  type="date"
                                  value={row.cvReceivedDate || ''}
                                  onChange={(e) =>
                                    handleUpdateCandidateField(row.id, 'cvReceivedDate', e.target.value)
                                  }
                                  className="w-full px-1.5 py-1 rounded bg-transparent hover:bg-white focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500 text-center text-slate-700"
                                />
                              </td>

                              {/* 6. R1 Interview Date */}
                              <td className="p-1 border-r border-slate-200/70">
                                <input
                                  type="date"
                                  value={row.r1InterviewDate || ''}
                                  onChange={(e) =>
                                    handleUpdateCandidateField(row.id, 'r1InterviewDate', e.target.value)
                                  }
                                  className="w-full px-1.5 py-1 rounded bg-transparent hover:bg-white focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500 text-center text-slate-700"
                                />
                              </td>

                              {/* 7. R1 Status */}
                              <td className="p-1 border-r border-slate-200/70">
                                <select
                                  value={row.r1Status || ''}
                                  onChange={(e) => handleUpdateCandidateField(row.id, 'r1Status', e.target.value)}
                                  className={`w-full px-2 py-1 rounded-lg border text-xs text-center focus:outline-none focus:border-blue-500 ${getRoundStatusBadgeClass(
                                    row.r1Status || ''
                                  )}`}
                                >
                                  {ROUND_STATUS_OPTIONS.map((st) => (
                                    <option key={st || 'blank'} value={st}>{st || '—'}</option>
                                  ))}
                                </select>
                              </td>

                              {/* 8. R2 Interview Date */}
                              <td className="p-1 border-r border-slate-200/70">
                                <input
                                  type="date"
                                  value={row.r2InterviewDate || ''}
                                  onChange={(e) =>
                                    handleUpdateCandidateField(row.id, 'r2InterviewDate', e.target.value)
                                  }
                                  className="w-full px-1.5 py-1 rounded bg-transparent hover:bg-white focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500 text-center text-slate-700"
                                />
                              </td>

                              {/* 9. R2 Status */}
                              <td className="p-1 border-r border-slate-200/70">
                                <select
                                  value={row.r2Status || ''}
                                  onChange={(e) => handleUpdateCandidateField(row.id, 'r2Status', e.target.value)}
                                  className={`w-full px-2 py-1 rounded-lg border text-xs text-center focus:outline-none focus:border-blue-500 ${getRoundStatusBadgeClass(
                                    row.r2Status || ''
                                  )}`}
                                >
                                  {
                                    R2_STATUS_OPTIONS.map((st) => (
                                      <option key={st || 'blank'} value={st}>{st || '—'}</option>
                                    ))
                                  }
                                </select>
                              </td>

                              {/* 10. Final Status */}
                              <td className="p-1 border-r border-slate-200/70">
                                <select
                                  value={row.finalStatus || ''}
                                  onChange={(e) =>
                                    handleUpdateCandidateField(row.id, 'finalStatus', e.target.value)
                                  }
                                  className={`w-full px-2 py-1 rounded-lg border text-xs text-center focus:outline-none focus:border-blue-500 ${getFinalStatusBadgeClass(
                                    row.finalStatus || ''
                                  )}`}
                                >
                                  {FINAL_STATUS_OPTIONS.map((st) => (
                                    <option key={st || 'blank'} value={st}>{st || '—'}</option>
                                  ))}
                                </select>
                              </td>

                              {/* 11. Offer/Joining Date */}
                              <td className="p-1 border-r border-slate-200/70">
                                <input
                                  type="date"
                                  value={row.offerJoiningDate || ''}
                                  onChange={(e) =>
                                    handleUpdateCandidateField(row.id, 'offerJoiningDate', e.target.value)
                                  }
                                  className="w-full px-1.5 py-1 rounded bg-transparent hover:bg-white focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500 text-center text-slate-700"
                                />
                              </td>

                              {/* 12. Recruiter */}
                              <td className="p-1 border-r border-slate-200/70">
                                <select
                                  value={row.recruiter || ''}
                                  onChange={(e) =>
                                    handleUpdateCandidateField(row.id, 'recruiter', e.target.value)
                                  }
                                  className="w-full px-2.5 py-1 rounded-full border border-sky-200 bg-sky-100/80 text-sky-900 font-medium text-xs text-center focus:outline-none focus:border-blue-500"
                                >
                                  <option value="">—</option>
                                  {recruiterOptions.map((r) => (
                                    <option key={r} value={r}>{r}</option>
                                  ))}
                                </select>
                              </td>

                              {/* 13. Remarks */}
                              <td className="p-1 border-r border-slate-200/70">
                                <input
                                  type="text"
                                  value={row.remarks || ''}
                                  onChange={(e) => handleUpdateCandidateField(row.id, 'remarks', e.target.value)}
                                  placeholder="Add remarks..."
                                  className="w-full px-2 py-1 rounded bg-transparent hover:bg-white focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-700"
                                />
                              </td>

                              {/* Delete Action */}
                              <td className="p-1 text-center">
                                <button
                                  onClick={() => handleDeleteCandidateRow(row.id)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                                  title="Delete candidate row"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {filteredCandidates.length > 0 && (
                    <Pagination
                      currentPage={safeCandPage}
                      totalItems={filteredCandidates.length}
                      pageSize={candPageSize}
                      onPageChange={setCandPage}
                      onPageSizeChange={setCandPageSize}
                      pageSizeOptions={[10, 20, 50, 100]}
                      itemLabel="candidates"
                    />
                  )}
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* ================================================================= */}
      {/* SHORTLISTED CANDIDATES POPUP MODAL (Eval Form + CV + Phone)       */}
      {/* ================================================================= */}
      {shortlistModalTarget && (!ceoOnly || !isLoading) && (
        <div
          className={
            ceoOnly
              ? 'w-full max-w-6xl mx-auto'
              : 'fixed inset-0 z-40 flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 backdrop-blur-xs'
          }
        >
          <div
            className={
              ceoOnly
                ? 'bg-white border border-slate-200 rounded-2xl w-full flex flex-col shadow-sm overflow-hidden text-slate-900'
                : 'bg-white border border-slate-200 rounded-2xl w-full max-w-6xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden text-slate-900'
            }
          >
            {/* Modal Header */}
            <div className="bg-[#1e3a6d] text-white px-5 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center">
                  <Users size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-bold tracking-wide uppercase flex items-center gap-2">
                    <span>Shortlisted Candidates</span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/25 text-emerald-100 text-[11px] font-bold border border-emerald-400/30">
                      {modalShortlistedItems.length} Listed
                    </span>
                  </h3>
                  <p className="text-[11px] text-blue-100/90">
                    {shortlistModalTarget.mode === 'row' && activeShortlistLog
                      ? `Daily Log: ${activeShortlistLog.date} • Click any candidate to open their Evaluation Form`
                      : 'All Shortlisted Candidates — Click any candidate to open Evaluation Form, upload/open CV, or call'}
                  </p>
                </div>
              </div>

              {!ceoOnly && (
                <button
                  type="button"
                  onClick={() => setShortlistModalTarget(null)}
                  className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
                  title="Close popup"
                >
                  <X size={16} />
                </button>
              )}
            </div>

            {/* Manual Add Shortlisted Candidate Form (Manual CV Upload Only) */}
            {(shortlistModalTarget.mode === 'row' || dailyLogs.length > 0) && (
              <form
                onSubmit={handleAddShortlistedCandidate}
                className="px-5 py-3 bg-slate-50/70 border-b border-slate-200 space-y-2 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Candidate Name *"
                    value={newShortlistDraft.name}
                    onChange={(e) => setNewShortlistDraft((p) => ({ ...p, name: e.target.value }))}
                    className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-blue-500"
                  />

                  <input
                    type="text"
                    placeholder="Role / Position"
                    value={newShortlistDraft.position}
                    onChange={(e) => setNewShortlistDraft((p) => ({ ...p, position: e.target.value }))}
                    className="w-40 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-blue-500"
                  />

                  <input
                    type="text"
                    placeholder="Phone (Ph.)"
                    value={newShortlistDraft.phone}
                    onChange={(e) => setNewShortlistDraft((p) => ({ ...p, phone: e.target.value }))}
                    className="w-36 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-blue-500"
                  />

                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold cursor-pointer transition">
                    <Upload size={12} className={uploadingCvId === '__draft__' ? 'animate-bounce' : ''} />
                    <span>
                      {uploadingCvId === '__draft__'
                        ? 'Uploading...'
                        : newShortlistDraft.resumeFileName
                          ? newShortlistDraft.resumeFileName.slice(0, 18)
                          : 'Upload CV (HR)'}
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        setUploadingCvId('__draft__');
                        try {
                          const uploadRes = await interviewTrackerApi.uploadCandidateCv(file, {
                            candidateName: newShortlistDraft.name.trim() || 'Shortlisted Candidate'
                          });
                          setNewShortlistDraft((p) => ({
                            ...p,
                            resumeCvId: uploadRes.cvId || '',
                            resumeUrl: uploadRes.resumeUrl || '',
                            resumeFileName: uploadRes.fileName,
                            resumeFileData: uploadRes.fallbackDataUrl || ''
                          }));
                          showToast('success', 'CV Attached', `${uploadRes.fileName} uploaded and ready to save.`);
                        } catch (err: any) {
                          showToast('error', 'CV Upload Error', err?.message || 'Failed to upload CV.');
                        } finally {
                          setUploadingCvId((curr) => (curr === '__draft__' ? null : curr));
                        }
                      }}
                    />
                  </label>

                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 font-semibold cursor-pointer transition">
                    {newShortlistDraft.photoUrl || newShortlistDraft.photoData ? (
                      <img
                        src={
                          newShortlistDraft.photoData ||
                          interviewTrackerApi.getMediaUrl(newShortlistDraft.photoUrl)
                        }
                        alt="Passport preview"
                        className="w-4 h-5 rounded-xs object-cover border border-amber-300"
                      />
                    ) : (
                      <Camera size={12} className={uploadingPhotoId === '__draft__' ? 'animate-bounce' : ''} />
                    )}
                    <span>
                      {uploadingPhotoId === '__draft__'
                        ? 'Uploading...'
                        : newShortlistDraft.photoFileName
                          ? 'Photo Ready'
                          : 'Passport Photo'}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        setUploadingPhotoId('__draft__');
                        try {
                          const uploadRes = await interviewTrackerApi.uploadCandidatePhoto(file, {
                            candidateName: newShortlistDraft.name.trim() || 'Shortlisted Candidate'
                          });
                          setNewShortlistDraft((p) => ({
                            ...p,
                            photoId: uploadRes.photoId || '',
                            photoUrl: uploadRes.photoUrl || '',
                            photoFileName: uploadRes.fileName,
                            photoData: uploadRes.fallbackDataUrl || ''
                          }));
                          showToast('success', 'Passport Photo Ready', `${uploadRes.fileName} attached.`);
                        } catch (err: any) {
                          showToast('error', 'Photo Upload Error', err?.message || 'Failed to upload photo.');
                        } finally {
                          setUploadingPhotoId((curr) => (curr === '__draft__' ? null : curr));
                        }
                      }}
                    />
                  </label>

                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 px-4 py-1.5 rounded-lg bg-[#2563eb] hover:bg-blue-700 text-white font-semibold shadow-2xs transition cursor-pointer"
                  >
                    <Plus size={13} />
                    <span>Add</span>
                  </button>
                </div>
              </form>
            )}

            {/* Numbered Shortlisted Candidates List — 2 Clean Options: 1) CV  2) Evaluation Form */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              {modalShortlistedItems.length === 0 ? (
                <div className="py-12 text-center text-slate-400 space-y-2">
                  <Users size={30} className="mx-auto text-slate-300" />
                  <p className="text-xs font-medium text-slate-600">
                    No shortlisted candidates added yet.
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Add a shortlisted candidate above and upload their CV manually to manage their CV &amp; Evaluation Form.
                  </p>
                </div>
              ) : (
                <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-200">
                  {modalShortlistedItems.map((item, idx) => {
                    const hasSavedEval = Boolean(item.evaluationFormData);
                    const hasCvFile = Boolean(
                      item.resumeCvId || item.resumeUrl || item.resumeFileData
                    );
                    const hasAnyCv = Boolean(hasCvFile || item.atsCandidate?.resumeUrl || item.atsCandidate);
                    const isUploadingThisCv = uploadingCvId === item.id;
                    const photoSrc = item.photoData || interviewTrackerApi.getMediaUrl(item.photoUrl);
                    const hasPhoto = Boolean(photoSrc);
                    const isUploadingThisPhoto = uploadingPhotoId === item.id;

                    return (
                      <div key={`${item.id}-${idx}`} className="bg-white hover:bg-indigo-50/35 transition-colors">
                        <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                          {/* Serial Number + Passport Photo Thumbnail + Candidate Name & Phone */}
                          <div className="flex items-center gap-3 min-w-[220px] flex-1">
                            <span className="w-6 h-6 rounded-full bg-[#1e3a6d] text-white font-bold text-[11px] flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>

                            {/* Passport-size photo thumbnail (35x45 ratio) */}
                            {hasPhoto ? (
                              <button
                                type="button"
                                onClick={() => handleOpenCandidatePhoto(item)}
                                className="w-9 h-11 rounded-md border border-slate-300 bg-slate-50 overflow-hidden shrink-0 shadow-2xs hover:ring-2 hover:ring-blue-400 transition cursor-pointer"
                                title="Click to view passport-size photo"
                              >
                                <img
                                  src={photoSrc}
                                  alt={`${item.name} passport photo`}
                                  className="w-full h-full object-cover object-top"
                                />
                              </button>
                            ) : (
                              <label
                                className="w-9 h-11 rounded-md border border-dashed border-slate-300 bg-slate-50 hover:bg-amber-50 hover:border-amber-400 flex flex-col items-center justify-center text-slate-400 hover:text-amber-600 shrink-0 cursor-pointer transition"
                                title="Upload Passport Size Photo"
                              >
                                {isUploadingThisPhoto ? (
                                  <RefreshCw size={12} className="animate-spin text-amber-600" />
                                ) : (
                                  <Camera size={13} />
                                )}
                                <input
                                  type="file"
                                  disabled={isUploadingThisPhoto}
                                  accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                                  className="hidden"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    e.target.value = '';
                                    handleManualPhotoUpload(item, file);
                                  }}
                                />
                              </label>
                            )}

                            <button
                              type="button"
                              onClick={() => handleOpenEvaluationForm(item)}
                              className="min-w-0 flex-1 text-left group cursor-pointer"
                              title="Click to open Interview Evaluation Form"
                            >
                              <div className="font-bold text-slate-900 group-hover:text-indigo-700 truncate flex items-center gap-1.5 transition-colors">
                                <span className="underline-offset-2 group-hover:underline">{item.name}</span>
                                {hasSavedEval && (
                                  <span className="px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-700 text-[9px] font-bold">
                                    Eval Filled
                                  </span>
                                )}
                                {item.resumeFileName && (
                                  <span className="px-1.5 py-0.2 rounded bg-blue-100 text-blue-700 text-[9px] font-semibold truncate max-w-[140px]">
                                    {item.resumeFileName}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate">
                                {item.position || 'Shortlisted Candidate'}
                                {item.phone ? ` • Ph: ${item.phone}` : ''}
                                {item.logDate ? ` • ${item.logDate}` : ''}
                              </div>
                            </button>
                          </div>

                          {/* Actions: Passport Photo + CV (View/Upload) + Evaluation Form */}
                          <div className="flex flex-wrap items-center gap-2">
                            {/* Passport Size Photo Upload Button */}
                            <label
                              className={`px-2.5 py-1.5 rounded-lg border font-semibold flex items-center gap-1.5 transition ${isUploadingThisPhoto
                                ? 'border-amber-300 bg-amber-100 text-amber-800 cursor-wait'
                                : hasPhoto
                                  ? 'border-amber-200 bg-amber-50/80 text-amber-800 hover:bg-amber-100 cursor-pointer'
                                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-amber-50 hover:border-amber-200 hover:text-amber-800 cursor-pointer'
                                }`}
                              title={hasPhoto ? 'Change Passport Size Photo' : 'Upload Passport Size Photo'}
                            >
                              {isUploadingThisPhoto ? (
                                <RefreshCw size={12} className="animate-spin" />
                              ) : (
                                <Camera size={13} />
                              )}
                              <span>
                                {isUploadingThisPhoto
                                  ? 'Saving...'
                                  : hasPhoto
                                    ? 'Change Photo'
                                    : 'Passport Photo'}
                              </span>
                              <input
                                type="file"
                                disabled={isUploadingThisPhoto}
                                accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                                className="hidden"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  e.target.value = '';
                                  handleManualPhotoUpload(item, file);
                                }}
                              />
                            </label>
                            {/* Option 1: CV (View CV + Manual HR Upload) */}
                            <div className="inline-flex items-center rounded-lg border border-blue-200 bg-blue-50/70 overflow-hidden">
                              <button
                                type="button"
                                onClick={() => handleOpenCandidateCv(item)}
                                className={`px-2.5 py-1.5 flex items-center gap-1.5 font-semibold transition cursor-pointer ${hasAnyCv
                                  ? 'text-blue-700 hover:bg-blue-100'
                                  : 'text-slate-400 hover:bg-slate-100'
                                  }`}
                                title={hasAnyCv ? 'View uploaded CV' : 'Upload a CV first to view'}
                              >
                                <Eye size={13} />
                                <span>View CV</span>
                              </button>
                              <label
                                className={`px-2.5 py-1.5 border-l border-blue-200 font-semibold flex items-center gap-1 transition ${isUploadingThisCv
                                  ? 'bg-blue-100 text-blue-700 cursor-wait'
                                  : 'text-blue-700 hover:bg-blue-100 cursor-pointer'
                                  }`}
                                title="Upload CV manually (HR Team)"
                              >
                                {isUploadingThisCv ? (
                                  <RefreshCw size={12} className="animate-spin" />
                                ) : (
                                  <Upload size={12} />
                                )}
                                <span>
                                  {isUploadingThisCv ? 'Saving...' : hasCvFile ? 'Replace CV' : 'Upload CV'}
                                </span>
                                <input
                                  type="file"
                                  disabled={isUploadingThisCv}
                                  accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
                                  className="hidden"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    e.target.value = '';
                                    handleManualResumeUpload(item, file);
                                  }}
                                />
                              </label>
                            </div>

                            {/* Option 2: Evaluation Form */}
                            <button
                              type="button"
                              onClick={() => handleOpenEvaluationForm(item)}
                              className="px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50/80 flex items-center gap-1.5 text-indigo-700 hover:bg-indigo-100 font-semibold transition cursor-pointer"
                              title="Open Editable Interview Evaluation Form"
                            >
                              <FileSpreadsheet size={13} />
                              <span>Evaluation Form</span>
                            </button>

                            {/* Final Decision: Selected / Rejected (real-time MongoDB sync) */}
                            <select
                              value={item.decisionStatus || ''}
                              onChange={(e) =>
                                handleDecisionChange(item, e.target.value as '' | 'Selected' | 'Rejected')
                              }
                              title="Final decision for this candidate"
                              className={`px-2.5 py-1.5 rounded-lg border font-semibold cursor-pointer focus:outline-none focus:ring-1 transition ${item.decisionStatus === 'Selected'
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-700 focus:ring-emerald-400'
                                : item.decisionStatus === 'Rejected'
                                  ? 'border-rose-300 bg-rose-50 text-rose-700 focus:ring-rose-400'
                                  : 'border-slate-200 bg-white text-slate-600 focus:ring-blue-400'
                                }`}
                            >
                              <option value="">Decision...</option>
                              <option value="Selected">Selected</option>
                              <option value="Rejected">Rejected</option>
                            </select>

                            {/* Remove from Shortlisted (daily log items deleted; tracker items hidden, record kept) */}
                            {((item.sourceType === 'dailyLog' && item.logId) ||
                              (item.sourceType === 'candidateTracker' && item.trackerId)) && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    item.sourceType === 'dailyLog'
                                      ? handleRemoveShortlistedCandidate(item.logId!, item.id)
                                      : handleHideTrackerFromShortlist(item.trackerId!, item.name)
                                  }
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                                  title="Remove from Shortlisted"
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* IN-APP CV / RESUME VIEWER MODAL                                   */}
      {/* ================================================================= */}
      {cvPreviewTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-2 sm:p-4 bg-slate-900/75 backdrop-blur-xs">
          <div className="bg-white border border-slate-300 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-slate-900">
            <div className="bg-[#1e3a6d] text-white px-5 py-3 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileText size={16} className="shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-sm font-bold truncate">{cvPreviewTarget.name} — Candidate CV</h3>
                  <p className="text-[11px] text-blue-100/90 truncate">{cvPreviewTarget.fileName}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {cvPreviewTarget.blobUrl && (
                  <>
                    <a
                      href={cvPreviewTarget.blobUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-xs transition"
                    >
                      <ExternalLink size={12} />
                      <span>Open Tab</span>
                    </a>
                    <a
                      href={cvPreviewTarget.blobUrl}
                      download={cvPreviewTarget.fileName}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white text-[#1e3a6d] hover:bg-blue-50 font-semibold text-xs transition"
                    >
                      <Download size={12} />
                      <span>Download CV</span>
                    </a>
                  </>
                )}
                <button
                  type="button"
                  onClick={closeCvPreview}
                  className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
                  title="Close CV viewer"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 bg-slate-100">
              {cvPreviewTarget.loading ? (
                <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3 max-w-md mx-auto my-8">
                  <RefreshCw size={28} className="mx-auto text-blue-600 animate-spin" />
                  <p className="text-xs font-semibold text-slate-700">Loading Candidate CV...</p>
                </div>
              ) : cvPreviewTarget.docxHtml ? (
                <div
                  className="bg-white border border-slate-200 rounded-xl shadow-sm p-6 sm:p-8 max-w-3xl mx-auto text-xs leading-relaxed prose prose-sm max-w-none"
                  dangerouslySetInnerHTML={{ __html: cvPreviewTarget.docxHtml }}
                />
              ) : cvPreviewTarget.mime.startsWith('image/') ? (
                <img
                  src={cvPreviewTarget.blobUrl}
                  alt={cvPreviewTarget.fileName}
                  className="max-w-full max-h-[74vh] mx-auto rounded-xl shadow-sm bg-white"
                />
              ) : cvPreviewTarget.mime === 'application/pdf' || /\.pdf$/i.test(cvPreviewTarget.fileName) ? (
                <iframe
                  src={cvPreviewTarget.blobUrl}
                  title={cvPreviewTarget.fileName}
                  className="w-full h-[74vh] rounded-xl border border-slate-200 bg-white"
                />
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3 max-w-md mx-auto my-8">
                  <FileText size={32} className="mx-auto text-blue-600" />
                  <p className="text-xs font-semibold text-slate-800">{cvPreviewTarget.fileName}</p>
                  <p className="text-[11px] text-slate-500">
                    This file format cannot be previewed inline. Use Download CV above to view it on your device.
                  </p>
                  <a
                    href={cvPreviewTarget.blobUrl}
                    download={cvPreviewTarget.fileName}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition"
                  >
                    <Download size={13} />
                    <span>Download CV</span>
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* EDITABLE INTERVIEW EVALUATION FORM MODAL                          */}
      {/* ================================================================= */}
      {activeEvalTarget && (
        <TrackerEvaluationFormModal
          candidateName={activeEvalTarget.name}
          position={activeEvalTarget.position}
          phone={activeEvalTarget.phone}
          email={activeEvalTarget.email}
          initialData={activeEvalTarget.evaluationFormData}
          atsCandidate={activeEvalTarget.atsCandidate}
          onSave={handleSaveEvaluationForm}
          onClose={() => setActiveEvalTarget(null)}
        />
      )}

      {/* Shared Datalists for fast autocomplete */}
      <datalist id="tracker-recruiters-datalist">
        {recruiterOptions.map((r) => (
          <option key={r} value={r} />
        ))}
      </datalist>
      <datalist id="tracker-positions-datalist">
        {positionOptions.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
    </div>
  );
};
