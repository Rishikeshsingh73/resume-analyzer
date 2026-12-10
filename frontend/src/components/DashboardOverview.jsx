import React, { useState, useEffect, useCallback } from 'react';
import { candidateAPI } from '../services/api';
import {
  FileTextIcon,
  SparklesIcon,
  BriefcaseIcon,
  AwardIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  RefreshCwIcon
} from './Icons';
import { Card, StatCard } from './ui/Card';
import { AlertBanner, ButtonSpinner } from './ui/FormControls';
import { DashboardSkeleton, EmptyState } from './ui/StateFeedback';

export const DashboardOverview = ({ setActiveTab }) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [appliedJobIds, setAppliedJobIds] = useState(new Set());
  const [applyingJobId, setApplyingJobId] = useState(null);
  const [applyFeedback, setApplyFeedback] = useState(null);

  const fetchOverview = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const [res, appsRes] = await Promise.all([
        candidateAPI.getDashboard(),
        candidateAPI.getApplications().catch(() => ({ applications: [] }))
      ]);
      setData(res);
      if (appsRes?.applications) {
        setAppliedJobIds(
          new Set(
            appsRes.applications.map((a) => (a.jobId?._id || a.jobId?.id || a.jobId).toString())
          )
        );
      }
    } catch (err) {
      setError(err.message || 'Failed to load candidate dashboard overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  const handleQuickApply = async (jobId, jobTitle) => {
    setApplyingJobId(jobId);
    setApplyFeedback(null);
    try {
      await candidateAPI.applyForJob(jobId);
      setAppliedJobIds((prev) => new Set([...prev, jobId.toString()]));
      setApplyFeedback({ type: 'success', text: 'Application Submitted Successfully' });
      candidateAPI.getDashboard().then((updated) => setData(updated)).catch(() => {});
    } catch (err) {
      setApplyFeedback({ type: 'error', text: err.message });
    } finally {
      setApplyingJobId(null);
    }
  };

  if (loading) {
    return <DashboardSkeleton label="Loading candidate dashboard overview..." />;
  }

  if (error && !data) {
    return (
      <div className="section-container">
        <EmptyState
          icon={BriefcaseIcon}
          title="Unable to Load Dashboard"
          description={error}
          action={
            <button type="button" className="btn btn-primary" onClick={fetchOverview}>
              <RefreshCwIcon size={16} /> Retry
            </button>
          }
        />
      </div>
    );
  }

  const { candidate, metrics, activeResume, topJobRecommendations } = data || {};

  return (
    <div className="section-container">
      {/* Welcome Banner */}
      <div className="welcome-banner">
        <div className="welcome-content">
          <span className="welcome-badge">Candidate Workspace</span>
          <h2>Welcome back, {candidate?.name || 'Candidate'}!</h2>
          <p className="welcome-headline text-secondary">
            {candidate?.headline || 'Ready to elevate your tech career with AI-powered resume insights.'}
          </p>
          <div className="welcome-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setActiveTab('upload')}
            >
              <FileTextIcon size={16} />
              <span>{activeResume ? 'Update Resume' : 'Upload Resume'}</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setActiveTab('jobs')}
            >
              <BriefcaseIcon size={16} />
              <span>Browse Available Jobs</span>
            </button>
          </div>
        </div>
        <div className="welcome-graphic">
          <SparklesIcon size={64} className="text-accent" />
        </div>
      </div>

      {/* 4 KPI Stat Cards */}
      <div className="stats-grid">
        <StatCard
          icon={AwardIcon}
          iconVariant="purple"
          label="Profile Strength"
          value={metrics?.profileCompletion || '80%'}
          subtext="Click to edit details"
          onClick={() => setActiveTab('profile')}
        />

        <StatCard
          icon={FileTextIcon}
          iconVariant="blue"
          label="Active Resume"
          value={activeResume ? 'Uploaded' : 'Pending'}
          subtext={activeResume ? activeResume.fileName : 'Upload PDF / DOCX'}
          onClick={() => setActiveTab('upload')}
        />

        <StatCard
          icon={SparklesIcon}
          iconVariant="green"
          label="Latest ATS Score"
          value={metrics?.latestAtsScore ? `${metrics.latestAtsScore}/100` : 'Analyze'}
          subtext={metrics?.latestAtsScore ? 'ATS Audit Ready' : 'Upload resume to scan'}
          onClick={() => setActiveTab('analysis')}
        />

        <StatCard
          icon={BriefcaseIcon}
          iconVariant="amber"
          label="Active Applications"
          value={metrics?.appliedJobs || 0}
          subtext={`${metrics?.shortlistedCount || 0} Shortlisted • ${metrics?.selectedCount || 0} Selected`}
          onClick={() => setActiveTab('applications')}
        />
      </div>

      {applyFeedback && (
        <AlertBanner
          type={applyFeedback.type}
          message={applyFeedback.text}
          onDismiss={() => setApplyFeedback(null)}
        />
      )}

      {/* Two Column Layout */}
      <div className="dashboard-columns">
        {/* Top Matches */}
        <Card>
          <div className="card-header-flex">
            <h3>Top AI Matched Jobs</h3>
            <button
              type="button"
              className="btn btn-link text-sm"
              onClick={() => setActiveTab('jobs')}
            >
              View All ({topJobRecommendations?.length || 0}) <ArrowRightIcon size={14} />
            </button>
          </div>

          {!topJobRecommendations || topJobRecommendations.length === 0 ? (
            <EmptyState
              icon={SparklesIcon}
              title="No Recommendations Yet"
              description="Upload your resume or add skills to your profile to unlock AI-ranked job matches."
              action={
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setActiveTab('upload')}
                >
                  Upload Resume
                </button>
              }
            />
          ) : (
            <div className="dash-job-list">
              {topJobRecommendations.map((job) => {
                const targetJobId = (job.jobId || job.id).toString();
                const isApplied = appliedJobIds.has(targetJobId);
                const isApplying = applyingJobId === targetJobId;

                return (
                  <div key={targetJobId} className="dash-job-item">
                    <div className="dash-job-left">
                      <span className="dash-job-title">{job.jobTitle}</span>
                      <span className="dash-job-company">{job.company}</span>
                      {job.matchReason && (
                        <span className="text-xs text-green" style={{ fontWeight: 600, marginTop: '2px' }}>
                          {job.matchReason}
                        </span>
                      )}
                    </div>
                    <div className="dash-job-right">
                      <span className="match-score-pill" title={job.matchBreakdown?.summary || ''}>
                        {job.matchScore}% Match
                        {job.skillMatchPercentage !== undefined ? ` (${job.skillMatchPercentage}% Skills)` : ''}
                      </span>
                      {isApplied ? (
                        <span className="status-pill status-shortlisted">
                          <CheckCircleIcon size={13} /> Applied
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={isApplying}
                          onClick={() => handleQuickApply(targetJobId, job.jobTitle)}
                        >
                          {isApplying && <ButtonSpinner />}
                          <span>{isApplying ? 'Applying...' : 'Apply Now'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Candidate Summary */}
        <Card>
          <div className="card-header-flex">
            <h3>Candidate Summary</h3>
            <button
              type="button"
              className="btn btn-link text-sm"
              onClick={() => setActiveTab('profile')}
            >
              Edit Profile <ArrowRightIcon size={14} />
            </button>
          </div>

          <div className="dash-profile-summary">
            <div className="summary-row">
              <span className="summary-label">Name</span>
              <span className="summary-val">{candidate?.name || '—'}</span>
            </div>
            <div className="summary-row">
              <span className="summary-label">Email</span>
              <span className="summary-val">{candidate?.email || '—'}</span>
            </div>
            <div className="summary-row">
              <span className="summary-label">Phone</span>
              <span className="summary-val">{candidate?.phone || 'Not provided'}</span>
            </div>
            <div className="summary-row">
              <span className="summary-label">Headline</span>
              <span className="summary-val">{candidate?.headline || 'Not provided'}</span>
            </div>

            {activeResume?.skillsExtracted && activeResume.skillsExtracted.length > 0 && (
              <div className="summary-skills">
                <span className="summary-label">Extracted Skills:</span>
                <div className="skills-cloud">
                  {activeResume.skillsExtracted.slice(0, 6).map((s) => (
                    <span key={s} className="skill-pill-sm">
                      {s}
                    </span>
                  ))}
                  {activeResume.skillsExtracted.length > 6 && (
                    <span className="skill-pill-sm text-muted">
                      +{activeResume.skillsExtracted.length - 6} more
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
};

export default DashboardOverview;
