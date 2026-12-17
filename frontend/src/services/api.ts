import {
  Candidate,
  CandidateStatus,
  Scorecard,
  JobPosting,
  InterviewSchedule,
  CallRecord,
  AuthUser,
  AuthResponse,
  LoginCredentials,
  RegisterData,
  UserRole,
  InterviewTrackerState,
  InterviewTrackerConfig,
  DailyUpdateLogEntry,
  CandidateTrackerEntry
} from '../types';

export const AUTH_TOKEN_KEY = 'urbangaon_auth_token';

// Dynamic base URL:
// - Uses VITE_API_URL if configured
// - When deployed on Vercel or cloud domain, uses relative '' to route to cloud API
// - On localhost, routes to local backend port 5000
const getBaseUrl = (): string => {
  const envUrl = (import.meta as any).env?.VITE_API_URL;
  if (envUrl && typeof envUrl === 'string' && envUrl.trim()) {
    return envUrl.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host !== 'localhost' && host !== '127.0.0.1') {
      return '';
    }
  }
  return 'http://localhost:5000';
};

export const BASE_URL = getBaseUrl();

// Simple helper to send JSON requests and parse responses with Bearer token injection
async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const token = typeof window !== 'undefined' ? localStorage.getItem(AUTH_TOKEN_KEY) : null;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>)
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${BASE_URL}${endpoint}`, { ...options, headers });

  if (res.status === 401 && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('auth:unauthorized'));
  }

  if (!res.ok) {
    let errorDetail = res.statusText;
    try {
      const errJson = await res.json();
      if (errJson && errJson.error) {
        errorDetail = errJson.error;
      }
    } catch {
      // ignore
    }
    throw new Error(errorDetail || `API error (${res.status})`);
  }
  return res.json();
}

export const resumeApi = {
  /** Server-side Gemini AI resume parsing (uses server GEMINI_API_KEY or client-provided key). */
  parse: (payload: { fileName: string; mimeType: string; base64?: string; text?: string; apiKey?: string }) =>
    request<{ success: boolean; aiConfigured?: boolean; model?: string; data?: any; error?: string }>('/api/resume/parse', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  getStatus: () =>
    request<{ aiConfigured: boolean; model: string; supportedModels: string[] }>('/api/resume/status', {
      method: 'GET'
    }),
  testKey: (apiKey: string) =>
    request<{ success: boolean; message?: string; error?: string }>('/api/resume/test-key', {
      method: 'POST',
      body: JSON.stringify({ apiKey })
    }),
  parseJd: (payload: { fileName: string; mimeType: string; base64?: string; text?: string; apiKey?: string }) =>
    request<{ success: boolean; model?: string; data: Partial<JobPosting>; error?: string }>('/api/resume/parse-jd', {
      method: 'POST',
      body: JSON.stringify(payload)
    })
};

export const authApi = {
  login: (credentials: LoginCredentials) =>
    request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    }),

  register: (data: RegisterData) =>
    request<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getMe: () =>
    request<{ success: boolean; user: AuthUser }>('/api/auth/me'),

  getUsers: () =>
    request<AuthUser[]>('/api/auth/users'),

  updateUserRole: (id: string, role: UserRole) =>
    request<{ success: boolean; user: AuthUser }>(`/api/auth/users/${id}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }),
};

export const recruitmentApi = {
  // --- Candidates ---
  fetchCandidates: () => request<Candidate[]>('/api/candidates'),

  createCandidate: (candidate: Partial<Candidate>) =>
    request<{ success: boolean; candidate: Candidate }>('/api/candidates', {
      method: 'POST',
      body: JSON.stringify(candidate)
    }),

  bulkCreateCandidates: (candidates: Candidate[]) =>
    request<{ success: boolean; count: number }>('/api/candidates/bulk', {
      method: 'POST',
      body: JSON.stringify({ candidates })
    }),

  updateCandidate: (id: string, updates: Record<string, any>) =>
    request<{ success: boolean; candidate?: Candidate }>(`/api/candidates/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(updates)
    }),

  updateCandidateStatus: (id: string, status: CandidateStatus, details?: string, performedBy?: string) =>
    request<{ success: boolean; candidate?: Candidate }>(`/api/candidates/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, details, performedBy })
    }),

  updateCandidateNotes: (id: string, notes: string) =>
    request<{ success: boolean; id: string; notes: string }>(`/api/candidates/${id}/notes`, {
      method: 'PATCH',
      body: JSON.stringify({ notes })
    }),

  updateCandidateRating: (id: string, rating: number) =>
    request<{ success: boolean; id: string; rating: number }>(`/api/candidates/${id}/rating`, {
      method: 'PATCH',
      body: JSON.stringify({ rating })
    }),

  updateCandidateRecruiter: (id: string, recruiter: string) =>
    request<{ success: boolean; id: string; recruiter: string }>(`/api/candidates/${id}/recruiter`, {
      method: 'PATCH',
      body: JSON.stringify({ recruiter })
    }),

  updateCandidateScorecard: (id: string, scorecard: Scorecard) =>
    request<{ success: boolean; id: string; scorecard: Scorecard }>(`/api/candidates/${id}/scorecard`, {
      method: 'PATCH',
      body: JSON.stringify({ scorecard })
    }),

  updateCandidateCalling: (id: string, updates: Record<string, any>) =>
    request<{ success: boolean; id: string }>(`/api/candidates/${id}/calling`, {
      method: 'PATCH',
      body: JSON.stringify(updates)
    }),

  deleteCandidate: (id: string) =>
    request<{ success: boolean; id: string }>(`/api/candidates/${id}`, { method: 'DELETE' }),

  // --- Jobs ---
  fetchJobs: () => request<JobPosting[]>('/api/jobs'),

  createJob: (job: Partial<JobPosting>) =>
    request<JobPosting>('/api/jobs', {
      method: 'POST',
      body: JSON.stringify(job)
    }),

  updateJob: (id: string, updates: Partial<JobPosting>) =>
    request<{ success: boolean; job: JobPosting }>(`/api/jobs/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(updates)
    }),

  deleteJob: (id: string) =>
    request<{ success: boolean; id: string }>(`/api/jobs/${id}`, {
      method: 'DELETE'
    }),

  // --- Interviews ---
  fetchInterviews: () => request<InterviewSchedule[]>('/api/interviews'),

  createInterview: (interview: Partial<InterviewSchedule>) =>
    request<InterviewSchedule>('/api/interviews', {
      method: 'POST',
      body: JSON.stringify(interview)
    }),

  updateInterview: (id: string, updates: Partial<InterviewSchedule>) =>
    request<{ success: boolean; interview: InterviewSchedule }>(`/api/interviews/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(updates)
    }),

  deleteInterview: (id: string) =>
    request<{ success: boolean; id: string }>(`/api/interviews/${id}`, { method: 'DELETE' }),

  // --- Calls ---
  fetchCalls: () => request<CallRecord[]>('/api/calls'),

  createCall: (callData: Record<string, any>) =>
    request<CallRecord>('/api/calls', {
      method: 'POST',
      body: JSON.stringify(callData)
    }),

  deleteCall: (id: string) =>
    request<{ success: boolean; id: string }>(`/api/calls/${id}`, { method: 'DELETE' }),

  // --- Sync & Health ---
  triggerLinkedInSync: () =>
    request<{ status: string; message: string }>('/api/sync/linkedin-now', { method: 'POST' }),

  syncLinkedInNow: () =>
    request<{ status: string; message: string }>('/api/sync/linkedin-now', { method: 'POST' }),

  checkHealth: () =>
    request<{ status: string; timestamp: string }>('/api/health')
};

export const queueApi = {
  enqueueBulkResumes: (payload: {
    batchId?: string;
    items: Array<{ fileName: string; textContent?: string; candidateDraft?: Partial<Candidate> }>;
    options?: {
      targetJobId?: string;
      targetJobTitle?: string;
      targetSource?: string;
      recruiterAssigned?: string;
      initialStatus?: string;
    };
  }) =>
    request<{
      success: boolean;
      message: string;
      batchId: string;
      enqueuedCount: number;
      mode: string;
      concurrency: number;
    }>('/api/queue/resumes/bulk', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  getBatchStatus: (batchId: string) =>
    request<{
      batchId: string;
      total: number;
      completed: number;
      failed: number;
      percent: number;
      status: string;
      results: Candidate[];
    }>(`/api/queue/batch/${batchId}`),

  getQueueMetrics: () =>
    request<{
      mode: string;
      isRedisConnected: boolean;
      concurrency: number;
      waiting?: number;
      active?: number;
      completed?: number;
      failed?: number;
      trackedBatches?: number;
    }>('/api/queue/metrics'),

  clearQueue: () =>
    request<{ success: boolean }>('/api/queue/clear', { method: 'POST' })
};

export const communicationApi = {
  sendInterviewEmail: (payload: {
    candidateId?: string;
    interviewId?: string;
    candidate?: any;
    interview?: any;
    customNotes?: string;
  }) =>
    request<{
      success: boolean;
      message: string;
      messageId?: string;
      previewUrl?: string;
      recipient?: string;
      subject?: string;
    }>('/api/communications/email/interview', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  sendStatusEmail: (payload: {
    candidateId?: string;
    candidate?: any;
    status: string;
    details?: string;
  }) =>
    request<{
      success: boolean;
      message: string;
      previewUrl?: string;
      recipient?: string;
      subject?: string;
    }>('/api/communications/email/status', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  sendRejectionEmail: (payload: {
    candidateId?: string;
    candidate?: any;
    feedback?: string;
  }) =>
    request<{
      success: boolean;
      message: string;
      previewUrl?: string;
      recipient?: string;
      subject?: string;
    }>('/api/communications/email/rejection', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  sendWhatsAppInterview: (payload: {
    candidateId?: string;
    interviewId?: string;
    candidate?: any;
    interview?: any;
  }) =>
    request<{
      success: boolean;
      message: string;
      recipient: string;
      phone: string;
      deepLink: string;
      waMeLink: string;
      webLink: string;
      rawText: string;
    }>('/api/communications/whatsapp/interview', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  sendWhatsAppStatus: (payload: {
    candidateId?: string;
    candidate?: any;
    status: string;
    details?: string;
  }) =>
    request<{
      success: boolean;
      message: string;
      recipient: string;
      phone: string;
      deepLink: string;
      waMeLink: string;
      webLink: string;
      rawText: string;
    }>('/api/communications/whatsapp/status', {
      method: 'POST',
      body: JSON.stringify(payload)
    })
};

export const interviewTrackerApi = {
  fetchAll: () => request<InterviewTrackerState>('/api/interview-tracker'),

  updateConfig: (updates: Partial<InterviewTrackerConfig>) =>
    request<{ success: boolean; config: InterviewTrackerConfig }>('/api/interview-tracker/config', {
      method: 'PATCH',
      body: JSON.stringify(updates)
    }),

  createDailyLog: (entry: Partial<DailyUpdateLogEntry>) =>
    request<{ success: boolean; entry: DailyUpdateLogEntry }>('/api/interview-tracker/daily-logs', {
      method: 'POST',
      body: JSON.stringify(entry)
    }),

  updateDailyLog: (id: string, updates: Partial<DailyUpdateLogEntry>) =>
    request<{ success: boolean; entry: DailyUpdateLogEntry }>(`/api/interview-tracker/daily-logs/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(updates)
    }),

  deleteDailyLog: (id: string) =>
    request<{ success: boolean; id: string }>(`/api/interview-tracker/daily-logs/${id}`, {
      method: 'DELETE'
    }),

  createCandidateEntry: (entry: Partial<CandidateTrackerEntry>) =>
    request<{
      success: boolean;
      entry: CandidateTrackerEntry;
      syncedDailyLog?: DailyUpdateLogEntry | null;
    }>('/api/interview-tracker/candidates', {
      method: 'POST',
      body: JSON.stringify(entry)
    }),

  updateCandidateEntry: (id: string, updates: Partial<CandidateTrackerEntry>) =>
    request<{
      success: boolean;
      entry: CandidateTrackerEntry;
      syncedDailyLog?: DailyUpdateLogEntry | null;
      syncedDailyLogs?: DailyUpdateLogEntry[];
    }>(`/api/interview-tracker/candidates/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(updates)
    }),

  deleteCandidateEntry: (id: string) =>
    request<{
      success: boolean;
      id: string;
      syncedDailyLog?: DailyUpdateLogEntry | null;
    }>(`/api/interview-tracker/candidates/${id}`, {
      method: 'DELETE'
    }),

  syncFromAts: () =>
    request<{
      success: boolean;
      addedCount: number;
      candidateEntries: CandidateTrackerEntry[];
      dailyLogs?: DailyUpdateLogEntry[];
    }>(
      '/api/interview-tracker/candidates/sync-from-ats',
      { method: 'POST' }
    ),

  uploadCandidateCv: async (
    file: File,
    meta: {
      candidateName?: string;
      candidateId?: string;
      logId?: string;
      itemId?: string;
      trackerId?: string;
    } = {}
  ): Promise<{
    success: boolean;
    cvId: string;
    fileName: string;
    mimeType: string;
    size: number;
    resumeUrl: string;
    fallbackDataUrl?: string;
    dailyLogEntry?: DailyUpdateLogEntry | null;
    candidateEntry?: CandidateTrackerEntry | null;
  }> => {
    const inferMime = (name: string, rawType = ''): string => {
      const t = rawType.trim().toLowerCase();
      if (t && t !== 'application/octet-stream' && t !== 'binary/octet-stream') return t;
      const lower = name.toLowerCase();
      if (lower.endsWith('.pdf')) return 'application/pdf';
      if (lower.endsWith('.docx')) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
      if (lower.endsWith('.doc')) return 'application/msword';
      if (lower.endsWith('.png')) return 'image/png';
      if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
      if (lower.endsWith('.webp')) return 'image/webp';
      return 'application/pdf';
    };

    const fileToTypedDataUrl = (f: File, mime: string): Promise<string> =>
      new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const raw = String(reader.result || '');
          const commaIdx = raw.indexOf(',');
          if (commaIdx === -1) {
            resolve(raw);
            return;
          }
          resolve(`data:${mime};base64,${raw.slice(commaIdx + 1)}`);
        };
        reader.onerror = () => reject(new Error('Failed to read CV file.'));
        reader.readAsDataURL(f);
      });

    const isCloudOrigin =
      typeof window !== 'undefined' &&
      window.location.hostname !== 'localhost' &&
      window.location.hostname !== '127.0.0.1';
    const maxBytes = isCloudOrigin ? 4.3 * 1024 * 1024 : 14 * 1024 * 1024;
    if (file.size > maxBytes) {
      throw new Error(
        isCloudOrigin
          ? 'CV file exceeds 4.3 MB cloud limit. Please upload a PDF/DOCX/Image under 4.3 MB.'
          : 'CV file exceeds 14 MB limit.'
      );
    }

    const resolvedMime = inferMime(file.name, file.type);
    const token = typeof window !== 'undefined' ? localStorage.getItem(AUTH_TOKEN_KEY) : null;
    const headers: Record<string, string> = {
      'Content-Type': 'application/octet-stream',
      'X-File-Name': encodeURIComponent(file.name),
      'X-Mime-Type': encodeURIComponent(resolvedMime),
      'X-Candidate-Name': encodeURIComponent(meta.candidateName || ''),
      'X-Candidate-Id': encodeURIComponent(meta.candidateId || ''),
      'X-Log-Id': encodeURIComponent(meta.logId || ''),
      'X-Item-Id': encodeURIComponent(meta.itemId || ''),
      'X-Tracker-Id': encodeURIComponent(meta.trackerId || '')
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const res = await fetch(`${BASE_URL}/api/interview-tracker/cv/upload`, {
      method: 'POST',
      headers,
      body: file
    });

    // Seamless fallback if backend hasn't been restarted/redeployed with /cv/upload yet
    if (res.status === 404) {
      const legacyMax = isCloudOrigin ? 3.1 * 1024 * 1024 : 10 * 1024 * 1024;
      if (file.size > legacyMax) {
        throw new Error(
          isCloudOrigin
            ? 'CV exceeds 3.1 MB fallback limit while backend is updating. Please upload a smaller file or redeploy backend.'
            : 'CV exceeds 10 MB fallback limit. Restart backend server for up to 14 MB binary uploads.'
        );
      }
      const fallbackDataUrl = await fileToTypedDataUrl(file, resolvedMime);
      return {
        success: true,
        cvId: '',
        fileName: file.name,
        mimeType: resolvedMime,
        size: file.size,
        resumeUrl: '',
        fallbackDataUrl
      };
    }

    if (!res.ok) {
      let errorDetail = res.statusText;
      if (res.status === 413) {
        errorDetail = 'CV file is too large for upload (max 4.3 MB on cloud server).';
      } else {
        try {
          const errJson = await res.json();
          if (errJson?.error) errorDetail = errJson.error;
        } catch {
          // ignore
        }
      }
      throw new Error(errorDetail || `CV upload failed (${res.status})`);
    }
    return res.json();
  },

  fetchCvBlob: async (cvIdOrUrl: string): Promise<{ blob: Blob; contentType: string; fileName?: string }> => {
    const token = typeof window !== 'undefined' ? localStorage.getItem(AUTH_TOKEN_KEY) : null;
    const url = cvIdOrUrl.startsWith('http')
      ? cvIdOrUrl
      : cvIdOrUrl.startsWith('/api/')
        ? `${BASE_URL}${cvIdOrUrl}`
        : `${BASE_URL}/api/interview-tracker/cv/${encodeURIComponent(cvIdOrUrl)}`;

    const res = await fetch(url, {
      method: 'GET',
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });

    if (!res.ok) {
      throw new Error(`Could not load CV file (${res.status})`);
    }

    const blob = await res.blob();
    const contentType = res.headers.get('content-type') || blob.type || '';
    const disposition = res.headers.get('content-disposition') || '';
    const match = disposition.match(/filename="?([^"]+)"?/i);
    return {
      blob,
      contentType,
      fileName: match?.[1]
    };
  },

  uploadCandidatePhoto: async (
    file: File,
    meta: {
      candidateName?: string;
      candidateId?: string;
      logId?: string;
      itemId?: string;
      trackerId?: string;
    } = {}
  ): Promise<{
    success: boolean;
    photoId: string;
    fileName: string;
    mimeType: string;
    size: number;
    photoUrl: string;
    fallbackDataUrl?: string;
    dailyLogEntry?: DailyUpdateLogEntry | null;
    candidateEntry?: CandidateTrackerEntry | null;
  }> => {
    const lower = file.name.toLowerCase();
    const mime =
      file.type && file.type.startsWith('image/')
        ? file.type
        : lower.endsWith('.png')
          ? 'image/png'
          : lower.endsWith('.webp')
            ? 'image/webp'
            : 'image/jpeg';

    if (!mime.startsWith('image/')) {
      throw new Error('Please choose a JPG, PNG, or WEBP passport photo.');
    }

    const isCloudOrigin =
      typeof window !== 'undefined' &&
      window.location.hostname !== 'localhost' &&
      window.location.hostname !== '127.0.0.1';
    const maxBytes = isCloudOrigin ? 4.3 * 1024 * 1024 : 6 * 1024 * 1024;
    if (file.size > maxBytes) {
      throw new Error('Passport photo must be under 4.3 MB.');
    }

    const token = typeof window !== 'undefined' ? localStorage.getItem(AUTH_TOKEN_KEY) : null;
    const headers: Record<string, string> = {
      'Content-Type': 'application/octet-stream',
      'X-File-Name': encodeURIComponent(file.name),
      'X-Mime-Type': encodeURIComponent(mime),
      'X-Candidate-Name': encodeURIComponent(meta.candidateName || ''),
      'X-Candidate-Id': encodeURIComponent(meta.candidateId || ''),
      'X-Log-Id': encodeURIComponent(meta.logId || ''),
      'X-Item-Id': encodeURIComponent(meta.itemId || ''),
      'X-Tracker-Id': encodeURIComponent(meta.trackerId || '')
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const res = await fetch(`${BASE_URL}/api/interview-tracker/photo/upload`, {
      method: 'POST',
      headers,
      body: file
    });

    if (res.status === 404) {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const raw = String(reader.result || '');
          const idx = raw.indexOf(',');
          resolve(idx === -1 ? raw : `data:${mime};base64,${raw.slice(idx + 1)}`);
        };
        reader.onerror = () => reject(new Error('Failed to read passport photo.'));
        reader.readAsDataURL(file);
      });
      return {
        success: true,
        photoId: '',
        fileName: file.name,
        mimeType: mime,
        size: file.size,
        photoUrl: '',
        fallbackDataUrl: dataUrl
      };
    }

    if (!res.ok) {
      let errorDetail = res.statusText;
      try {
        const errJson = await res.json();
        if (errJson?.error) errorDetail = errJson.error;
      } catch {
        // ignore
      }
      throw new Error(errorDetail || `Photo upload failed (${res.status})`);
    }
    return res.json();
  },

  getMediaUrl: (pathOrUrl?: string) => {
    if (!pathOrUrl) return '';
    if (pathOrUrl.startsWith('http') || pathOrUrl.startsWith('data:') || pathOrUrl.startsWith('blob:')) {
      return pathOrUrl;
    }
    return `${BASE_URL}${pathOrUrl}`;
  },

  getExportExcelUrl: () => `${BASE_URL}/api/interview-tracker/export/excel`
};

