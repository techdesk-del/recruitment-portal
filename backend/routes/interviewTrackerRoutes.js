import { Router } from 'express';
import {
  getInterviewTracker,
  updateTrackerConfig,
  createDailyLog,
  updateDailyLog,
  deleteDailyLog,
  createCandidateTrackerEntry,
  updateCandidateTrackerEntry,
  deleteCandidateTrackerEntry,
  syncCandidatesFromAts,
  exportInterviewTrackerExcel
} from '../controllers/interviewTrackerController.js';

const router = Router();

router.get('/', getInterviewTracker);
router.patch('/config', updateTrackerConfig);

router.post('/daily-logs', createDailyLog);
router.patch('/daily-logs/:id', updateDailyLog);
router.delete('/daily-logs/:id', deleteDailyLog);

router.post('/candidates', createCandidateTrackerEntry);
router.patch('/candidates/:id', updateCandidateTrackerEntry);
router.delete('/candidates/:id', deleteCandidateTrackerEntry);
router.post('/candidates/sync-from-ats', syncCandidatesFromAts);

router.get('/export/excel', exportInterviewTrackerExcel);

export default router;
