import React, { useState, useEffect, useMemo, useCallback } from 'react';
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
  X
} from 'lucide-react';
import {
  InterviewTrackerConfig,
  DailyUpdateLogEntry,
  CandidateTrackerEntry,
  TrackerSourceOption,
  TrackerRoundStatus,
  TrackerFinalStatus
} from '../../types';
import { interviewTrackerApi } from '../../services/api';
import { getSocket } from '../../services/socket';
import { useRecruitment } from '../../context/RecruitmentContext';
import { useAuth } from '../../context/AuthContext';
import { Pagination } from '../common';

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

const FINAL_STATUS_OPTIONS: TrackerFinalStatus[] = [
  '',
  'In Pipeline (R1 Pending)',
  'R1 Cleared / R2 Pending',
  'R2 Cleared / Offer Pending',
  'Selected',
  'Joined',
  'Rejected',
  'Dropped/Not Interested',
  'Hold',
  'Pending',
  'Offered Not accepted'
];

const DEFAULT_RECRUITERS = [
  'Satyaveer Singh',
  'Kanchan Jain',
  'Sharmila Yadav'
];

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
    case 'Dropped/Not Interested':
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
      return 'bg-slate-100 text-slate-600 border-slate-200 font-medium';
    default:
      return 'bg-white text-slate-400 border-slate-200';
  }
};

export const InterviewTracker: React.FC = () => {
  const { showToast, jobs } = useRecruitment();
  const { user } = useAuth();

  const [activeTab, setActiveTab] = useState<TrackerTab>('dashboard');
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncingAts, setIsSyncingAts] = useState(false);
  const [filterByReportingMonth, setFilterByReportingMonth] = useState(false);

  const [config, setConfig] = useState<InterviewTrackerConfig>({
    id: 'default',
    reportingMonth: MONTHS[new Date().getMonth()] || 'November',
    reportingYear: new Date().getFullYear() || 2026,
    monthlyHiringTarget: 10
  });
  const [dailyLogs, setDailyLogs] = useState<DailyUpdateLogEntry[]>([]);
  const [candidateEntries, setCandidateEntries] = useState<CandidateTrackerEntry[]>([]);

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
    recruiter: user?.name || 'Satyaveer Singh',
    remarks: ''
  });

  // Persist local cache whenever state updates
  const saveLocalCache = useCallback(
    (nextConfig: InterviewTrackerConfig, nextLogs: DailyUpdateLogEntry[], nextCands: CandidateTrackerEntry[]) => {
      try {
        localStorage.setItem(
          LOCAL_STORAGE_KEY,
          JSON.stringify({ config: nextConfig, dailyLogs: nextLogs, candidateEntries: nextCands })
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

  // Real-time WebSocket sync
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    const handleRemoteUpdate = () => {
      loadTrackerData(true);
    };
    socket.on('INTERVIEW_TRACKER_UPDATED', handleRemoteUpdate);
    return () => {
      socket.off('INTERVIEW_TRACKER_UPDATED', handleRemoteUpdate);
    };
  }, [loadTrackerData]);

  // All known recruiter names for dropdowns
  const recruiterOptions = useMemo(() => {
    const set = new Set<string>(DEFAULT_RECRUITERS);
    if (user?.name) set.add(user.name);
    dailyLogs.forEach((l) => {
      if (l.submittedBy?.trim()) set.add(l.submittedBy.trim());
    });
    candidateEntries.forEach((c) => {
      if (c.recruiter?.trim()) set.add(c.recruiter.trim());
    });
    return Array.from(set);
  }, [dailyLogs, candidateEntries, user?.name]);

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
    const r2ToSelectionConversion =
      funnel.r2Done > 0 ? ((funnel.finallySelected / funnel.r2Done) * 100).toFixed(1) : '0.0';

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
      dropped: countFinalStatus('Dropped/Not Interested'),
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
      r2ToSelectionConversion,
      pipeline,
      closedSoFar,
      stillOpen,
      daysLeftInMonth,
      pctAchieved
    };
  }, [dashboardLogs, dashboardCandidates, config]);

  // --- Handlers: Config ---
  const handleConfigChange = async (updates: Partial<InterviewTrackerConfig>) => {
    const nextConfig = { ...config, ...updates };
    setConfig(nextConfig);
    saveLocalCache(nextConfig, dailyLogs, candidateEntries);
    try {
      await interviewTrackerApi.updateConfig(updates);
    } catch {
      // optimistic local persistence remains
    }
  };

  // --- Handlers: Daily Update Log ---
  const handleAddDailyLog = async () => {
    const draft: DailyUpdateLogEntry = {
      id: `dlog-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: getTodayIso(),
      submittedBy: user?.name || 'Satyaveer Singh',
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
      finallySelected: 0,
      remarks: ''
    };

    const nextLogs = [...dailyLogs, draft];
    setDailyLogs(nextLogs);
    saveLocalCache(config, nextLogs, candidateEntries);

    try {
      const res = await interviewTrackerApi.createDailyLog(draft);
      if (res?.entry) {
        setDailyLogs((prev) => prev.map((l) => (l.id === draft.id ? res.entry : l)));
      }
      showToast('success', 'Daily Row Added', 'New daily update log entry created.');
    } catch {
      showToast('info', 'Saved Locally', 'Daily log saved locally; will sync when server is online.');
    }
  };

  const handleUpdateDailyLogField = async (
    id: string,
    field: keyof DailyUpdateLogEntry,
    value: string | number
  ) => {
    const normalized =
      field === 'date' || field === 'submittedBy' || field === 'remarks'
        ? String(value)
        : toSafeNum(value);

    const nextLogs = dailyLogs.map((l) => (l.id === id ? { ...l, [field]: normalized } : l));
    setDailyLogs(nextLogs);
    saveLocalCache(config, nextLogs, candidateEntries);

    try {
      await interviewTrackerApi.updateDailyLog(id, { [field]: normalized });
    } catch {
      // local state already updated
    }
  };

  const handleDeleteDailyLog = async (id: string) => {
    const nextLogs = dailyLogs.filter((l) => l.id !== id);
    setDailyLogs(nextLogs);
    saveLocalCache(config, nextLogs, candidateEntries);

    try {
      await interviewTrackerApi.deleteDailyLog(id);
      showToast('info', 'Row Deleted', 'Daily update log entry removed.');
    } catch {
      // local state already updated
    }
  };

  // --- Handlers: Candidate Tracker ---
  const handleCreateCandidateRow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCandDraft.candidateName.trim()) {
      showToast('warning', 'Missing Name', 'Please enter Candidate Name.');
      return;
    }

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
      recruiter: user?.name || 'Satyaveer Singh',
      remarks: ''
    });

    try {
      const res = await interviewTrackerApi.createCandidateEntry(entry);
      if (res?.entry) {
        setCandidateEntries((prev) => prev.map((c) => (c.id === entry.id ? res.entry : c)));
      }
      showToast('success', 'Candidate Added', `${entry.candidateName} added to Candidate Tracker.`);
    } catch {
      showToast('info', 'Saved Locally', `${entry.candidateName} saved locally.`);
    }
  };

  const handleUpdateCandidateField = async (
    id: string,
    field: keyof CandidateTrackerEntry,
    value: string
  ) => {
    const nextEntries = candidateEntries.map((c) => (c.id === id ? { ...c, [field]: value } : c));
    setCandidateEntries(nextEntries);
    saveLocalCache(config, dailyLogs, nextEntries);

    try {
      await interviewTrackerApi.updateCandidateEntry(id, { [field]: value });
    } catch {
      // local state already updated
    }
  };

  const handleDeleteCandidateRow = async (id: string) => {
    const nextEntries = candidateEntries.filter((c) => c.id !== id);
    setCandidateEntries(nextEntries);
    saveLocalCache(config, dailyLogs, nextEntries);

    try {
      await interviewTrackerApi.deleteCandidateEntry(id);
      showToast('info', 'Candidate Removed', 'Row deleted from Candidate Tracker.');
    } catch {
      // local state already updated
    }
  };

  const handleSyncFromAts = async () => {
    setIsSyncingAts(true);
    try {
      const res = await interviewTrackerApi.syncFromAts();
      if (res?.candidateEntries) {
        setCandidateEntries(res.candidateEntries);
        saveLocalCache(config, dailyLogs, res.candidateEntries);
      }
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
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === 'dashboard'
                  ? 'bg-[#2563eb] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <BarChart3 size={14} />
              <span>Dashboard</span>
            </button>

            <button
              onClick={() => setActiveTab('update-log')}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === 'update-log'
                  ? 'bg-[#2563eb] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <ClipboardList size={14} />
              <span>Daily Update Log</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                  activeTab === 'update-log' ? 'bg-blue-800/80 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {dailyLogs.length}
              </span>
            </button>

            <button
              onClick={() => setActiveTab('candidate-tracker')}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === 'candidate-tracker'
                  ? 'bg-[#2563eb] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Users size={14} />
              <span>Candidate Tracker</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                  activeTab === 'candidate-tracker' ? 'bg-blue-800/80 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {candidateEntries.length}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-medium border border-emerald-200/70">
              <CheckCircle2 size={12} />
              Auto-Synced
            </span>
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

                  <div className="divide-y divide-slate-100 text-xs">
                    {[
                      { label: 'Total Calls Made', value: dashboardMetrics.funnel.totalCallsMade },
                      { label: 'New CVs Received', value: dashboardMetrics.funnel.newCvsReceived },
                      { label: 'New CVs Screened/Called', value: dashboardMetrics.funnel.newCvsScreened },
                      { label: 'R1 Interviews Done', value: dashboardMetrics.funnel.r1Done },
                      { label: 'Cleared to R2', value: dashboardMetrics.funnel.clearedToR2 },
                      { label: 'R2 Interviews Done', value: dashboardMetrics.funnel.r2Done },
                      { label: 'Finally Selected', value: dashboardMetrics.funnel.finallySelected, highlight: true },
                      { label: 'R1 → R2 Conversion', value: `${dashboardMetrics.r1ToR2Conversion}%`, isPct: true },
                      { label: 'R2 → Selection Conversion', value: `${dashboardMetrics.r2ToSelectionConversion}%`, isPct: true }
                    ].map((row) => (
                      <div
                        key={row.label}
                        className={`grid grid-cols-12 items-center px-4 py-2.5 ${
                          row.isPct ? 'bg-blue-50/40' : 'hover:bg-slate-50/70'
                        }`}
                      >
                        <div className={`col-span-8 ${row.isPct || row.highlight ? 'font-bold text-slate-900' : 'font-medium text-slate-700'}`}>
                          {row.label}
                        </div>
                        <div
                          className={`col-span-4 text-right pr-2 font-bold text-sm ${
                            row.highlight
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
                      { label: 'Dropped/Not Interested', count: dashboardMetrics.pipeline.dropped, tone: 'text-slate-600' }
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

              {/* 15-Column Spreadsheet Table */}
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs min-w-[1320px]">
                  <thead>
                    {/* Group Header Row */}
                    <tr className="bg-[#2b4c8c] text-white">
                      <th colSpan={5} className="py-1.5 px-2 border-r border-blue-800/60" />
                      <th
                        colSpan={5}
                        className="py-1.5 px-2 text-center font-bold tracking-wide text-[11px] uppercase border-r border-blue-800/60 bg-[#1e3a6d]"
                      >
                        Source Split — New CVs
                      </th>
                      <th colSpan={6} className="py-1.5 px-2" />
                    </tr>
                    {/* Column Header Row */}
                    <tr className="bg-[#1e3a6d] text-white text-[11px] font-semibold">
                      <th className="py-2.5 px-2 border-r border-blue-800/50 text-center w-32">Date</th>
                      <th className="py-2.5 px-2 border-r border-blue-800/50 text-left w-40">Submitted By</th>
                      <th className="py-2.5 px-2 border-r border-blue-800/50 text-center w-20">Calls Made</th>
                      <th className="py-2.5 px-2 border-r border-blue-800/50 text-center w-24">New CVs Received</th>
                      <th className="py-2.5 px-2 border-r border-blue-800/50 text-center w-24">New CVs Screened/Call</th>
                      <th className="py-2.5 px-2 border-r border-blue-800/50 text-center w-20 bg-[#24437a]">Src: Naukri</th>
                      <th className="py-2.5 px-2 border-r border-blue-800/50 text-center w-20 bg-[#24437a]">Src: LinkedIn</th>
                      <th className="py-2.5 px-2 border-r border-blue-800/50 text-center w-20 bg-[#24437a]">Src: Apna</th>
                      <th className="py-2.5 px-2 border-r border-blue-800/50 text-center w-24 bg-[#24437a]">Src: Referrals</th>
                      <th className="py-2.5 px-2 border-r border-blue-800/50 text-center w-20 bg-[#24437a]">Src: Other</th>
                      <th className="py-2.5 px-2 border-r border-blue-800/50 text-center w-20">R1 Done</th>
                      <th className="py-2.5 px-2 border-r border-blue-800/50 text-center w-22">Cleared to R2</th>
                      <th className="py-2.5 px-2 border-r border-blue-800/50 text-center w-20">R2 Done</th>
                      <th className="py-2.5 px-2 border-r border-blue-800/50 text-center w-24">Finally Selected</th>
                      <th className="py-2.5 px-2 border-r border-blue-800/50 text-left min-w-[200px]">Remarks</th>
                      <th className="py-2.5 px-2 text-center w-12">Del</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-200/80">
                    {filteredDailyLogs.length === 0 ? (
                      <tr>
                        <td colSpan={16} className="py-12 text-center text-slate-400">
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
                              'newCvsReceived',
                              'newCvsScreened',
                              'srcNaukri',
                              'srcLinkedin',
                              'srcApna',
                              'srcReferrals',
                              'srcOther',
                              'r1Done',
                              'clearedToR2',
                              'r2Done',
                              'finallySelected'
                            ] as Array<keyof DailyUpdateLogEntry>
                          ).map((field) => (
                            <td
                              key={field}
                              className={`p-1 border-r border-slate-200/70 ${
                                field.startsWith('src') ? 'bg-blue-50/20' : ''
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
                        <td className="py-2.5 px-2 border-r border-slate-200 text-center">{filteredLogTotals.newCvsReceived}</td>
                        <td className="py-2.5 px-2 border-r border-slate-200 text-center">{filteredLogTotals.newCvsScreened}</td>
                        <td className="py-2.5 px-2 border-r border-slate-200 text-center text-blue-700">{filteredLogTotals.srcNaukri}</td>
                        <td className="py-2.5 px-2 border-r border-slate-200 text-center text-blue-700">{filteredLogTotals.srcLinkedin}</td>
                        <td className="py-2.5 px-2 border-r border-slate-200 text-center text-blue-700">{filteredLogTotals.srcApna}</td>
                        <td className="py-2.5 px-2 border-r border-slate-200 text-center text-blue-700">{filteredLogTotals.srcReferrals}</td>
                        <td className="py-2.5 px-2 border-r border-slate-200 text-center text-blue-700">{filteredLogTotals.srcOther}</td>
                        <td className="py-2.5 px-2 border-r border-slate-200 text-center">{filteredLogTotals.r1Done}</td>
                        <td className="py-2.5 px-2 border-r border-slate-200 text-center">{filteredLogTotals.clearedToR2}</td>
                        <td className="py-2.5 px-2 border-r border-slate-200 text-center">{filteredLogTotals.r2Done}</td>
                        <td className="py-2.5 px-2 border-r border-slate-200 text-center text-emerald-700">{filteredLogTotals.finallySelected}</td>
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
                              {ROUND_STATUS_OPTIONS.map((st) => (
                                <option key={st || 'blank'} value={st}>{st || '—'}</option>
                              ))}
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
