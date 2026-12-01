import mongoose from 'mongoose';

const TrackerConfigSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true, default: 'default' },
  reportingMonth: { type: String, default: 'November' },
  reportingYear: { type: Number, default: 2026 },
  monthlyHiringTarget: { type: Number, default: 10, min: 0 }
}, {
  timestamps: true
});

const DailyUpdateLogSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true, index: true },
  date: { type: String, required: true }, // YYYY-MM-DD
  submittedBy: { type: String, default: '' },
  callsMade: { type: Number, default: 0, min: 0 },
  newCvsReceived: { type: Number, default: 0, min: 0 },
  newCvsScreened: { type: Number, default: 0, min: 0 },
  srcNaukri: { type: Number, default: 0, min: 0 },
  srcLinkedin: { type: Number, default: 0, min: 0 },
  srcApna: { type: Number, default: 0, min: 0 },
  srcReferrals: { type: Number, default: 0, min: 0 },
  srcOther: { type: Number, default: 0, min: 0 },
  r1Done: { type: Number, default: 0, min: 0 },
  clearedToR2: { type: Number, default: 0, min: 0 },
  r2Done: { type: Number, default: 0, min: 0 },
  finallySelected: { type: Number, default: 0, min: 0 },
  remarks: { type: String, default: '' }
}, {
  timestamps: true,
  strict: false
});

DailyUpdateLogSchema.index({ date: 1, createdAt: 1 });

const CandidateTrackerEntrySchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true, index: true },
  candidateId: { type: String, default: '' },
  sNo: { type: Number, default: 0 },
  candidateName: { type: String, required: true, trim: true },
  positionAppliedFor: { type: String, default: '', trim: true },
  source: { type: String, default: 'Naukri' },
  cvReceivedDate: { type: String, default: '' },
  r1InterviewDate: { type: String, default: '' },
  r1Status: { type: String, default: '' },
  r2InterviewDate: { type: String, default: '' },
  r2Status: { type: String, default: '' },
  finalStatus: { type: String, default: '' },
  offerJoiningDate: { type: String, default: '' },
  recruiter: { type: String, default: '' },
  remarks: { type: String, default: '' }
}, {
  timestamps: true,
  strict: false
});

CandidateTrackerEntrySchema.index({ sNo: 1, createdAt: 1 });

export const TrackerConfig =
  mongoose.models.TrackerConfig || mongoose.model('TrackerConfig', TrackerConfigSchema);

export const DailyUpdateLog =
  mongoose.models.DailyUpdateLog || mongoose.model('DailyUpdateLog', DailyUpdateLogSchema);

export const CandidateTrackerEntry =
  mongoose.models.CandidateTrackerEntry || mongoose.model('CandidateTrackerEntry', CandidateTrackerEntrySchema);
