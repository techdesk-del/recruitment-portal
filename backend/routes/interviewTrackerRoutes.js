import express, { Router } from 'express';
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
  exportInterviewTrackerExcel,
  uploadCandidateCv,
  uploadCandidatePhoto,
  getCandidateCv
} from '../controllers/interviewTrackerController.js';

const router = Router();

const rawCvParser = express.raw({
  type: [
    'application/octet-stream',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/*'
  ],
  limit: '15mb'
});

router.get('/', getInterviewTracker);
router.patch('/config', updateTrackerConfig);

router.post('/cv/upload', rawCvParser, uploadCandidateCv);
router.post('/photo/upload', rawCvParser, uploadCandidatePhoto);
router.get('/cv/:cvId', getCandidateCv);
router.get('/photo/:cvId', getCandidateCv);

router.post('/daily-logs', createDailyLog);
router.patch('/daily-logs/:id', updateDailyLog);
router.delete('/daily-logs/:id', deleteDailyLog);

router.post('/candidates', createCandidateTrackerEntry);
router.patch('/candidates/:id', updateCandidateTrackerEntry);
router.delete('/candidates/:id', deleteCandidateTrackerEntry);
router.post('/candidates/sync-from-ats', syncCandidatesFromAts);

router.get('/export/excel', exportInterviewTrackerExcel);

export default router;
