import mongoose from 'mongoose';

const DEFAULT_EVAL_GDOC_URL =
  'https://docs.google.com/document/d/1MilgzGLXLgY1nrxpwcMH5xBQvOaIA6Oi/edit?usp=sharing&ouid=116022720453662101644&rtpof=true&sd=true';

const TrackerConfigSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true, default: 'default' },
  reportingMonth: { type: String, default: 'November' },
  reportingYear: { type: Number, default: 2026 },
  monthlyHiringTarget: { type: Number, default: 10, min: 0 },
  evaluationFormGdriveUrl: { type: String, default: DEFAULT_EVAL_GDOC_URL }
}, {
  timestamps: true
});

const ShortlistedCandidateItemSchema = new mongoose.Schema({
  id: { type: String, required: true },
  candidateId: { type: String, default: '' },
  name: { type: String, required: true, trim: true },
  position: { type: String, default: '' },
  phone: { type: String, default: '' },
  email: { type: String, default: '' },
  cvGdriveUrl: { type: String, default: '' },
  resumeCvId: { type: String, default: '' },
  resumeUrl: { type: String, default: '' },
  resumeFileName: { type: String, default: '' },
  resumeFileData: { type: String, default: '' },
  photoId: { type: String, default: '' },
  photoUrl: { type: String, default: '' },
  photoFileName: { type: String, default: '' },
  photoData: { type: String, default: '' },
  decisionStatus: { type: String, enum: ['', 'Selected', 'Rejected'], default: '' },
  evaluationGdriveUrl: { type: String, default: '' },
  evaluationFormData: { type: mongoose.Schema.Types.Mixed, default: undefined }
}, { _id: false, strict: false });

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
  clearedToR3: { type: Number, default: 0, min: 0 },
  r3Done: { type: Number, default: 0, min: 0 },
  finallySelected: { type: Number, default: 0, min: 0 },
  shortlistedCandidates: [ShortlistedCandidateItemSchema],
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
  remarks: { type: String, default: '' },
  resumeCvId: { type: String, default: '' },
  resumeUrl: { type: String, default: '' },
  resumeFileName: { type: String, default: '' },
  resumeFileData: { type: String, default: '' },
  photoId: { type: String, default: '' },
  photoUrl: { type: String, default: '' },
  photoFileName: { type: String, default: '' },
  photoData: { type: String, default: '' },
  hiddenFromShortlist: { type: Boolean, default: false }
}, {
  timestamps: true,
  strict: false
});

CandidateTrackerEntrySchema.index({ sNo: 1, createdAt: 1 });

const TrackerResumeSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true, index: true },
  candidateName: { type: String, default: '' },
  candidateId: { type: String, default: '' },
  logId: { type: String, default: '' },
  itemId: { type: String, default: '' },
  trackerId: { type: String, default: '' },
  fileName: { type: String, required: true },
  mimeType: { type: String, default: 'application/pdf' },
  size: { type: Number, default: 0 },
  data: { type: Buffer, required: true }
}, {
  timestamps: true
});

export const TrackerConfig =
  mongoose.models.TrackerConfig || mongoose.model('TrackerConfig', TrackerConfigSchema);

export const DailyUpdateLog =
  mongoose.models.DailyUpdateLog || mongoose.model('DailyUpdateLog', DailyUpdateLogSchema);

export const CandidateTrackerEntry =
  mongoose.models.CandidateTrackerEntry || mongoose.model('CandidateTrackerEntry', CandidateTrackerEntrySchema);

export const TrackerResume =
  mongoose.models.TrackerResume || mongoose.model('TrackerResume', TrackerResumeSchema);
