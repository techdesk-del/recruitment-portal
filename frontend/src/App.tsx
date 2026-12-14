import React, { useState, useEffect } from 'react';
import { LogOut, LayoutDashboard } from 'lucide-react';
import { Sidebar, TopHeader } from './components/layout';
import {
  MainDashboard,
  CandidateTable,
  JobsView,
  CandidateKanban,
  InterviewScheduler,
  InterviewTracker,
  CallingDesk
} from './components/views';
import {
  CandidateProfileModal,
  ResumePreviewModal,
  JobPostingsModal,
  WebhookSimulatorModal,
  BulkResumeUploadModal,
  AddJobModal
} from './components/modals';
import { ToastContainer } from './components/common';
import { AuthPage } from './components/auth';
import { useRecruitment, useAuth } from './context';

export const App: React.FC = () => {
  const { isAuthenticated, isLoading, user, logout } = useAuth();
  const { activeView, setActiveView } = useRecruitment();
  const [ceoViewMode, setCeoViewMode] = useState<'shortlisted' | 'home_screen'>('shortlisted');

  useEffect(() => {
    if (user?.role === 'ceo') {
      setCeoViewMode('shortlisted');
    }
  }, [user?.id, user?.role]);

  if (isLoading) {
    return (
      <div className="h-screen w-full bg-[#f8fafc] flex flex-col items-center justify-center font-sans">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white font-bold text-xl shadow-md shadow-blue-500/20 animate-pulse">
            UG
          </div>
          <div className="flex items-center gap-2 text-slate-600 text-xs font-medium">
            <div className="w-3.5 h-3.5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
            <span>Verifying Corporate Authentication Session...</span>
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <AuthPage />;
  }

  // Dedicated CEO Portal: shows ONLY the Shortlisted Candidates UI until CEO switches to Home Screen
  if (user?.role === 'ceo' && ceoViewMode === 'shortlisted') {
    return (
      <div className="min-h-screen bg-[#f8fafc] text-slate-900 flex flex-col font-sans selection:bg-blue-600 selection:text-white">
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-3 sticky top-0 z-30 shadow-2xs">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#1e3a6d] text-white font-bold text-sm flex items-center justify-center shrink-0 shadow-xs">
              UG
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-slate-900 truncate">Urban Gaon</span>
                <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold uppercase tracking-wider">
                  CEO Portal
                </span>
              </div>
              <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setActiveView('interview-tracker');
                setCeoViewMode('home_screen');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#1e3a6d] hover:bg-[#172e57] text-white text-xs font-semibold shadow-2xs transition cursor-pointer"
            >
              <LayoutDashboard size={14} />
              <span>Switch to Home Screen</span>
            </button>

            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-600 text-slate-700 text-xs font-semibold transition cursor-pointer"
            >
              <LogOut size={14} />
              <span>Sign Out</span>
            </button>
          </div>
        </header>

        <main className="flex-1 w-full px-3 sm:px-6 py-5 overflow-y-auto">
          <InterviewTracker ceoOnly />
        </main>

        <CandidateProfileModal />
        <ResumePreviewModal />
        <ToastContainer />
      </div>
    );
  }

  const isPortalView = ['linkedin', 'naukri', 'indeed', 'apna', 'urbangaon', 'internshala', 'referral'].includes(activeView);

  return (
    <div className="h-screen bg-[#f8fafc] text-slate-900 flex font-sans selection:bg-blue-600 selection:text-white overflow-hidden">
      {/* Left Sidebar Layout */}
      <Sidebar />

      {/* Main App Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        {/* Top Header */}
        <TopHeader
          onSwitchToCeoPanel={
            user?.role === 'ceo' ? () => setCeoViewMode('shortlisted') : undefined
          }
        />

        {/* Dynamic Page Views */}
        <main className={`flex-1 w-full mx-auto ${activeView === 'pipeline'
          ? 'px-2.5 sm:px-4 md:px-6 py-2 sm:py-4 overflow-hidden flex flex-col max-w-full'
          : activeView === 'interview-tracker' || activeView === 'tracker'
            ? 'px-3 sm:px-4 md:px-6 py-3 sm:py-5 overflow-y-auto max-w-full'
            : 'px-3 sm:px-4 md:px-6 py-3 sm:py-6 overflow-y-auto max-w-7xl'
          }`}>
          {(activeView === 'dashboard' || activeView === 'overview') && <MainDashboard />}
          {activeView === 'candidates' && <CandidateTable />}
          {isPortalView && <CandidateTable />}
          {activeView === 'jobs' && <JobsView />}
          {activeView === 'pipeline' && <CandidateKanban />}
          {(activeView === 'scheduler' || activeView === 'interview-scheduler') && <InterviewScheduler />}
          {(activeView === 'interview-tracker' || activeView === 'tracker') && <InterviewTracker />}
          {(activeView === 'calling' || activeView === 'calling-desk') && <CallingDesk />}
        </main>
      </div>

      {/* Global Overlays & Modals */}
      <CandidateProfileModal />
      <ResumePreviewModal />
      <JobPostingsModal />
      <WebhookSimulatorModal />
      <BulkResumeUploadModal />
      <AddJobModal />
      <ToastContainer />
    </div>
  );
};
