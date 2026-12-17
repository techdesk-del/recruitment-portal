import ExcelJS from 'exceljs';
import {
  TrackerConfig,
  DailyUpdateLog,
  CandidateTrackerEntry,
  TrackerResume
} from '../models/InterviewTracker.js';
import { ensureDBConnected, getMongoConnectionStatus } from '../config/database.js';
import { getAllCandidatesFromStore } from '../services/candidateStore.js';
import { mapCandidateToTrackerRow } from './exportController.js';
import { broadcastTrackerUpdated } from '../sockets/socketHandler.js';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const DEFAULT_EVAL_GDOC_URL =
  'https://docs.google.com/document/d/1MilgzGLXLgY1nrxpwcMH5xBQvOaIA6Oi/edit?usp=sharing&ouid=116022720453662101644&rtpof=true&sd=true';

// Auto-sync Daily Update Log from Candidate Tracker for 2026-12-12 and all dates onward
const AUTO_SYNC_FROM_DATE = '2026-12-12';

// In-memory dual-persistence fallback store
let inMemoryConfig = {
  id: 'default',
  reportingMonth: MONTHS[new Date().getMonth()] || 'November',
  reportingYear: new Date().getFullYear() || 2026,
  monthlyHiringTarget: 10,
  evaluationFormGdriveUrl: DEFAULT_EVAL_GDOC_URL
};

let inMemoryDailyLogs = [];
let inMemoryCandidateEntries = [];
const inMemoryCvStore = new Map();

function inferCvMimeType(fileName = '', providedMime = '') {
  const cleanMime = String(providedMime || '').trim().toLowerCase();
  if (cleanMime && cleanMime !== 'application/octet-stream' && cleanMime !== 'binary/octet-stream') {
    return cleanMime;
  }
  const lower = String(fileName || '').toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.docx')) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if (lower.endsWith('.doc')) return 'application/msword';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'application/pdf';
}

function toSafeNumber(val) {
  const num = Number(val);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

function sanitizeShortlistedList(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((item) => item && String(item.name || '').trim())
    .map((item, idx) => {
      const resumeCvId = String(item.resumeCvId || '').trim();
      const resumeUrl = String(item.resumeUrl || (resumeCvId ? `/api/interview-tracker/cv/${resumeCvId}` : '')).trim();
      const photoId = String(item.photoId || '').trim();
      const photoUrl = String(item.photoUrl || (photoId ? `/api/interview-tracker/photo/${photoId}` : '')).trim();
      const rawDecision = String(item.decisionStatus || '').trim();
      const decisionStatus =
        rawDecision === 'Selected' || rawDecision === 'Rejected' ? rawDecision : '';
      return {
        id: String(item.id || `sl-${Date.now()}-${idx}`),
        candidateId: String(item.candidateId || ''),
        name: String(item.name || '').trim(),
        position: String(item.position || '').trim(),
        phone: String(item.phone || '').trim(),
        email: String(item.email || '').trim(),
        cvGdriveUrl: String(item.cvGdriveUrl || '').trim(),
        resumeCvId,
        resumeUrl,
        resumeFileName: String(item.resumeFileName || '').trim(),
        resumeFileData: resumeCvId ? '' : (typeof item.resumeFileData === 'string' ? item.resumeFileData : ''),
        photoId,
        photoUrl,
        photoFileName: String(item.photoFileName || '').trim(),
        photoData: photoId ? '' : (typeof item.photoData === 'string' ? item.photoData : ''),
        decisionStatus,
        evaluationGdriveUrl: String(item.evaluationGdriveUrl || '').trim(),
        ...(item.evaluationFormData && typeof item.evaluationFormData === 'object'
          ? { evaluationFormData: item.evaluationFormData }
          : {})
      };
    });
}

function toIsoDateOnly(val) {
  if (!val) return '';
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim())) {
    return val.trim();
  }
  const d = val instanceof Date ? val : new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function formatDisplayDate(isoDate) {
  if (!isoDate) return '';
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  const shortMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${d.getDate()}-${shortMonths[d.getMonth()]}-${String(d.getFullYear()).slice(-2)}`;
}

function getCandidateCallingDate(cand) {
  return toIsoDateOnly(cand?.cvReceivedDate || cand?.r1InterviewDate || '');
}

function classifySourceField(source) {
  const s = String(source || '').trim().toLowerCase();
  if (s.includes('naukri')) return 'srcNaukri';
  if (s.includes('linkedin')) return 'srcLinkedin';
  if (s.includes('apna')) return 'srcApna';
  if (s.includes('referral')) return 'srcReferrals';
  return 'srcOther';
}

export async function recalculateDailyLogsForDates(datesArg = 'ALL', { broadcast = true } = {}) {
  try {
    await ensureDBConnected();
    const dbReady = getMongoConnectionStatus();

    const allCands = dbReady
      ? await CandidateTrackerEntry.find({}).lean()
      : inMemoryCandidateEntries;
    const allLogs = dbReady
      ? await DailyUpdateLog.find({}).sort({ date: 1, createdAt: 1 }).lean()
      : inMemoryDailyLogs;

    // Group candidate calling entries by ISO date (>= AUTO_SYNC_FROM_DATE)
    const candsByDate = new Map();
    for (const c of allCands) {
      const d = getCandidateCallingDate(c);
      if (!d || d < AUTO_SYNC_FROM_DATE) continue;
      if (!candsByDate.has(d)) candsByDate.set(d, []);
      candsByDate.get(d).push(c);
    }

    const logByDate = new Map();
    for (const l of allLogs) {
      if (l?.date) logByDate.set(l.date, l);
    }

    const targetDatesSet = new Set();
    if (datesArg === 'ALL') {
      for (const d of candsByDate.keys()) targetDatesSet.add(d);
      for (const l of allLogs) {
        if (l?.date && l.date >= AUTO_SYNC_FROM_DATE) targetDatesSet.add(l.date);
      }
    } else if (Array.isArray(datesArg)) {
      for (const raw of datesArg) {
        const d = toIsoDateOnly(raw);
        if (d && d >= AUTO_SYNC_FROM_DATE) targetDatesSet.add(d);
      }
    }

    const sortedDates = Array.from(targetDatesSet).sort();
    const updatedLogs = [];

    for (const date of sortedDates) {
      const entries = candsByDate.get(date) || [];
      const existingLog = logByDate.get(date) || null;
      if (entries.length === 0 && !existingLog) continue;

      const sourceCounts = {
        srcNaukri: 0,
        srcLinkedin: 0,
        srcApna: 0,
        srcReferrals: 0,
        srcOther: 0
      };
      const recruiterFreq = new Map();
      let r1DoneRaw = 0;
      let clearedToR2 = 0;
      let r2DoneRaw = 0;
      let clearedToR3 = 0;
      let selectedCount = 0;

      for (const c of entries) {
        const srcField = classifySourceField(c.source);
        sourceCounts[srcField] += 1;

        const rec = String(c.recruiter || '').trim();
        if (rec) recruiterFreq.set(rec, (recruiterFreq.get(rec) || 0) + 1);

        const r1 = String(c.r1Status || '').trim();
        if (r1 === 'Cleared') clearedToR2 += 1;
        if (['Cleared', 'Rejected', 'HOLD'].includes(r1)) r1DoneRaw += 1;

        const r2 = String(c.r2Status || '').trim();
        if (r2 === 'Cleared') clearedToR3 += 1;
        if (['Cleared', 'Rejected', 'HOLD'].includes(r2)) r2DoneRaw += 1;

        const fin = String(c.finalStatus || '').trim();
        if (['Selected', 'Joined'].includes(fin)) selectedCount += 1;
      }

      let topRecruiter = existingLog?.submittedBy || 'Satyaveer Singh';
      let topRecCount = 0;
      for (const [rec, count] of recruiterFreq.entries()) {
        if (count > topRecCount) {
          topRecCount = count;
          topRecruiter = rec;
        }
      }

      const existingShortlisted = Array.isArray(existingLog?.shortlistedCandidates)
        ? existingLog.shortlistedCandidates
        : [];
      const callsMade = entries.length;
      const r1Done = Math.max(clearedToR2, r1DoneRaw);
      const r2Done = Math.max(clearedToR2, clearedToR3, r2DoneRaw);
      const finallySelected = Math.max(selectedCount, existingShortlisted.length);
      const r3Done = Math.max(clearedToR3, finallySelected);

      const computedFields = {
        date,
        submittedBy: topRecruiter,
        callsMade,
        newCvsReceived: callsMade,
        newCvsScreened: callsMade,
        srcNaukri: sourceCounts.srcNaukri,
        srcLinkedin: sourceCounts.srcLinkedin,
        srcApna: sourceCounts.srcApna,
        srcReferrals: sourceCounts.srcReferrals,
        srcOther: sourceCounts.srcOther,
        r1Done,
        clearedToR2,
        r2Done,
        clearedToR3,
        r3Done,
        finallySelected
      };

      const isChanged =
        !existingLog ||
        Object.keys(computedFields).some(
          (k) => existingLog[k] !== computedFields[k]
        );

      if (!isChanged) {
        if (datesArg !== 'ALL' && existingLog) {
          updatedLogs.push(existingLog);
        }
        continue;
      }

      const logId = existingLog?.id || `dlog-auto-${date}`;
      const fullPayload = {
        id: logId,
        ...computedFields,
        shortlistedCandidates: existingShortlisted,
        remarks: existingLog?.remarks || ''
      };

      let savedDoc = fullPayload;
      if (dbReady) {
        const doc = await DailyUpdateLog.findOneAndUpdate(
          { id: logId },
          { $set: fullPayload },
          { upsert: true, new: true, setDefaultsOnInsert: true }
        ).lean();
        if (doc) savedDoc = doc;
      }

      inMemoryDailyLogs = [
        ...inMemoryDailyLogs.filter((l) => l.id !== savedDoc.id && l.date !== savedDoc.date),
        savedDoc
      ].sort((a, b) => (a.date || '').localeCompare(b.date || ''));

      updatedLogs.push(savedDoc);
      if (broadcast) {
        broadcastTrackerUpdated({ scope: 'dailyLogs', entry: savedDoc });
      }
    }

    return updatedLogs;
  } catch (err) {
    console.warn('Auto daily log sync warning:', err.message);
    return [];
  }
}

async function fetchTrackerState() {
  try {
    await ensureDBConnected();
    if (getMongoConnectionStatus()) {
      await recalculateDailyLogsForDates('ALL', { broadcast: false });

      const [cfgDoc, logDocs, candDocs] = await Promise.all([
        TrackerConfig.findOne({ id: 'default' }).lean(),
        DailyUpdateLog.find().sort({ date: 1, createdAt: 1 }).lean(),
        CandidateTrackerEntry.find().sort({ sNo: 1, createdAt: 1 }).lean()
      ]);

      if (cfgDoc) {
        inMemoryConfig = {
          id: cfgDoc.id || 'default',
          reportingMonth: cfgDoc.reportingMonth || inMemoryConfig.reportingMonth,
          reportingYear: cfgDoc.reportingYear || inMemoryConfig.reportingYear,
          monthlyHiringTarget: toSafeNumber(cfgDoc.monthlyHiringTarget ?? 10),
          evaluationFormGdriveUrl: String(cfgDoc.evaluationFormGdriveUrl || DEFAULT_EVAL_GDOC_URL)
        };
      }
      if (Array.isArray(logDocs)) {
        inMemoryDailyLogs = logDocs;
      }
      if (Array.isArray(candDocs)) {
        inMemoryCandidateEntries = candDocs;
      }
    }
  } catch (err) {
    console.warn('MongoDB interview tracker fetch warning, using memory store:', err.message);
  }

  return {
    config: inMemoryConfig,
    dailyLogs: inMemoryDailyLogs,
    candidateEntries: inMemoryCandidateEntries,
    dbConnected: getMongoConnectionStatus()
  };
}

// GET /api/interview-tracker
export async function getInterviewTracker(req, res) {
  try {
    const state = await fetchTrackerState();
    return res.json(state);
  } catch (err) {
    console.error('Error fetching interview tracker:', err.message);
    return res.status(500).json({ error: 'Failed to load interview tracker data' });
  }
}

// PATCH /api/interview-tracker/config
export async function updateTrackerConfig(req, res) {
  try {
    const { reportingMonth, reportingYear, monthlyHiringTarget, evaluationFormGdriveUrl } = req.body || {};
    const updates = {
      id: 'default',
      reportingMonth: reportingMonth || inMemoryConfig.reportingMonth,
      reportingYear: reportingYear ? Number(reportingYear) : inMemoryConfig.reportingYear,
      monthlyHiringTarget:
        monthlyHiringTarget !== undefined
          ? toSafeNumber(monthlyHiringTarget)
          : inMemoryConfig.monthlyHiringTarget,
      evaluationFormGdriveUrl:
        evaluationFormGdriveUrl !== undefined
          ? String(evaluationFormGdriveUrl).trim()
          : (inMemoryConfig.evaluationFormGdriveUrl || '')
    };

    try {
      await ensureDBConnected();
      if (getMongoConnectionStatus()) {
        const saved = await TrackerConfig.findOneAndUpdate(
          { id: 'default' },
          { $set: updates },
          { upsert: true, new: true, setDefaultsOnInsert: true }
        ).lean();
        if (saved) {
          inMemoryConfig = {
            id: saved.id,
            reportingMonth: saved.reportingMonth,
            reportingYear: saved.reportingYear,
            monthlyHiringTarget: saved.monthlyHiringTarget,
            evaluationFormGdriveUrl: String(saved.evaluationFormGdriveUrl || '')
          };
        }
      } else {
        inMemoryConfig = updates;
      }
    } catch (dbErr) {
      console.warn('MongoDB tracker config persist warning:', dbErr.message);
      inMemoryConfig = updates;
    }

    broadcastTrackerUpdated({ scope: 'config', config: inMemoryConfig });
    return res.json({ success: true, config: inMemoryConfig });
  } catch (err) {
    console.error('Error updating tracker config:', err.message);
    return res.status(500).json({ error: 'Failed to update tracker configuration' });
  }
}

// POST /api/interview-tracker/daily-logs
export async function createDailyLog(req, res) {
  try {
    const body = req.body || {};
    const entry = {
      id: body.id || `dlog-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: toIsoDateOnly(body.date) || toIsoDateOnly(new Date()),
      submittedBy: String(body.submittedBy || '').trim(),
      callsMade: toSafeNumber(body.callsMade),
      newCvsReceived: toSafeNumber(body.newCvsReceived),
      newCvsScreened: toSafeNumber(body.newCvsScreened),
      srcNaukri: toSafeNumber(body.srcNaukri),
      srcLinkedin: toSafeNumber(body.srcLinkedin),
      srcApna: toSafeNumber(body.srcApna),
      srcReferrals: toSafeNumber(body.srcReferrals),
      srcOther: toSafeNumber(body.srcOther),
      r1Done: toSafeNumber(body.r1Done),
      clearedToR2: toSafeNumber(body.clearedToR2),
      r2Done: toSafeNumber(body.r2Done),
      clearedToR3: toSafeNumber(body.clearedToR3),
      r3Done: toSafeNumber(body.r3Done),
      finallySelected: toSafeNumber(body.finallySelected),
      shortlistedCandidates: sanitizeShortlistedList(body.shortlistedCandidates),
      remarks: String(body.remarks || '')
    };

    let savedEntry = entry;
    try {
      await ensureDBConnected();
      if (getMongoConnectionStatus()) {
        const doc = await DailyUpdateLog.findOneAndUpdate(
          { id: entry.id },
          { $set: entry },
          { upsert: true, new: true, setDefaultsOnInsert: true }
        ).lean();
        if (doc) savedEntry = doc;
      }
    } catch (dbErr) {
      console.warn('MongoDB daily log create warning:', dbErr.message);
    }

    inMemoryDailyLogs = [...inMemoryDailyLogs.filter((l) => l.id !== savedEntry.id), savedEntry].sort(
      (a, b) => (a.date || '').localeCompare(b.date || '')
    );

    broadcastTrackerUpdated({ scope: 'dailyLogs', entry: savedEntry });
    return res.status(201).json({ success: true, entry: savedEntry });
  } catch (err) {
    console.error('Error creating daily log:', err.message);
    return res.status(500).json({ error: 'Failed to create daily update log' });
  }
}

function applyRoundCascadeToLog(existingRow, updates) {
  const merged = { ...updates };
  const baseR1 = toSafeNumber(existingRow?.r1Done);
  const baseC2 = toSafeNumber(existingRow?.clearedToR2);
  const baseR2 = toSafeNumber(existingRow?.r2Done);
  const baseC3 = toSafeNumber(existingRow?.clearedToR3);
  const baseR3 = toSafeNumber(existingRow?.r3Done);
  const baseSel = toSafeNumber(existingRow?.finallySelected);
  const shortlistedCount = Array.isArray(existingRow?.shortlistedCandidates)
    ? existingRow.shortlistedCandidates.length
    : 0;

  if (merged.clearedToR2 !== undefined) {
    const val = merged.clearedToR2;
    if (merged.r1Done === undefined && baseR1 < val) {
      merged.r1Done = val;
    }
    if (merged.r2Done === undefined) {
      merged.r2Done = val;
    }
    if (merged.clearedToR3 === undefined && baseC3 > val) {
      merged.clearedToR3 = val;
      if (merged.r3Done === undefined) merged.r3Done = val;
      if (merged.finallySelected === undefined && baseSel > val && shortlistedCount <= val) {
        merged.finallySelected = val;
      }
    }
  }

  if (merged.clearedToR3 !== undefined) {
    const val = merged.clearedToR3;
    const currentR2 = merged.r2Done !== undefined ? merged.r2Done : baseR2;
    if (merged.r2Done === undefined && currentR2 < val) {
      merged.r2Done = val;
    }
    if (merged.r3Done === undefined) {
      merged.r3Done = val;
    }
    if (merged.finallySelected === undefined && baseSel > val && shortlistedCount <= val) {
      merged.finallySelected = val;
    }
  }

  if (merged.finallySelected !== undefined) {
    const val = merged.finallySelected;
    const currentR3 = merged.r3Done !== undefined ? merged.r3Done : baseR3;
    if (merged.r3Done === undefined && currentR3 < val) {
      merged.r3Done = val;
    }
  }

  return merged;
}

// PATCH /api/interview-tracker/daily-logs/:id
export async function updateDailyLog(req, res) {
  try {
    const { id } = req.params;
    const body = req.body || {};

    const numericFields = [
      'callsMade', 'newCvsReceived', 'newCvsScreened',
      'srcNaukri', 'srcLinkedin', 'srcApna', 'srcReferrals', 'srcOther',
      'r1Done', 'clearedToR2', 'r2Done', 'clearedToR3', 'r3Done', 'finallySelected'
    ];

    let updates = {};
    if (body.date !== undefined) updates.date = toIsoDateOnly(body.date);
    if (body.submittedBy !== undefined) updates.submittedBy = String(body.submittedBy);
    if (body.remarks !== undefined) updates.remarks = String(body.remarks);
    if (body.shortlistedCandidates !== undefined) {
      updates.shortlistedCandidates = sanitizeShortlistedList(body.shortlistedCandidates);
    }
    for (const field of numericFields) {
      if (body[field] !== undefined) {
        updates[field] = toSafeNumber(body[field]);
      }
    }

    let updatedEntry = null;
    try {
      await ensureDBConnected();
      if (getMongoConnectionStatus()) {
        const existingDoc = await DailyUpdateLog.findOne({ id }).lean();
        const baseRow = existingDoc || inMemoryDailyLogs.find((l) => l.id === id) || {};
        updates = applyRoundCascadeToLog(baseRow, updates);

        updatedEntry = await DailyUpdateLog.findOneAndUpdate(
          { id },
          { $set: updates },
          { new: true }
        ).lean();
        if (!updatedEntry) {
          const existingLocal = inMemoryDailyLogs.find((l) => l.id === id);
          if (existingLocal) {
            updatedEntry = await DailyUpdateLog.findOneAndUpdate(
              { id },
              { $set: { ...existingLocal, ...updates } },
              { upsert: true, new: true, setDefaultsOnInsert: true }
            ).lean();
          }
        }
      } else {
        const existingLocal = inMemoryDailyLogs.find((l) => l.id === id) || {};
        updates = applyRoundCascadeToLog(existingLocal, updates);
      }
    } catch (dbErr) {
      console.warn('MongoDB daily log update warning:', dbErr.message);
    }

    inMemoryDailyLogs = inMemoryDailyLogs.map((l) => {
      if (l.id !== id) return l;
      const merged = updatedEntry || { ...l, ...updates };
      updatedEntry = merged;
      return merged;
    });

    if (!updatedEntry) {
      updatedEntry = { id, ...updates };
    }

    broadcastTrackerUpdated({ scope: 'dailyLogs', entry: updatedEntry });
    return res.json({ success: true, entry: updatedEntry });
  } catch (err) {
    console.error('Error updating daily log:', err.message);
    return res.status(500).json({ error: 'Failed to update daily update log' });
  }
}

// DELETE /api/interview-tracker/daily-logs/:id
export async function deleteDailyLog(req, res) {
  try {
    const { id } = req.params;
    try {
      await ensureDBConnected();
      if (getMongoConnectionStatus()) {
        await DailyUpdateLog.findOneAndDelete({ id });
      }
    } catch (dbErr) {
      console.warn('MongoDB daily log delete warning:', dbErr.message);
    }

    inMemoryDailyLogs = inMemoryDailyLogs.filter((l) => l.id !== id);
    broadcastTrackerUpdated({ scope: 'dailyLogs', deletedId: id });
    return res.json({ success: true, id });
  } catch (err) {
    console.error('Error deleting daily log:', err.message);
    return res.status(500).json({ error: 'Failed to delete daily update log' });
  }
}

// POST /api/interview-tracker/candidates
export async function createCandidateTrackerEntry(req, res) {
  try {
    const body = req.body || {};
    if (!body.candidateName || !String(body.candidateName).trim()) {
      return res.status(400).json({ error: 'Candidate Name is required' });
    }

    let maxSNo = inMemoryCandidateEntries.reduce((max, item) => Math.max(max, Number(item.sNo) || 0), 0);
    await ensureDBConnected();
    if (getMongoConnectionStatus()) {
      const topDoc = await CandidateTrackerEntry.findOne().sort({ sNo: -1 }).select('sNo').lean();
      if (topDoc && Number(topDoc.sNo) > maxSNo) {
        maxSNo = Number(topDoc.sNo);
      }
    }

    const entry = {
      id: body.id || `ctrk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      candidateId: body.candidateId || '',
      sNo: body.sNo ? Number(body.sNo) : maxSNo + 1,
      candidateName: String(body.candidateName).trim(),
      positionAppliedFor: String(body.positionAppliedFor || '').trim(),
      source: String(body.source || 'Naukri').trim(),
      cvReceivedDate: toIsoDateOnly(body.cvReceivedDate),
      r1InterviewDate: toIsoDateOnly(body.r1InterviewDate),
      r1Status: String(body.r1Status || ''),
      r2InterviewDate: toIsoDateOnly(body.r2InterviewDate),
      r2Status: String(body.r2Status || ''),
      finalStatus: String(body.finalStatus || ''),
      offerJoiningDate: toIsoDateOnly(body.offerJoiningDate),
      recruiter: String(body.recruiter || '').trim(),
      remarks: String(body.remarks || ''),
      resumeCvId: String(body.resumeCvId || '').trim(),
      resumeUrl: String(body.resumeUrl || '').trim(),
      resumeFileName: String(body.resumeFileName || '').trim(),
      resumeFileData: body.resumeCvId ? '' : (typeof body.resumeFileData === 'string' ? body.resumeFileData : ''),
      photoId: String(body.photoId || '').trim(),
      photoUrl: String(body.photoUrl || '').trim(),
      photoFileName: String(body.photoFileName || '').trim(),
      photoData: body.photoId ? '' : (typeof body.photoData === 'string' ? body.photoData : ''),
      ...(body.evaluationFormData && typeof body.evaluationFormData === 'object'
        ? { evaluationFormData: body.evaluationFormData }
        : {})
    };

    let savedEntry = entry;
    try {
      await ensureDBConnected();
      if (getMongoConnectionStatus()) {
        const doc = await CandidateTrackerEntry.findOneAndUpdate(
          { id: entry.id },
          { $set: entry },
          { upsert: true, new: true, setDefaultsOnInsert: true }
        ).lean();
        if (doc) savedEntry = doc;
      }
    } catch (dbErr) {
      console.warn('MongoDB candidate tracker create warning:', dbErr.message);
    }

    inMemoryCandidateEntries = [
      ...inMemoryCandidateEntries.filter((c) => c.id !== savedEntry.id),
      savedEntry
    ].sort((a, b) => (a.sNo || 0) - (b.sNo || 0));

    const entryCallingDate = getCandidateCallingDate(savedEntry);
    let syncedDailyLog = null;
    if (entryCallingDate && entryCallingDate >= AUTO_SYNC_FROM_DATE) {
      const synced = await recalculateDailyLogsForDates([entryCallingDate], { broadcast: true });
      syncedDailyLog = synced[0] || null;
    }

    broadcastTrackerUpdated({ scope: 'candidateEntries', entry: savedEntry });
    return res.status(201).json({ success: true, entry: savedEntry, syncedDailyLog });
  } catch (err) {
    console.error('Error creating candidate tracker entry:', err.message);
    return res.status(500).json({ error: 'Failed to create candidate tracker entry' });
  }
}

// PATCH /api/interview-tracker/candidates/:id
export async function updateCandidateTrackerEntry(req, res) {
  try {
    const { id } = req.params;
    const body = req.body || {};

    const stringFields = [
      'candidateName', 'positionAppliedFor', 'source',
      'r1Status', 'r2Status', 'finalStatus', 'recruiter', 'remarks',
      'cvGdriveUrl', 'resumeCvId', 'resumeUrl', 'resumeFileName', 'resumeFileData',
      'photoId', 'photoUrl', 'photoFileName', 'photoData',
      'decisionStatus', 'evaluationGdriveUrl'
    ];
    const dateFields = ['cvReceivedDate', 'r1InterviewDate', 'r2InterviewDate', 'offerJoiningDate'];

    const updates = {};
    for (const field of stringFields) {
      if (body[field] !== undefined) updates[field] = String(body[field]);
    }
    if (body.evaluationFormData !== undefined && typeof body.evaluationFormData === 'object') {
      updates.evaluationFormData = body.evaluationFormData;
    }
    if (body.hiddenFromShortlist !== undefined) {
      updates.hiddenFromShortlist = Boolean(body.hiddenFromShortlist);
    }
    for (const field of dateFields) {
      if (body[field] !== undefined) updates[field] = toIsoDateOnly(body[field]);
    }
    if (body.sNo !== undefined) updates.sNo = Number(body.sNo) || 0;

    let previousEntry = null;
    let updatedEntry = null;
    let syncedDailyLog = null;
    try {
      await ensureDBConnected();
      if (getMongoConnectionStatus()) {
        previousEntry = await CandidateTrackerEntry.findOne({ id }).lean();
      }
    } catch {
      // fallback to memory
    }
    if (!previousEntry) {
      previousEntry = inMemoryCandidateEntries.find((c) => c.id === id) || null;
    }

    // Auto-advance candidate pipeline status when clearing R1 or R2
    if (previousEntry && body.finalStatus === undefined) {
      const prevFinal = String(previousEntry.finalStatus || '').trim();
      if (
        updates.r1Status === 'Cleared' &&
        previousEntry.r1Status !== 'Cleared' &&
        (!prevFinal || prevFinal === 'In Pipeline (R1 Pending)')
      ) {
        updates.finalStatus = 'R1 Cleared / R2 Pending';
      } else if (
        updates.r2Status === 'Cleared' &&
        previousEntry.r2Status !== 'Cleared' &&
        (!prevFinal || prevFinal === 'In Pipeline (R1 Pending)' || prevFinal === 'R1 Cleared / R2 Pending')
      ) {
        updates.finalStatus = 'R2 Cleared / Offer Pending';
      }
    }

    try {
      await ensureDBConnected();
      if (getMongoConnectionStatus()) {
        updatedEntry = await CandidateTrackerEntry.findOneAndUpdate(
          { id },
          { $set: updates },
          { new: true }
        ).lean();
      }
    } catch (dbErr) {
      console.warn('MongoDB candidate tracker update warning:', dbErr.message);
    }

    inMemoryCandidateEntries = inMemoryCandidateEntries.map((c) => {
      if (c.id !== id) return c;
      const merged = updatedEntry || { ...c, ...updates };
      updatedEntry = merged;
      return merged;
    });

    if (!updatedEntry) {
      updatedEntry = { ...(previousEntry || {}), id, ...updates };
    }

    // Real-time sync into DailyUpdateLog:
    // - For dates >= 2026-12-12: exact full recalculation from CandidateTrackerEntry (zero drift across edits/date changes/source changes)
    // - For historical dates < 2026-12-12: preserve existing incremental round delta sync
    let syncedDailyLogs = [];
    const prevDate = getCandidateCallingDate(previousEntry);
    const nextDate = getCandidateCallingDate(updatedEntry);
    const autoSyncDates = [prevDate, nextDate].filter((d) => d && d >= AUTO_SYNC_FROM_DATE);

    if (autoSyncDates.length > 0) {
      syncedDailyLogs = await recalculateDailyLogsForDates(autoSyncDates, { broadcast: true });
      syncedDailyLog = syncedDailyLogs[syncedDailyLogs.length - 1] || null;
    } else if (previousEntry) {
      const wasR1Cleared = String(previousEntry.r1Status || '').trim() === 'Cleared';
      const isR1Cleared = String(updatedEntry.r1Status || '').trim() === 'Cleared';
      const r1Delta = (isR1Cleared ? 1 : 0) - (wasR1Cleared ? 1 : 0);

      const wasR2Cleared = String(previousEntry.r2Status || '').trim() === 'Cleared';
      const isR2Cleared = String(updatedEntry.r2Status || '').trim() === 'Cleared';
      const r2Delta = (isR2Cleared ? 1 : 0) - (wasR2Cleared ? 1 : 0);

      const isSelectedLike = (s) => ['Selected', 'Joined'].includes(String(s || '').trim());
      const selDelta = (isSelectedLike(updatedEntry.finalStatus) ? 1 : 0) - (isSelectedLike(previousEntry.finalStatus) ? 1 : 0);

      if (r1Delta !== 0 || r2Delta !== 0 || selDelta !== 0) {
        try {
          const targetDate =
            (r1Delta !== 0 && updatedEntry.r1InterviewDate) ||
            (r2Delta !== 0 && (updatedEntry.r2InterviewDate || updatedEntry.r1InterviewDate)) ||
            (selDelta !== 0 && (updatedEntry.offerJoiningDate || updatedEntry.r2InterviewDate || updatedEntry.r1InterviewDate)) ||
            updatedEntry.cvReceivedDate ||
            '';

          let targetLog = null;
          if (getMongoConnectionStatus()) {
            if (targetDate) {
              targetLog = await DailyUpdateLog.findOne({ date: targetDate }).lean();
            }
            if (!targetLog) {
              targetLog = await DailyUpdateLog.findOne().sort({ date: -1, createdAt: -1 }).lean();
            }
          } else {
            targetLog =
              (targetDate && inMemoryDailyLogs.find((l) => l.date === targetDate)) ||
              inMemoryDailyLogs[inMemoryDailyLogs.length - 1] ||
              null;
          }

          if (targetLog) {
            let nextR1Done = toSafeNumber(targetLog.r1Done);
            let nextClearedToR2 = toSafeNumber(targetLog.clearedToR2);
            let nextR2Done = toSafeNumber(targetLog.r2Done);
            let nextClearedToR3 = toSafeNumber(targetLog.clearedToR3);
            let nextR3Done = toSafeNumber(targetLog.r3Done);
            let nextFinallySelected = toSafeNumber(targetLog.finallySelected);

            if (r1Delta !== 0) {
              nextClearedToR2 = Math.max(0, nextClearedToR2 + r1Delta);
              nextR2Done = Math.max(0, nextR2Done + r1Delta);
              if (nextR1Done < nextClearedToR2) nextR1Done = nextClearedToR2;
            }
            if (r2Delta !== 0) {
              nextClearedToR3 = Math.max(0, nextClearedToR3 + r2Delta);
              nextR3Done = Math.max(0, nextR3Done + r2Delta);
              if (nextR2Done < nextClearedToR3) nextR2Done = nextClearedToR3;
            }
            if (selDelta !== 0) {
              nextFinallySelected = Math.max(0, nextFinallySelected + selDelta);
              if (nextR3Done < nextFinallySelected) nextR3Done = nextFinallySelected;
            }

            const logPatch = {
              r1Done: nextR1Done,
              clearedToR2: nextClearedToR2,
              r2Done: nextR2Done,
              clearedToR3: nextClearedToR3,
              r3Done: nextR3Done,
              finallySelected: nextFinallySelected
            };

            if (getMongoConnectionStatus()) {
              syncedDailyLog = await DailyUpdateLog.findOneAndUpdate(
                { id: targetLog.id },
                { $set: logPatch },
                { new: true }
              ).lean();
            }
            if (!syncedDailyLog) {
              syncedDailyLog = { ...targetLog, ...logPatch };
            }
            inMemoryDailyLogs = inMemoryDailyLogs.map((l) =>
              l.id === targetLog.id ? syncedDailyLog : l
            );
            broadcastTrackerUpdated({ scope: 'dailyLogs', entry: syncedDailyLog });
          }
        } catch (syncErr) {
          console.warn('Daily log round cascade sync warning:', syncErr.message);
        }
      }
    }

    broadcastTrackerUpdated({ scope: 'candidateEntries', entry: updatedEntry });
    return res.json({ success: true, entry: updatedEntry, syncedDailyLog, syncedDailyLogs });
  } catch (err) {
    console.error('Error updating candidate tracker entry:', err.message);
    return res.status(500).json({ error: 'Failed to update candidate tracker entry' });
  }
}

// DELETE /api/interview-tracker/candidates/:id
export async function deleteCandidateTrackerEntry(req, res) {
  try {
    const { id } = req.params;
    let deletedEntry = inMemoryCandidateEntries.find((c) => c.id === id) || null;
    try {
      await ensureDBConnected();
      if (getMongoConnectionStatus()) {
        const doc = await CandidateTrackerEntry.findOneAndDelete({ id }).lean();
        if (doc) deletedEntry = doc;
      }
    } catch (dbErr) {
      console.warn('MongoDB candidate tracker delete warning:', dbErr.message);
    }

    inMemoryCandidateEntries = inMemoryCandidateEntries.filter((c) => c.id !== id);

    let syncedDailyLog = null;
    const deletedDate = getCandidateCallingDate(deletedEntry);
    if (deletedDate && deletedDate >= AUTO_SYNC_FROM_DATE) {
      const synced = await recalculateDailyLogsForDates([deletedDate], { broadcast: true });
      syncedDailyLog = synced[0] || null;
    }

    broadcastTrackerUpdated({ scope: 'candidateEntries', deletedId: id });
    return res.json({ success: true, id, syncedDailyLog });
  } catch (err) {
    console.error('Error deleting candidate tracker entry:', err.message);
    return res.status(500).json({ error: 'Failed to delete candidate tracker entry' });
  }
}

// POST /api/interview-tracker/candidates/sync-from-ats
export async function syncCandidatesFromAts(req, res) {
  try {
    const state = await fetchTrackerState();
    const existingByCandId = new Set(
      state.candidateEntries.map((e) => e.candidateId).filter(Boolean)
    );
    const existingByName = new Set(
      state.candidateEntries.map((e) => `${(e.candidateName || '').toLowerCase()}::${(e.positionAppliedFor || '').toLowerCase()}`)
    );

    const atsCandidates = await getAllCandidatesFromStore();
    let maxSNo = state.candidateEntries.reduce((max, item) => Math.max(max, Number(item.sNo) || 0), 0);
    const newlyCreated = [];

    for (let i = 0; i < atsCandidates.length; i++) {
      const cand = atsCandidates[i];
      const mapped = mapCandidateToTrackerRow(cand, i);
      const nameKey = `${(mapped.name || '').toLowerCase()}::${(mapped.position || '').toLowerCase()}`;

      if ((cand.id && existingByCandId.has(cand.id)) || existingByName.has(nameKey)) {
        continue;
      }

      maxSNo += 1;
      const entry = {
        id: `ctrk-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
        candidateId: cand.id || '',
        sNo: maxSNo,
        candidateName: mapped.name || cand.name || 'Unnamed Candidate',
        positionAppliedFor: mapped.position || cand.jobAppliedFor || '',
        source: mapped.source || 'Naukri',
        cvReceivedDate: toIsoDateOnly(mapped.cvDateObj),
        r1InterviewDate: toIsoDateOnly(mapped.r1DateObj),
        r1Status: mapped.r1Status || '',
        r2InterviewDate: toIsoDateOnly(mapped.r2DateObj),
        r2Status: mapped.r2Status || '',
        finalStatus: mapped.finalStatus || '',
        offerJoiningDate: toIsoDateOnly(mapped.offerDateObj),
        recruiter: mapped.recruiter || cand.recruiterAssigned || '',
        remarks: mapped.remarks || ''
      };

      newlyCreated.push(entry);
      existingByName.add(nameKey);
      if (cand.id) existingByCandId.add(cand.id);
    }

    if (newlyCreated.length > 0) {
      try {
        await ensureDBConnected();
        if (getMongoConnectionStatus()) {
          await CandidateTrackerEntry.insertMany(newlyCreated, { ordered: false });
        }
      } catch (dbErr) {
        console.warn('MongoDB sync-from-ats persist warning:', dbErr.message);
      }

      inMemoryCandidateEntries = [...inMemoryCandidateEntries, ...newlyCreated].sort(
        (a, b) => (a.sNo || 0) - (b.sNo || 0)
      );
      await recalculateDailyLogsForDates('ALL', { broadcast: true });
      broadcastTrackerUpdated({ scope: 'candidateEntries', addedCount: newlyCreated.length });
    }

    return res.json({
      success: true,
      addedCount: newlyCreated.length,
      candidateEntries: inMemoryCandidateEntries,
      dailyLogs: inMemoryDailyLogs
    });
  } catch (err) {
    console.error('Error syncing ATS candidates into tracker:', err.message);
    return res.status(500).json({ error: 'Failed to sync ATS candidates' });
  }
}

// GET /api/interview-tracker/export/excel
export async function exportInterviewTrackerExcel(req, res) {
  try {
    const { config, dailyLogs, candidateEntries } = await fetchTrackerState();
    const wb = new ExcelJS.Workbook();

    const navyFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F3864' } };
    const blueHeaderFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2F5597' } };
    const lightGrayFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F4F8' } };
    const whiteBoldFont = { name: 'Arial', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    const titleFont = { name: 'Arial', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
    const thinBorder = {
      top: { style: 'thin', color: { argb: 'FFD0D7DE' } },
      bottom: { style: 'thin', color: { argb: 'FFD0D7DE' } },
      left: { style: 'thin', color: { argb: 'FFD0D7DE' } },
      right: { style: 'thin', color: { argb: 'FFD0D7DE' } }
    };

    // --- Calculations for Dashboard ---
    const funnel = dailyLogs.reduce(
      (acc, l) => {
        acc.callsMade += toSafeNumber(l.callsMade);
        acc.newCvsReceived += toSafeNumber(l.newCvsReceived);
        acc.newCvsScreened += toSafeNumber(l.newCvsScreened);
        acc.r1Done += toSafeNumber(l.r1Done);
        acc.clearedToR2 += toSafeNumber(l.clearedToR2);
        acc.r2Done += toSafeNumber(l.r2Done);
        acc.clearedToR3 += toSafeNumber(l.clearedToR3);
        acc.r3Done += toSafeNumber(l.r3Done);
        acc.finallySelected += toSafeNumber(l.finallySelected);
        acc.naukri += toSafeNumber(l.srcNaukri);
        acc.linkedin += toSafeNumber(l.srcLinkedin);
        acc.apna += toSafeNumber(l.srcApna);
        acc.referrals += toSafeNumber(l.srcReferrals);
        acc.other += toSafeNumber(l.srcOther);
        return acc;
      },
      {
        callsMade: 0, newCvsReceived: 0, newCvsScreened: 0,
        r1Done: 0, clearedToR2: 0, r2Done: 0, clearedToR3: 0, r3Done: 0, finallySelected: 0,
        naukri: 0, linkedin: 0, apna: 0, referrals: 0, other: 0
      }
    );

    const countStatus = (label) =>
      candidateEntries.filter((c) => (c.finalStatus || '').trim().toLowerCase() === label.toLowerCase()).length;

    const selectedCount = countStatus('Selected');
    const joinedCount = countStatus('Joined');
    const closedSoFar = selectedCount + joinedCount;
    const target = toSafeNumber(config.monthlyHiringTarget || 10);
    const stillOpen = Math.max(0, target - closedSoFar);
    const pctAchieved = target > 0 ? `${((closedSoFar / target) * 100).toFixed(1)}%` : '0.0%';
    const r1ToR2Conv = funnel.r1Done > 0 ? `${((funnel.clearedToR2 / funnel.r1Done) * 100).toFixed(1)}%` : '0.0%';
    const r2ToR3Conv = funnel.r2Done > 0 ? `${((funnel.clearedToR3 / funnel.r2Done) * 100).toFixed(1)}%` : '0.0%';
    const r3ToSelConv = funnel.r3Done > 0 ? `${((funnel.finallySelected / funnel.r3Done) * 100).toFixed(1)}%` : '0.0%';
    const totalSourceCvs = funnel.naukri + funnel.linkedin + funnel.apna + funnel.referrals + funnel.other;

    // Sheet 1: Dashboard
    const wsDash = wb.addWorksheet('Dashboard');
    wsDash.getColumn(1).width = 34;
    wsDash.getColumn(2).width = 18;
    wsDash.getColumn(3).width = 4;
    wsDash.getColumn(4).width = 24;
    wsDash.getColumn(5).width = 16;

    wsDash.mergeCells('A1:E1');
    wsDash.getCell('A1').value = 'TALENT ACQUISITION — INTERVIEW TRACKER & HIRING STATUS';
    wsDash.getCell('A1').font = titleFont;
    wsDash.getCell('A1').fill = navyFill;
    wsDash.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
    wsDash.getRow(1).height = 28;

    wsDash.mergeCells('A2:E2');
    wsDash.getCell('A2').value = "Auto-updates from 'Daily Update Log' and 'Candidate Tracker' — refresh those sheets to keep this current";
    wsDash.getCell('A2').font = { name: 'Arial', size: 9, italic: true, color: { argb: 'FF555555' } };
    wsDash.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle' };

    const addSection = (startRow, colStart, title, rows) => {
      const c1 = colStart;
      const c2 = colStart + 1;
      wsDash.mergeCells(startRow, c1, startRow, c2);
      const headerCell = wsDash.getCell(startRow, c1);
      headerCell.value = title;
      headerCell.font = whiteBoldFont;
      headerCell.fill = blueHeaderFill;
      headerCell.alignment = { horizontal: 'center', vertical: 'middle' };
      wsDash.getRow(startRow).height = 22;

      rows.forEach(([label, val], idx) => {
        const r = startRow + 1 + idx;
        const cellA = wsDash.getCell(r, c1);
        const cellB = wsDash.getCell(r, c2);
        cellA.value = label;
        cellB.value = val;
        cellA.font = { name: 'Arial', size: 10, bold: label.startsWith('Total') || label.startsWith('%') || label.includes('Conversion') };
        cellB.font = { name: 'Arial', size: 10, bold: true };
        cellB.alignment = { horizontal: 'center', vertical: 'middle' };
        cellA.border = thinBorder;
        cellB.border = thinBorder;
        if (label === 'Monthly Hiring Target (positions)') {
          cellB.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF2CC' } };
        }
      });
    };

    const monthIdx = MONTHS.indexOf(config.reportingMonth);
    const daysInMonth = monthIdx >= 0 ? new Date(config.reportingYear || 2026, monthIdx + 1, 0).getDate() : 30;

    addSection(4, 1, 'MONTH-TO-DATE HIRING STATUS', [
      ['Reporting Month', `${config.reportingMonth} ${config.reportingYear}`],
      ['Monthly Hiring Target (positions)', target],
      ['Closed So Far (Selected/Joined)', closedSoFar],
      ['Still Open', stillOpen],
      ['Days Left in Month', daysInMonth],
      ['% of Target Achieved', pctAchieved]
    ]);

    addSection(12, 1, 'INTERVIEW FUNNEL — MONTH TO DATE', [
      ['Total Calls Made', funnel.callsMade],
      ['New CVs Received', funnel.newCvsReceived],
      ['New CVs Screened/Called', funnel.newCvsScreened],
      ['R1 Interviews Done', funnel.r1Done],
      ['Cleared to R2', funnel.clearedToR2],
      ['R2 Interviews Done', funnel.r2Done],
      ['Cleared to R3', funnel.clearedToR3],
      ['R3 Interviews Done', funnel.r3Done],
      ['Finally Selected', funnel.finallySelected],
      ['R1 → R2 Conversion', r1ToR2Conv],
      ['R2 → R3 Conversion', r2ToR3Conv],
      ['R3 → Selection Conversion', r3ToSelConv]
    ]);

    addSection(12, 4, 'NEW CVs — SOURCE SPLIT (MTD)', [
      ['Naukri', funnel.naukri],
      ['LinkedIn', funnel.linkedin],
      ['Apna', funnel.apna],
      ['Referrals', funnel.referrals],
      ['Other', funnel.other],
      ['Total New CVs', totalSourceCvs]
    ]);

    addSection(23, 1, 'CANDIDATE PIPELINE — CURRENT STATUS', [
      ['In Pipeline (R1 Pending)', countStatus('In Pipeline (R1 Pending)')],
      ['R1 Cleared / R2 Pending', countStatus('R1 Cleared / R2 Pending')],
      ['R2 Cleared / Offer Pending', countStatus('R2 Cleared / Offer Pending')],
      ['Selected', selectedCount],
      ['Joined', joinedCount],
      ['Rejected', countStatus('Rejected')],
      ['Not Interested', countStatus('Not Interested')]
    ]);

    // Sheet 2: Daily Update Log
    const wsLog = wb.addWorksheet('Daily Update Log');
    wsLog.mergeCells('A1:Q1');
    wsLog.getCell('A1').value = 'DAILY TALENT UPDATE LOG';
    wsLog.getCell('A1').font = titleFont;
    wsLog.getCell('A1').fill = navyFill;
    wsLog.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
    wsLog.getRow(1).height = 26;

    wsLog.mergeCells('A2:Q2');
    wsLog.getCell('A2').value = 'Fill in ONE row per working day. This feeds the Dashboard automatically.';
    wsLog.getCell('A2').font = { name: 'Arial', size: 9, italic: true, color: { argb: 'FF555555' } };
    wsLog.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle' };

    wsLog.mergeCells('F3:J3');
    wsLog.getCell('F3').value = 'Source Split — New CVs';
    wsLog.getCell('F3').font = whiteBoldFont;
    wsLog.getCell('F3').fill = blueHeaderFill;
    wsLog.getCell('F3').alignment = { horizontal: 'center', vertical: 'middle' };

    const logHeaders = [
      'Date', 'Submitted By', 'Calls Made', 'New CVs Received', 'New CVs Screened/Call',
      'Src: Naukri', 'Src: LinkedIn', 'Src: Apna', 'Src: Referrals', 'Src: Other',
      'R1 Done', 'Cleared to R2', 'R2 Done', 'Cleared to R3', 'R3 Done', 'Finally Selected', 'Remarks'
    ];
    const logHeaderRow = wsLog.getRow(4);
    logHeaders.forEach((h, i) => {
      const cell = logHeaderRow.getCell(i + 1);
      cell.value = h;
      cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = navyFill;
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = thinBorder;
    });
    logHeaderRow.height = 28;

    const logWidths = [13, 18, 12, 14, 16, 11, 12, 11, 13, 11, 11, 13, 11, 13, 11, 14, 32];
    logWidths.forEach((w, i) => { wsLog.getColumn(i + 1).width = w; });

    dailyLogs.forEach((l, idx) => {
      const r = wsLog.getRow(5 + idx);
      const vals = [
        formatDisplayDate(l.date), l.submittedBy || '',
        toSafeNumber(l.callsMade), toSafeNumber(l.newCvsReceived), toSafeNumber(l.newCvsScreened),
        toSafeNumber(l.srcNaukri), toSafeNumber(l.srcLinkedin), toSafeNumber(l.srcApna),
        toSafeNumber(l.srcReferrals), toSafeNumber(l.srcOther),
        toSafeNumber(l.r1Done), toSafeNumber(l.clearedToR2), toSafeNumber(l.r2Done),
        toSafeNumber(l.clearedToR3), toSafeNumber(l.r3Done), toSafeNumber(l.finallySelected), l.remarks || ''
      ];
      vals.forEach((v, ci) => {
        const cell = r.getCell(ci + 1);
        cell.value = v;
        cell.font = { name: 'Arial', size: 10 };
        cell.border = thinBorder;
        cell.alignment = { horizontal: ci === 1 || ci === 16 ? 'left' : 'center', vertical: 'middle' };
      });
      r.height = 20;
    });

    // Sheet 3: Candidate Tracker
    const wsCand = wb.addWorksheet('Candidate Tracker');
    wsCand.mergeCells('A1:M1');
    wsCand.getCell('A1').value = 'CANDIDATE-WISE INTERVIEW TRACKER';
    wsCand.getCell('A1').font = titleFont;
    wsCand.getCell('A1').fill = navyFill;
    wsCand.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
    wsCand.getRow(1).height = 26;

    wsCand.mergeCells('A2:M2');
    wsCand.getCell('A2').value = "One row per candidate. 'Final Status' drives the Dashboard pipeline counts — use the exact dropdown values.";
    wsCand.getCell('A2').font = { name: 'Arial', size: 9, italic: true, color: { argb: 'FF555555' } };
    wsCand.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle' };

    const candHeaders = [
      'S.No', 'Candidate Name', 'Position Applied For', 'Source', 'CV Received Date',
      'R1 Interview Date', 'R1 Status', 'R2 Interview Date', 'R2 Status',
      'Final Status', 'Offer/Joining Date', 'Recruiter', 'Remarks'
    ];
    const candHeaderRow = wsCand.getRow(3);
    candHeaders.forEach((h, i) => {
      const cell = candHeaderRow.getCell(i + 1);
      cell.value = h;
      cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = navyFill;
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = thinBorder;
    });
    candHeaderRow.height = 26;

    const candWidths = [7, 24, 22, 16, 15, 15, 13, 15, 13, 24, 16, 18, 30];
    candWidths.forEach((w, i) => { wsCand.getColumn(i + 1).width = w; });

    candidateEntries.forEach((c, idx) => {
      const r = wsCand.getRow(4 + idx);
      const vals = [
        idx + 1,
        c.candidateName || '',
        c.positionAppliedFor || '',
        c.source || '',
        formatDisplayDate(c.cvReceivedDate),
        formatDisplayDate(c.r1InterviewDate),
        c.r1Status || '',
        formatDisplayDate(c.r2InterviewDate),
        c.r2Status || '',
        c.finalStatus || '',
        formatDisplayDate(c.offerJoiningDate),
        c.recruiter || '',
        c.remarks || ''
      ];
      vals.forEach((v, ci) => {
        const cell = r.getCell(ci + 1);
        cell.value = v;
        cell.font = { name: 'Arial', size: 10 };
        cell.border = thinBorder;
        if (idx % 2 === 1) cell.fill = lightGrayFill;
        cell.alignment = { horizontal: [1, 2, 12].includes(ci) ? 'left' : 'center', vertical: 'middle' };
      });
      r.height = 20;
    });

    const buffer = await wb.xlsx.writeBuffer();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="Interview_Tracker_${config.reportingMonth}_${config.reportingYear}.xlsx"`
    );
    return res.send(buffer);
  } catch (err) {
    console.error('Error exporting interview tracker Excel:', err);
    return res.status(500).json({ error: 'Failed to export Interview Tracker Excel' });
  }
}

// POST /api/interview-tracker/cv/upload
export async function uploadCandidateCv(req, res) {
  try {
    let buffer = null;
    let fileName = '';
    let mimeType = '';
    let candidateName = '';
    let candidateId = '';
    let logId = '';
    let itemId = '';
    let trackerId = '';

    if (Buffer.isBuffer(req.body)) {
      buffer = req.body;
      const decodeHeader = (val) => {
        if (!val) return '';
        try {
          return decodeURIComponent(String(val));
        } catch {
          return String(val);
        }
      };
      fileName = decodeHeader(req.headers['x-file-name']) || 'candidate_cv.pdf';
      mimeType = decodeHeader(req.headers['x-mime-type']) || String(req.headers['content-type'] || '');
      candidateName = decodeHeader(req.headers['x-candidate-name']);
      candidateId = decodeHeader(req.headers['x-candidate-id']);
      logId = decodeHeader(req.headers['x-log-id']);
      itemId = decodeHeader(req.headers['x-item-id']);
      trackerId = decodeHeader(req.headers['x-tracker-id']);
    } else if (req.body && typeof req.body === 'object') {
      const body = req.body;
      fileName = String(body.fileName || 'candidate_cv.pdf').trim();
      mimeType = String(body.mimeType || '').trim();
      candidateName = String(body.candidateName || '').trim();
      candidateId = String(body.candidateId || '').trim();
      logId = String(body.logId || '').trim();
      itemId = String(body.itemId || '').trim();
      trackerId = String(body.trackerId || '').trim();

      const dataUrl = String(body.dataUrl || '');
      if (dataUrl.includes(',')) {
        const [header, b64] = dataUrl.split(',');
        const headerMime = header?.match(/data:([^;]+);base64/i)?.[1];
        if (!mimeType && headerMime) mimeType = headerMime;
        buffer = Buffer.from(b64 || '', 'base64');
      } else if (body.base64) {
        buffer = Buffer.from(String(body.base64), 'base64');
      }
    }

    if (!buffer || buffer.length === 0) {
      return res.status(400).json({ error: 'Uploaded CV file is empty or invalid.' });
    }
    if (buffer.length > 14 * 1024 * 1024) {
      return res.status(413).json({ error: 'CV file exceeds 14 MB limit.' });
    }

    const safeFileName = String(fileName || 'candidate_cv.pdf').trim();
    const resolvedMime = inferCvMimeType(safeFileName, mimeType);
    const cvId = `cv-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const resumeUrl = `/api/interview-tracker/cv/${cvId}`;

    const cvPayload = {
      id: cvId,
      candidateName,
      candidateId,
      logId,
      itemId,
      trackerId,
      fileName: safeFileName,
      mimeType: resolvedMime,
      size: buffer.length,
      data: buffer
    };

    // Store in memory fallback map (keep capped at 50 entries)
    inMemoryCvStore.set(cvId, cvPayload);
    if (inMemoryCvStore.size > 50) {
      const oldestKey = inMemoryCvStore.keys().next().value;
      if (oldestKey) inMemoryCvStore.delete(oldestKey);
    }

    await ensureDBConnected();
    const dbReady = getMongoConnectionStatus();
    if (dbReady) {
      await TrackerResume.findOneAndUpdate(
        { id: cvId },
        { $set: cvPayload },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
    }

    let updatedLogEntry = null;
    let updatedCandEntry = null;

    // Atomically link CV to DailyUpdateLog.shortlistedCandidates if requested
    if (logId && itemId) {
      let row = dbReady ? await DailyUpdateLog.findOne({ id: logId }).lean() : null;
      if (!row) {
        row = inMemoryDailyLogs.find((l) => l.id === logId) || null;
      }

      if (row) {
        const list = Array.isArray(row.shortlistedCandidates) ? row.shortlistedCandidates : [];
        let oldCvId = '';
        let found = false;
        const nextList = list.map((s) => {
          if (s.id === itemId) {
            found = true;
            oldCvId = s.resumeCvId || '';
            return {
              ...s,
              resumeCvId: cvId,
              resumeUrl,
              resumeFileName: safeFileName,
              resumeFileData: ''
            };
          }
          return s;
        });

        if (found) {
          const sanitizedList = sanitizeShortlistedList(nextList);
          const nextFinallySelected = Math.max(toSafeNumber(row.finallySelected), sanitizedList.length);

          if (dbReady) {
            updatedLogEntry = await DailyUpdateLog.findOneAndUpdate(
              { id: logId },
              { $set: { shortlistedCandidates: sanitizedList, finallySelected: nextFinallySelected } },
              { new: true }
            ).lean();
            if (oldCvId && oldCvId !== cvId) {
              TrackerResume.deleteOne({ id: oldCvId }).catch(() => {});
            }
          }

          if (!updatedLogEntry) {
            updatedLogEntry = {
              ...row,
              shortlistedCandidates: sanitizedList,
              finallySelected: nextFinallySelected
            };
          }

          inMemoryDailyLogs = inMemoryDailyLogs.map((l) => (l.id === logId ? updatedLogEntry : l));
          broadcastTrackerUpdated({ scope: 'dailyLogs', entry: updatedLogEntry });
        }
      }
    }

    // Atomically link CV to CandidateTrackerEntry if requested
    if (trackerId) {
      let existingCand = dbReady ? await CandidateTrackerEntry.findOne({ id: trackerId }).lean() : null;
      if (!existingCand) {
        existingCand = inMemoryCandidateEntries.find((c) => c.id === trackerId) || null;
      }
      const oldCvId = existingCand?.resumeCvId || '';

      if (dbReady && existingCand) {
        updatedCandEntry = await CandidateTrackerEntry.findOneAndUpdate(
          { id: trackerId },
          {
            $set: {
              resumeCvId: cvId,
              resumeUrl,
              resumeFileName: safeFileName,
              resumeFileData: ''
            }
          },
          { new: true }
        ).lean();
        if (oldCvId && oldCvId !== cvId) {
          TrackerResume.deleteOne({ id: oldCvId }).catch(() => {});
        }
      }

      if (!updatedCandEntry && existingCand) {
        updatedCandEntry = {
          ...existingCand,
          resumeCvId: cvId,
          resumeUrl,
          resumeFileName: safeFileName,
          resumeFileData: ''
        };
      }

      if (updatedCandEntry) {
        inMemoryCandidateEntries = inMemoryCandidateEntries.map((c) =>
          c.id === trackerId ? updatedCandEntry : c
        );
        broadcastTrackerUpdated({ scope: 'candidateEntries', entry: updatedCandEntry });
      }
    }

    return res.status(201).json({
      success: true,
      cvId,
      fileName: safeFileName,
      mimeType: resolvedMime,
      size: buffer.length,
      resumeUrl,
      dailyLogEntry: updatedLogEntry,
      candidateEntry: updatedCandEntry
    });
  } catch (err) {
    console.error('Error uploading candidate CV:', err);
    return res.status(500).json({ error: err?.message || 'Failed to upload candidate CV' });
  }
}

// GET /api/interview-tracker/cv/:cvId
export async function getCandidateCv(req, res) {
  try {
    const { cvId } = req.params;
    const isDownload = req.query.download === '1' || req.query.download === 'true';

    let fileName = 'candidate_cv.pdf';
    let mimeType = 'application/pdf';
    let buffer = null;

    await ensureDBConnected();
    if (getMongoConnectionStatus()) {
      const doc = await TrackerResume.findOne({ id: cvId }).lean();
      if (doc && doc.data) {
        fileName = doc.fileName || fileName;
        mimeType = inferCvMimeType(fileName, doc.mimeType);
        buffer = Buffer.isBuffer(doc.data)
          ? doc.data
          : Buffer.from(doc.data.buffer || doc.data);
      }
    }

    if (!buffer) {
      const mem = inMemoryCvStore.get(cvId);
      if (mem && mem.data) {
        fileName = mem.fileName || fileName;
        mimeType = inferCvMimeType(fileName, mem.mimeType);
        buffer = mem.data;
      }
    }

    // Legacy inline DataURL fallback if cvId matches an item/entry id
    if (!buffer && getMongoConnectionStatus()) {
      const logDoc = await DailyUpdateLog.findOne({
        $or: [{ 'shortlistedCandidates.resumeCvId': cvId }, { 'shortlistedCandidates.id': cvId }]
      }).lean();
      const matched = logDoc?.shortlistedCandidates?.find(
        (s) => s.resumeCvId === cvId || s.id === cvId
      );
      if (matched?.resumeFileData?.includes(',')) {
        const [hdr, b64] = matched.resumeFileData.split(',');
        fileName = matched.resumeFileName || fileName;
        const hdrMime = hdr?.match(/data:([^;]+);base64/i)?.[1];
        mimeType = inferCvMimeType(fileName, hdrMime);
        buffer = Buffer.from(b64 || '', 'base64');
      }
    }

    if (!buffer || buffer.length === 0) {
      return res.status(404).json({ error: 'CV file not found' });
    }

    const safeDownloadName = String(fileName || 'candidate_cv.pdf').replace(/["\r\n]/g, '_');
    res.setHeader('Content-Type', mimeType);
    res.setHeader(
      'Content-Disposition',
      `${isDownload ? 'attachment' : 'inline'}; filename="${safeDownloadName}"`
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');
    return res.send(buffer);
  } catch (err) {
    console.error('Error fetching candidate CV:', err);
    return res.status(500).json({ error: 'Failed to load CV file' });
  }
}

// POST /api/interview-tracker/photo/upload
export async function uploadCandidatePhoto(req, res) {
  try {
    let buffer = null;
    let fileName = '';
    let mimeType = '';
    let candidateName = '';
    let candidateId = '';
    let logId = '';
    let itemId = '';
    let trackerId = '';

    if (Buffer.isBuffer(req.body)) {
      buffer = req.body;
      const decodeHeader = (val) => {
        if (!val) return '';
        try {
          return decodeURIComponent(String(val));
        } catch {
          return String(val);
        }
      };
      fileName = decodeHeader(req.headers['x-file-name']) || 'passport_photo.jpg';
      mimeType = decodeHeader(req.headers['x-mime-type']) || String(req.headers['content-type'] || '');
      candidateName = decodeHeader(req.headers['x-candidate-name']);
      candidateId = decodeHeader(req.headers['x-candidate-id']);
      logId = decodeHeader(req.headers['x-log-id']);
      itemId = decodeHeader(req.headers['x-item-id']);
      trackerId = decodeHeader(req.headers['x-tracker-id']);
    } else if (req.body && typeof req.body === 'object') {
      const body = req.body;
      fileName = String(body.fileName || 'passport_photo.jpg').trim();
      mimeType = String(body.mimeType || '').trim();
      candidateName = String(body.candidateName || '').trim();
      candidateId = String(body.candidateId || '').trim();
      logId = String(body.logId || '').trim();
      itemId = String(body.itemId || '').trim();
      trackerId = String(body.trackerId || '').trim();

      const dataUrl = String(body.dataUrl || '');
      if (dataUrl.includes(',')) {
        const [header, b64] = dataUrl.split(',');
        const headerMime = header?.match(/data:([^;]+);base64/i)?.[1];
        if (!mimeType && headerMime) mimeType = headerMime;
        buffer = Buffer.from(b64 || '', 'base64');
      } else if (body.base64) {
        buffer = Buffer.from(String(body.base64), 'base64');
      }
    }

    if (!buffer || buffer.length === 0) {
      return res.status(400).json({ error: 'Uploaded photo file is empty or invalid.' });
    }
    if (buffer.length > 6 * 1024 * 1024) {
      return res.status(413).json({ error: 'Passport photo exceeds 6 MB limit.' });
    }

    const safeFileName = String(fileName || 'passport_photo.jpg').trim();
    const resolvedMime = inferCvMimeType(safeFileName, mimeType);
    if (!resolvedMime.startsWith('image/')) {
      return res.status(400).json({ error: 'Please upload an image file (JPG, PNG, or WEBP).' });
    }

    const photoId = `photo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const photoUrl = `/api/interview-tracker/photo/${photoId}`;

    const photoPayload = {
      id: photoId,
      candidateName,
      candidateId,
      logId,
      itemId,
      trackerId,
      fileName: safeFileName,
      mimeType: resolvedMime,
      size: buffer.length,
      data: buffer
    };

    inMemoryCvStore.set(photoId, photoPayload);
    if (inMemoryCvStore.size > 50) {
      const oldestKey = inMemoryCvStore.keys().next().value;
      if (oldestKey) inMemoryCvStore.delete(oldestKey);
    }

    await ensureDBConnected();
    const dbReady = getMongoConnectionStatus();
    if (dbReady) {
      await TrackerResume.findOneAndUpdate(
        { id: photoId },
        { $set: photoPayload },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
    }

    let updatedLogEntry = null;
    let updatedCandEntry = null;

    if (logId && itemId) {
      let row = dbReady ? await DailyUpdateLog.findOne({ id: logId }).lean() : null;
      if (!row) {
        row = inMemoryDailyLogs.find((l) => l.id === logId) || null;
      }

      if (row) {
        const list = Array.isArray(row.shortlistedCandidates) ? row.shortlistedCandidates : [];
        let oldPhotoId = '';
        let found = false;
        const nextList = list.map((s) => {
          if (s.id === itemId) {
            found = true;
            oldPhotoId = s.photoId || '';
            return {
              ...s,
              photoId,
              photoUrl,
              photoFileName: safeFileName,
              photoData: ''
            };
          }
          return s;
        });

        if (found) {
          const sanitizedList = sanitizeShortlistedList(nextList);
          const nextFinallySelected = Math.max(toSafeNumber(row.finallySelected), sanitizedList.length);

          if (dbReady) {
            updatedLogEntry = await DailyUpdateLog.findOneAndUpdate(
              { id: logId },
              { $set: { shortlistedCandidates: sanitizedList, finallySelected: nextFinallySelected } },
              { new: true }
            ).lean();
            if (oldPhotoId && oldPhotoId !== photoId) {
              TrackerResume.deleteOne({ id: oldPhotoId }).catch(() => {});
            }
          }

          if (!updatedLogEntry) {
            updatedLogEntry = {
              ...row,
              shortlistedCandidates: sanitizedList,
              finallySelected: nextFinallySelected
            };
          }

          inMemoryDailyLogs = inMemoryDailyLogs.map((l) => (l.id === logId ? updatedLogEntry : l));
          broadcastTrackerUpdated({ scope: 'dailyLogs', entry: updatedLogEntry });
        }
      }
    }

    if (trackerId) {
      let existingCand = dbReady ? await CandidateTrackerEntry.findOne({ id: trackerId }).lean() : null;
      if (!existingCand) {
        existingCand = inMemoryCandidateEntries.find((c) => c.id === trackerId) || null;
      }
      const oldPhotoId = existingCand?.photoId || '';

      if (dbReady && existingCand) {
        updatedCandEntry = await CandidateTrackerEntry.findOneAndUpdate(
          { id: trackerId },
          {
            $set: {
              photoId,
              photoUrl,
              photoFileName: safeFileName,
              photoData: ''
            }
          },
          { new: true }
        ).lean();
        if (oldPhotoId && oldPhotoId !== photoId) {
          TrackerResume.deleteOne({ id: oldPhotoId }).catch(() => {});
        }
      }

      if (!updatedCandEntry && existingCand) {
        updatedCandEntry = {
          ...existingCand,
          photoId,
          photoUrl,
          photoFileName: safeFileName,
          photoData: ''
        };
      }

      if (updatedCandEntry) {
        inMemoryCandidateEntries = inMemoryCandidateEntries.map((c) =>
          c.id === trackerId ? updatedCandEntry : c
        );
        broadcastTrackerUpdated({ scope: 'candidateEntries', entry: updatedCandEntry });
      }
    }

    return res.status(201).json({
      success: true,
      photoId,
      fileName: safeFileName,
      mimeType: resolvedMime,
      size: buffer.length,
      photoUrl,
      dailyLogEntry: updatedLogEntry,
      candidateEntry: updatedCandEntry
    });
  } catch (err) {
    console.error('Error uploading candidate photo:', err);
    return res.status(500).json({ error: err?.message || 'Failed to upload passport photo' });
  }
}
