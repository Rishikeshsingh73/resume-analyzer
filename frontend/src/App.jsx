import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import Navbar from './components/Navbar';
import DashboardOverview from './components/DashboardOverview';
import ProfileSection from './components/ProfileSection';
import ResumeUploadSection from './components/ResumeUploadSection';
import ResumeAnalysisSection from './components/ResumeAnalysisSection';
import RecommendedJobsSection from './components/RecommendedJobsSection';
import AppliedJobsSection from './components/AppliedJobsSection';
import AuthModal from './components/AuthModal';

import RecruiterNavbar from './components/RecruiterNavbar';
import RecruiterDashboardOverview from './components/RecruiterDashboardOverview';
import CompanyProfileSection from './components/CompanyProfileSection';
import JobManagementSection from './components/JobManagementSection';
import ApplicantsSection from './components/ApplicantsSection';

import './App.css';

function CandidatePortal() {
  const [activeTab, setActiveTab] = useState('overview');
  const [userCompletion, setUserCompletion] = useState('80%');

  return (
    <Navbar
      activeTab={activeTab}
      setActiveTab={setActiveTab}
      completion={userCompletion}
    >
      {activeTab === 'overview' && (
        <DashboardOverview setActiveTab={setActiveTab} />
      )}

      {activeTab === 'profile' && (
        <ProfileSection
          onProfileUpdated={(updatedProfile) => {
            if (updatedProfile?.completion) {
              setUserCompletion(updatedProfile.completion);
            }
          }}
        />
      )}

      {activeTab === 'upload' && (
        <ResumeUploadSection
          onUploadSuccess={() => {
            setActiveTab('analysis');
          }}
        />
      )}

      {activeTab === 'analysis' && (
        <ResumeAnalysisSection
          onNavigateToJobs={() => setActiveTab('jobs')}
          onNavigateToUpload={() => setActiveTab('upload')}
        />
      )}

      {activeTab === 'jobs' && (
        <RecommendedJobsSection
          onApplicationSuccess={() => {
            setActiveTab('applications');
          }}
          onNavigateToUpload={() => setActiveTab('upload')}
        />
      )}

      {activeTab === 'applications' && (
        <AppliedJobsSection
          onNavigateToJobs={() => setActiveTab('jobs')}
        />
      )}
    </Navbar>
  );
}

function RecruiterPortal() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [companyName, setCompanyName] = useState(user?.companyName || 'TechCorp Solutions');
  const [selectedJobForApplicants, setSelectedJobForApplicants] = useState(null);

  const handleSelectJobApplicants = (jobId) => {
    setSelectedJobForApplicants(jobId);
    setActiveTab('applicants');
  };

  return (
    <RecruiterNavbar
      activeTab={activeTab}
      setActiveTab={(tab) => {
        if (tab !== 'applicants') {
          setSelectedJobForApplicants(null);
        }
        setActiveTab(tab);
      }}
      companyName={companyName}
    >
      {activeTab === 'overview' && (
        <RecruiterDashboardOverview
          setActiveTab={setActiveTab}
          onSelectJobApplicants={handleSelectJobApplicants}
        />
      )}

      {activeTab === 'company' && (
        <CompanyProfileSection
          onProfileUpdated={(p) => {
            if (p?.companyName) {
              setCompanyName(p.companyName);
            }
          }}
        />
      )}

      {activeTab === 'jobs' && (
        <JobManagementSection
          onViewApplicantsForJob={handleSelectJobApplicants}
        />
      )}

      {activeTab === 'applicants' && (
        <ApplicantsSection
          selectedJobId={selectedJobForApplicants}
        />
      )}
    </RecruiterNavbar>
  );
}

function MainApp() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="portal-loading-screen">
        <div className="spinner-large"></div>
        <p className="text-secondary">Initializing authenticated session...</p>
      </div>
    );
  }

  if (!user) {
    return <AuthModal />;
  }

  if (user.role === 'recruiter' || user.role === 'admin') {
    return <RecruiterPortal />;
  }

  return <CandidatePortal />;
}

export default function App() {
  return (
    <AuthProvider>
      <MainApp />
    </AuthProvider>
  );
}
