import React, { useState, useMemo } from 'react';
import {
  X,
  Save,
  Download,
  CheckCircle2,
  FileSpreadsheet
} from 'lucide-react';
import {
  Candidate,
  TrackerEvalCriterion,
  TrackerEvaluationFormData
} from '../../types';
import { UrbanGaonLogo } from '../common/UrbanGaonLogo';
import { generateEvaluationFormPdf } from '../../utils/evaluationFormPdfGenerator';

interface TrackerEvaluationFormModalProps {
  candidateName: string;
  position?: string;
  phone?: string;
  email?: string;
  initialData?: TrackerEvaluationFormData;
  atsCandidate?: Candidate;
  onSave: (data: TrackerEvaluationFormData) => Promise<void> | void;
  onClose: () => void;
}

type CriterionKey =
  | 'coreValues'
  | 'personality'
  | 'communication'
  | 'adaptability'
  | 'technical'
  | 'overallImpression';

type ReviewerKey = 'rp' | 'yt' | 'sy' | 'ss';

const CRITERIA_SECTIONS: Array<{
  num: number;
  key: CriterionKey;
  title: string;
  description: string;
  bullets?: string[];
}> = [
  {
    num: 1,
    key: 'coreValues',
    title: 'Core Values/ Culture fit',
    description:
      "The candidate's responses demonstrated a strong alignment with the company's core values.",
    bullets: [
      'Believe in Delight (wow)',
      'Spread smile',
      'Act Right',
      'Act Green',
      'Keep it simple'
    ]
  },
  {
    num: 2,
    key: 'personality',
    title: 'Personality Development',
    description:
      'Personality, Grooming, Attitude, Attire, and time management skills.'
  },
  {
    num: 3,
    key: 'communication',
    title: 'Communication Skills',
    description:
      'How were the candidate’s communication skills during the interview? - Interpersonal Skills/Verbal/Passive Listening skills.'
  },
  {
    num: 4,
    key: 'adaptability',
    title: 'Adaptability and Receptiveness to Feedback',
    description:
      'How did the candidate demonstrate their ability to adapt or improve based on new information or guidance? (Coachable/ Self-motivated/ Trainable/ Receptive)'
  },
  {
    num: 5,
    key: 'technical',
    title: 'Technical Qualifications/Experience',
    description:
      'Does the candidate possess the technical expertise, industry insights, and company-specific knowledge essential for this role?'
  },
  {
    num: 6,
    key: 'overallImpression',
    title: 'Overall Impression and Recommendation',
    description:
      'Summary of your perceptions of the candidate’s strengths/weaknesses. Final comments and recommendations for proceeding with the candidate.'
  }
];

const REVIEWERS: Array<{ key: ReviewerKey; label: string }> = [
  { key: 'rp', label: 'RP' },
  { key: 'yt', label: 'YT' },
  { key: 'sy', label: 'SY' },
  { key: 'ss', label: 'SS' }
];

const RATINGS = [5, 4, 3, 2, 1];

export const TrackerEvaluationFormModal: React.FC<TrackerEvaluationFormModalProps> = ({
  candidateName,
  position = '',
  phone = '',
  email = '',
  initialData,
  atsCandidate,
  onSave,
  onClose
}) => {
  const [form, setForm] = useState<TrackerEvaluationFormData>(() => {
    const detailed = atsCandidate?.scorecard?.detailed;
    const mapCrit = (
      saved?: Partial<TrackerEvalCriterion>,
      legacy?: { rp?: number; yt?: number; ss?: number; comments?: string }
    ): TrackerEvalCriterion => ({
      rp: saved?.rp ?? legacy?.rp ?? 0,
      yt: saved?.yt ?? legacy?.yt ?? 0,
      sy: saved?.sy ?? 0,
      ss: saved?.ss ?? legacy?.ss ?? 0,
      comments: saved?.comments ?? legacy?.comments ?? ''
    });

    return {
      candidateName: initialData?.candidateName || candidateName || atsCandidate?.name || '',
      conductedBy: initialData?.conductedBy || detailed?.conductedBy || 'Satyaveer Singh',
      interviewDate: initialData?.interviewDate || detailed?.interviewDate || new Date().toISOString().slice(0, 10),
      interviewStartTime: initialData?.interviewStartTime || detailed?.interviewStartTime || '',
      contactNumber: initialData?.contactNumber || phone || atsCandidate?.phone || '',
      emailId: initialData?.emailId || email || atsCandidate?.email || '',
      positionAppliedFor: initialData?.positionAppliedFor || position || atsCandidate?.jobAppliedFor || '',
      noticePeriod: initialData?.noticePeriod || atsCandidate?.noticePeriod || '',
      currentSalary: initialData?.currentSalary || detailed?.currentSalary || atsCandidate?.currentSalary || '',
      expectedSalary: initialData?.expectedSalary || detailed?.expectedSalary || atsCandidate?.expectedSalary || '',
      coreValues: mapCrit(initialData?.coreValues, detailed?.coreValues),
      personality: mapCrit(initialData?.personality, detailed?.personality),
      communication: mapCrit(initialData?.communication, detailed?.communication),
      adaptability: mapCrit(initialData?.adaptability, detailed?.adaptability),
      technical: mapCrit(initialData?.technical, detailed?.technical),
      overallImpression: mapCrit(initialData?.overallImpression, detailed?.overallImpression),
      positives: initialData?.positives || detailed?.positives || ['', '', ''],
      negatives: initialData?.negatives || detailed?.negatives || ['', '', ''],
      overallRecommendation: initialData?.overallRecommendation || detailed?.overallRecommendation || 'hire',
      finalComments: initialData?.finalComments || detailed?.finalComments || '',
      selectedResult: initialData?.selectedResult || '',
      dateOfJoining: initialData?.dateOfJoining || '',
      offeredCtc: initialData?.offeredCtc || '',
      finalHrResult: initialData?.finalHrResult || '',
      directorApproval: initialData?.directorApproval || '',
      directorSignature: initialData?.directorSignature || '',
      directorSignDate: initialData?.directorSignDate || ''
    };
  });

  const [isSaving, setIsSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);

  const scoreSummary = useMemo(() => {
    const keys: CriterionKey[] = [
      'coreValues',
      'personality',
      'communication',
      'adaptability',
      'technical',
      'overallImpression'
    ];
    let sum = 0;
    let count = 0;
    keys.forEach((k) => {
      REVIEWERS.forEach((r) => {
        const val = Number(form[k][r.key] || 0);
        if (val > 0) {
          sum += val;
          count += 1;
        }
      });
    });
    const avg = count > 0 ? (sum / count).toFixed(1) : '0.0';
    return { sum, count, avg };
  }, [form]);

  const setCriterionRating = (key: CriterionKey, reviewer: ReviewerKey, score: number) => {
    setForm((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        [reviewer]: prev[key][reviewer] === score ? 0 : score
      }
    }));
  };

  const setCriterionComment = (key: CriterionKey, comments: string) => {
    setForm((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        comments
      }
    }));
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await onSave({
        ...form,
        updatedAt: new Date().toISOString()
      });
      setSavedBanner(true);
      setTimeout(() => setSavedBanner(false), 2500);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDownloadPdf = () => {
    const dummyCandidate: Candidate = atsCandidate || {
      id: `eval-${Date.now()}`,
      name: form.candidateName || candidateName,
      email: form.emailId,
      phone: form.contactNumber,
      location: 'India',
      source: 'naukri',
      jobAppliedFor: form.positionAppliedFor,
      jobId: 'job-eval',
      department: 'Talent Acquisition',
      appliedDate: new Date().toISOString(),
      lastUpdatedDate: new Date().toISOString(),
      status: 'shortlisted',
      atsMatchScore: 90,
      rating: 4,
      experienceYears: 0,
      currentSalary: form.currentSalary,
      expectedSalary: form.expectedSalary,
      noticePeriod: form.noticePeriod,
      recruiterAssigned: form.conductedBy,
      tags: [],
      notes: '',
      resumeData: { summary: '', skills: [], experience: [], education: [] },
      activityHistory: []
    };

    const doc = generateEvaluationFormPdf(dummyCandidate, {
      conductedBy: form.conductedBy,
      interviewDate: form.interviewDate,
      interviewStartTime: form.interviewStartTime,
      department: form.positionAppliedFor || 'Talent Acquisition',
      currentSalary: form.currentSalary,
      expectedSalary: form.expectedSalary,
      coreValues: { rp: form.coreValues.rp, yt: form.coreValues.yt, ss: form.coreValues.ss, comments: form.coreValues.comments },
      personality: { rp: form.personality.rp, yt: form.personality.yt, ss: form.personality.ss, comments: form.personality.comments },
      communication: { rp: form.communication.rp, yt: form.communication.yt, ss: form.communication.ss, comments: form.communication.comments },
      adaptability: { rp: form.adaptability.rp, yt: form.adaptability.yt, ss: form.adaptability.ss, comments: form.adaptability.comments },
      technical: { rp: form.technical.rp, yt: form.technical.yt, ss: form.technical.ss, comments: form.technical.comments },
      overallImpression: { rp: form.overallImpression.rp, yt: form.overallImpression.yt, ss: form.overallImpression.ss, comments: form.overallImpression.comments },
      positives: form.positives,
      negatives: form.negatives,
      overallRecommendation: form.overallRecommendation,
      finalComments: `${form.finalComments}${form.selectedResult ? ` | Selected: ${form.selectedResult}` : ''}${form.offeredCtc ? ` | Offered CTC: ${form.offeredCtc}` : ''}${form.directorApproval ? ` | Director Approval: ${form.directorApproval}` : ''}`,
      evaluatedBy: form.conductedBy,
      evaluatedAt: new Date().toISOString()
    });
    doc.save(`${(form.candidateName || 'Candidate').replace(/\s+/g, '_')}_Evaluation_Form.pdf`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/70 backdrop-blur-xs">
      <div className="bg-white border border-slate-300 rounded-2xl w-full max-w-5xl max-h-[94vh] flex flex-col shadow-2xl overflow-hidden text-slate-900">
        {/* Top Action Bar */}
        <div className="bg-[#1e3a6d] text-white px-5 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center">
              <FileSpreadsheet size={16} />
            </div>
            <div>
              <h3 className="text-sm font-bold tracking-wide uppercase flex items-center gap-2">
                <span>Interview Evaluation Form</span>
                <span className="px-2 py-0.5 rounded-full bg-white/15 text-[11px] font-semibold">
                  Avg Score: {scoreSummary.avg} / 5
                </span>
              </h3>
              <p className="text-[11px] text-blue-100/90">
                {form.candidateName || candidateName} • All fields editable &amp; auto-synced
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-[#1e3a6d] hover:bg-blue-50 font-semibold text-xs transition cursor-pointer"
            >
              <Download size={13} />
              <span>Export PDF</span>
            </button>

            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs shadow-xs transition cursor-pointer disabled:opacity-60"
            >
              <Save size={13} />
              <span>{isSaving ? 'Saving...' : 'Save Evaluation'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
              title="Close Evaluation Form"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {savedBanner && (
          <div className="px-5 py-2 bg-emerald-50 border-b border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2 shrink-0">
            <CheckCircle2 size={14} className="text-emerald-600" />
            <span>Evaluation form saved and synced live to MongoDB Atlas!</span>
          </div>
        )}

        {/* Official Document Paper View (Matching Interview_Evaluation_Form_New.docx) */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-6 bg-slate-100">
          <div className="bg-white border border-slate-300 rounded-xl shadow-md p-5 sm:p-8 max-w-4xl mx-auto space-y-5 text-xs">
            {/* Document Header (Title Left + UrbanGaon Logo Right, matching DOCX header1.xml) */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b-2 border-slate-900 pb-3">
              <div>
                <h2 className="text-lg sm:text-xl font-black tracking-wide text-slate-900 uppercase">
                  INTERVIEW EVALUATION FORM
                </h2>
                <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                  Ref: 2025/HRD/EF/Version-1
                </p>
              </div>
              <div className="shrink-0">
                <UrbanGaonLogo size="md" showTagline={true} taglineText="a perfect balance" theme="light" />
              </div>
            </div>

            {/* Section 1: Candidate & Interview Details Grid */}
            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-slate-800 text-xs">
                <tbody>
                  <tr>
                    <td className="border border-slate-800 bg-slate-100/80 px-3 py-2 font-bold text-slate-900 w-[18%]">
                      Candidate Name:
                    </td>
                    <td className="border border-slate-800 p-1 w-[32%]">
                      <input
                        type="text"
                        value={form.candidateName}
                        onChange={(e) => setForm((p) => ({ ...p, candidateName: e.target.value }))}
                        className="w-full px-2 py-1 rounded bg-transparent hover:bg-blue-50/40 focus:bg-blue-50/70 focus:outline-none font-semibold text-slate-900"
                      />
                    </td>
                    <td className="border border-slate-800 bg-slate-100/80 px-3 py-2 font-bold text-slate-900 w-[19%]">
                      Conducted By:
                    </td>
                    <td className="border border-slate-800 p-1 w-[31%]">
                      <input
                        type="text"
                        value={form.conductedBy}
                        onChange={(e) => setForm((p) => ({ ...p, conductedBy: e.target.value }))}
                        className="w-full px-2 py-1 rounded bg-transparent hover:bg-blue-50/40 focus:bg-blue-50/70 focus:outline-none text-slate-800"
                      />
                    </td>
                  </tr>

                  <tr>
                    <td className="border border-slate-800 bg-slate-100/80 px-3 py-2 font-bold text-slate-900">
                      Interview Date:
                    </td>
                    <td className="border border-slate-800 p-1">
                      <input
                        type="date"
                        value={form.interviewDate}
                        onChange={(e) => setForm((p) => ({ ...p, interviewDate: e.target.value }))}
                        className="w-full px-2 py-1 rounded bg-transparent hover:bg-blue-50/40 focus:bg-blue-50/70 focus:outline-none text-slate-800"
                      />
                    </td>
                    <td className="border border-slate-800 bg-slate-100/80 px-3 py-2 font-bold text-slate-900">
                      Interview Start Time:
                    </td>
                    <td className="border border-slate-800 p-1">
                      <input
                        type="text"
                        placeholder="e.g. 11:30 AM"
                        value={form.interviewStartTime}
                        onChange={(e) => setForm((p) => ({ ...p, interviewStartTime: e.target.value }))}
                        className="w-full px-2 py-1 rounded bg-transparent hover:bg-blue-50/40 focus:bg-blue-50/70 focus:outline-none text-slate-800"
                      />
                    </td>
                  </tr>

                  <tr>
                    <td className="border border-slate-800 bg-slate-100/80 px-3 py-2 font-bold text-slate-900">
                      Contact Number:
                    </td>
                    <td className="border border-slate-800 p-1">
                      <input
                        type="text"
                        value={form.contactNumber}
                        onChange={(e) => setForm((p) => ({ ...p, contactNumber: e.target.value }))}
                        className="w-full px-2 py-1 rounded bg-transparent hover:bg-blue-50/40 focus:bg-blue-50/70 focus:outline-none text-slate-800"
                      />
                    </td>
                    <td className="border border-slate-800 bg-slate-100/80 px-3 py-2 font-bold text-slate-900">
                      Email id:
                    </td>
                    <td className="border border-slate-800 p-1">
                      <input
                        type="email"
                        value={form.emailId}
                        onChange={(e) => setForm((p) => ({ ...p, emailId: e.target.value }))}
                        className="w-full px-2 py-1 rounded bg-transparent hover:bg-blue-50/40 focus:bg-blue-50/70 focus:outline-none text-slate-800"
                      />
                    </td>
                  </tr>

                  <tr>
                    <td className="border border-slate-800 bg-slate-100/80 px-3 py-2 font-bold text-slate-900">
                      Position Applied for:
                    </td>
                    <td className="border border-slate-800 p-1">
                      <input
                        type="text"
                        value={form.positionAppliedFor}
                        onChange={(e) => setForm((p) => ({ ...p, positionAppliedFor: e.target.value }))}
                        className="w-full px-2 py-1 rounded bg-transparent hover:bg-blue-50/40 focus:bg-blue-50/70 focus:outline-none text-slate-800"
                      />
                    </td>
                    <td className="border border-slate-800 bg-slate-100/80 px-3 py-2 font-bold text-slate-900">
                      Notice Period:
                    </td>
                    <td className="border border-slate-800 p-1">
                      <input
                        type="text"
                        placeholder="e.g. 30 Days"
                        value={form.noticePeriod}
                        onChange={(e) => setForm((p) => ({ ...p, noticePeriod: e.target.value }))}
                        className="w-full px-2 py-1 rounded bg-transparent hover:bg-blue-50/40 focus:bg-blue-50/70 focus:outline-none text-slate-800"
                      />
                    </td>
                  </tr>

                  <tr>
                    <td className="border border-slate-800 bg-slate-100/80 px-3 py-2 font-bold text-slate-900">
                      Current Salary:
                    </td>
                    <td className="border border-slate-800 p-1">
                      <input
                        type="text"
                        placeholder="e.g. ₹8 LPA"
                        value={form.currentSalary}
                        onChange={(e) => setForm((p) => ({ ...p, currentSalary: e.target.value }))}
                        className="w-full px-2 py-1 rounded bg-transparent hover:bg-blue-50/40 focus:bg-blue-50/70 focus:outline-none text-slate-800"
                      />
                    </td>
                    <td className="border border-slate-800 bg-slate-100/80 px-3 py-2 font-bold text-slate-900">
                      Expected Salary:
                    </td>
                    <td className="border border-slate-800 p-1">
                      <input
                        type="text"
                        placeholder="e.g. ₹10 LPA"
                        value={form.expectedSalary}
                        onChange={(e) => setForm((p) => ({ ...p, expectedSalary: e.target.value }))}
                        className="w-full px-2 py-1 rounded bg-transparent hover:bg-blue-50/40 focus:bg-blue-50/70 focus:outline-none text-slate-800"
                      />
                    </td>
                  </tr>

                  <tr>
                    <td colSpan={4} className="border border-slate-800 bg-blue-50/60 px-3 py-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-800">
                        <span className="font-extrabold text-[#1e3a6d]">Scale:</span>
                        <span><strong>5</strong> – Exceptional</span>
                        <span><strong>4</strong> – Above Average</span>
                        <span><strong>3</strong> – Average</span>
                        <span><strong>2</strong> – Satisfactory</span>
                        <span><strong>1</strong> – Unsatisfactory</span>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Section 2: Questions 1–6 Evaluation Grid (RP, YT, SY, SS x 5 4 3 2 1) */}
            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-slate-800 text-xs">
                <thead>
                  <tr className="bg-[#1e3a6d] text-white">
                    <th className="border border-slate-800 px-2 py-1.5 w-9 text-center" rowSpan={2}>
                      No.
                    </th>
                    <th className="border border-slate-800 px-3 py-1.5 text-left" rowSpan={2}>
                      Evaluation Parameters
                    </th>
                    <th className="border border-slate-800 px-2 py-1 text-center font-bold tracking-wide" colSpan={6}>
                      Rating
                    </th>
                  </tr>
                  <tr className="bg-slate-100 text-slate-900 text-[11px] font-bold">
                    <th className="border border-slate-800 px-2 py-1 text-center w-11">Panel</th>
                    {RATINGS.map((r) => (
                      <th key={r} className="border border-slate-800 px-1.5 py-1 text-center w-9">
                        {r}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {CRITERIA_SECTIONS.map((sec) => {
                    const crit = form[sec.key];
                    return (
                      <React.Fragment key={sec.key}>
                        {REVIEWERS.map((rev, rIdx) => (
                          <tr key={`${sec.key}-${rev.key}`} className="hover:bg-slate-50/60">
                            {rIdx === 0 && (
                              <>
                                <td
                                  rowSpan={4}
                                  className="border border-slate-800 px-2 py-2.5 text-center font-bold align-top bg-slate-50 text-slate-900"
                                >
                                  {sec.num}
                                </td>
                                <td rowSpan={4} className="border border-slate-800 px-3 py-2.5 align-top space-y-2">
                                  <div>
                                    <span className="font-bold text-slate-900">{sec.title}</span>
                                    <span className="text-slate-700"> – {sec.description}</span>
                                  </div>

                                  {sec.bullets && (
                                    <ul className="list-disc pl-5 space-y-0.5 text-[11px] text-slate-700">
                                      {sec.bullets.map((b) => (
                                        <li key={b}>{b}</li>
                                      ))}
                                    </ul>
                                  )}

                                  {sec.key === 'overallImpression' && (
                                    <div className="space-y-2.5 pt-1">
                                      <div>
                                        <div className="font-bold text-emerald-800 text-[11px] mb-1">
                                          Three Positive aspects about candidate
                                        </div>
                                        <div className="space-y-1">
                                          {[0, 1, 2].map((i) => (
                                            <div key={i} className="flex items-center gap-1.5">
                                              <span className="font-semibold text-slate-500 w-4">{i + 1}.</span>
                                              <input
                                                type="text"
                                                value={form.positives[i] || ''}
                                                onChange={(e) => {
                                                  const next = [...form.positives] as [string, string, string];
                                                  next[i] = e.target.value;
                                                  setForm((p) => ({ ...p, positives: next }));
                                                }}
                                                placeholder={`Positive aspect #${i + 1}`}
                                                className="flex-1 px-2 py-1 rounded border border-slate-300 bg-emerald-50/20 focus:bg-white focus:outline-none focus:border-emerald-500 text-[11px]"
                                              />
                                            </div>
                                          ))}
                                        </div>
                                      </div>

                                      <div>
                                        <div className="font-bold text-rose-800 text-[11px] mb-1">
                                          Three Negative aspects about candidate
                                        </div>
                                        <div className="space-y-1">
                                          {[0, 1, 2].map((i) => (
                                            <div key={i} className="flex items-center gap-1.5">
                                              <span className="font-semibold text-slate-500 w-4">{i + 1}.</span>
                                              <input
                                                type="text"
                                                value={form.negatives[i] || ''}
                                                onChange={(e) => {
                                                  const next = [...form.negatives] as [string, string, string];
                                                  next[i] = e.target.value;
                                                  setForm((p) => ({ ...p, negatives: next }));
                                                }}
                                                placeholder={`Negative aspect #${i + 1}`}
                                                className="flex-1 px-2 py-1 rounded border border-slate-300 bg-rose-50/20 focus:bg-white focus:outline-none focus:border-rose-500 text-[11px]"
                                              />
                                            </div>
                                          ))}
                                        </div>
                                      </div>
                                    </div>
                                  )}

                                  <input
                                    type="text"
                                    value={crit.comments}
                                    onChange={(e) => setCriterionComment(sec.key, e.target.value)}
                                    placeholder="Interviewer remarks / notes..."
                                    className="w-full px-2 py-1 rounded border border-slate-200 bg-slate-50/70 focus:bg-white focus:outline-none focus:border-blue-500 text-[11px]"
                                  />
                                </td>
                              </>
                            )}
                            <td className="border border-slate-800 px-2 py-1.5 text-center font-bold bg-slate-50 text-slate-800">
                              {rev.label}
                            </td>
                            {RATINGS.map((score) => {
                              const checked = crit[rev.key] === score;
                              return (
                                <td key={score} className="border border-slate-800 p-1 text-center">
                                  <button
                                    type="button"
                                    onClick={() => setCriterionRating(sec.key, rev.key, score)}
                                    className={`mx-auto w-5 h-5 rounded-xs border text-[11px] font-bold flex items-center justify-center transition cursor-pointer ${
                                      checked
                                        ? 'bg-[#1e3a6d] border-[#1e3a6d] text-white'
                                        : 'bg-white border-slate-400 text-transparent hover:border-blue-500 hover:bg-blue-50'
                                    }`}
                                    title={`${rev.label}: Rate ${score}`}
                                    aria-label={`${sec.title} ${rev.label} rating ${score}`}
                                  >
                                    {checked ? '✓' : '·'}
                                  </button>
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Section 3: Final HR Column Table */}
            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-slate-800 text-xs">
                <thead>
                  <tr>
                    <th
                      colSpan={2}
                      className="border border-slate-800 bg-[#1e3a6d] text-white px-3 py-2 text-center font-bold uppercase tracking-wider"
                    >
                      Final HR Column
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border border-slate-800 bg-slate-100/80 px-3 py-2 font-bold w-1/3">
                      Selected
                    </td>
                    <td className="border border-slate-800 px-3 py-1.5">
                      <div className="flex flex-wrap items-center gap-3">
                        {(['Yes', 'No', 'On Hold'] as const).map((opt) => {
                          const active = form.selectedResult === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() =>
                                setForm((p) => ({
                                  ...p,
                                  selectedResult: p.selectedResult === opt ? '' : opt
                                }))
                              }
                              className={`px-3 py-1 rounded border text-xs font-semibold transition cursor-pointer ${
                                active
                                  ? opt === 'Yes'
                                    ? 'bg-emerald-600 border-emerald-600 text-white'
                                    : opt === 'No'
                                    ? 'bg-rose-600 border-rose-600 text-white'
                                    : 'bg-amber-500 border-amber-500 text-white'
                                  : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
                              }`}
                            >
                              {active ? '☑ ' : '☐ '}
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                  </tr>

                  <tr>
                    <td className="border border-slate-800 bg-slate-100/80 px-3 py-2 font-bold">
                      Date of Joining
                    </td>
                    <td className="border border-slate-800 p-1">
                      <input
                        type="date"
                        value={form.dateOfJoining}
                        onChange={(e) => setForm((p) => ({ ...p, dateOfJoining: e.target.value }))}
                        className="w-full max-w-xs px-2 py-1 rounded bg-transparent hover:bg-blue-50/40 focus:bg-blue-50/70 focus:outline-none text-slate-800"
                      />
                    </td>
                  </tr>

                  <tr>
                    <td className="border border-slate-800 bg-slate-100/80 px-3 py-2 font-bold">
                      Offered CTC
                    </td>
                    <td className="border border-slate-800 p-1">
                      <input
                        type="text"
                        placeholder="Enter offered CTC..."
                        value={form.offeredCtc}
                        onChange={(e) => setForm((p) => ({ ...p, offeredCtc: e.target.value }))}
                        className="w-full px-2 py-1 rounded bg-transparent hover:bg-blue-50/40 focus:bg-blue-50/70 focus:outline-none text-slate-800"
                      />
                    </td>
                  </tr>

                  <tr>
                    <td className="border border-slate-800 bg-slate-100/80 px-3 py-2 font-bold">
                      Final HR Result
                    </td>
                    <td className="border border-slate-800 p-1">
                      <input
                        type="text"
                        placeholder="Enter Final HR Result..."
                        value={form.finalHrResult}
                        onChange={(e) => setForm((p) => ({ ...p, finalHrResult: e.target.value }))}
                        className="w-full px-2 py-1 rounded bg-transparent hover:bg-blue-50/40 focus:bg-blue-50/70 focus:outline-none text-slate-800"
                      />
                    </td>
                  </tr>

                  <tr>
                    <td className="border border-slate-800 bg-slate-100/80 px-3 py-2 font-bold">
                      Director’s Approval
                    </td>
                    <td className="border border-slate-800 px-3 py-1.5">
                      <div className="flex flex-wrap items-center gap-3">
                        {(['Approved', 'Not Approved'] as const).map((opt) => {
                          const active = form.directorApproval === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() =>
                                setForm((p) => ({
                                  ...p,
                                  directorApproval: p.directorApproval === opt ? '' : opt
                                }))
                              }
                              className={`px-3 py-1 rounded border text-xs font-semibold transition cursor-pointer ${
                                active
                                  ? opt === 'Approved'
                                    ? 'bg-emerald-600 border-emerald-600 text-white'
                                    : 'bg-rose-600 border-rose-600 text-white'
                                  : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
                              }`}
                            >
                              {active ? '☑ ' : '☐ '}
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                  </tr>

                  <tr>
                    <td className="border border-slate-800 bg-slate-100/80 px-3 py-2 font-bold">
                      Director’s Signature &amp; Date
                    </td>
                    <td className="border border-slate-800 p-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          placeholder="Director Signature / Name"
                          value={form.directorSignature}
                          onChange={(e) => setForm((p) => ({ ...p, directorSignature: e.target.value }))}
                          className="flex-1 min-w-[180px] px-2 py-1 rounded bg-transparent hover:bg-blue-50/40 focus:bg-blue-50/70 focus:outline-none text-slate-800"
                        />
                        <input
                          type="date"
                          value={form.directorSignDate}
                          onChange={(e) => setForm((p) => ({ ...p, directorSignDate: e.target.value }))}
                          className="px-2 py-1 rounded border border-slate-200 bg-white focus:outline-none focus:border-blue-500 text-slate-800"
                        />
                      </div>
                    </td>
                  </tr>

                  <tr>
                    <td className="border border-slate-800 bg-slate-100/80 px-3 py-2 font-bold">
                      Overall Recommendation &amp; Comments
                    </td>
                    <td className="border border-slate-800 p-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={form.overallRecommendation}
                          onChange={(e) =>
                            setForm((p) => ({
                              ...p,
                              overallRecommendation: e.target.value as TrackerEvaluationFormData['overallRecommendation']
                            }))
                          }
                          className="px-2 py-1 rounded border border-slate-300 bg-white font-semibold focus:outline-none focus:border-blue-500"
                        >
                          <option value="strong_hire">Strong Hire</option>
                          <option value="hire">Hire</option>
                          <option value="neutral">Hold / Neutral</option>
                          <option value="do_not_hire">Do Not Hire</option>
                        </select>
                        <input
                          type="text"
                          placeholder="Final interview remarks..."
                          value={form.finalComments}
                          onChange={(e) => setForm((p) => ({ ...p, finalComments: e.target.value }))}
                          className="flex-1 min-w-[200px] px-2 py-1 rounded bg-transparent hover:bg-blue-50/40 focus:bg-blue-50/70 focus:outline-none text-slate-800"
                        />
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
