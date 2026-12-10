import React, { useState, useEffect, useCallback } from 'react';
import { recruiterAPI } from '../services/api';
import {
  BriefcaseIcon,
  UsersIcon,
  CheckCircleIcon,
  TargetIcon,
  PlusIcon,
  SparklesIcon,
  ArrowRightIcon,
  AlertCircleIcon,
  RefreshCwIcon,
  BuildingIcon
} from './Icons';
import { Card, StatCard } from './ui/Card';
import { AlertBanner } from './ui/FormControls';
import { DashboardSkeleton, EmptyState } from './ui/StateFeedback';

export const RecruiterDashboardOverview = ({
  setActiveTab,
  onSelectJobApplicants,
  onSelectCompanyApplicants
}) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState(null);
  const [actionSuccess, setActionSuccess] = useState('');

  const fetchDashboard = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const res = await recruiterAPI.getDashboard();
      setData(res);
    } catch (err) {
      if (!silent) setError(err.message || 'Failed to load recruiter dashboard');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard(false);
    const handleFocus = () => fetchDashboard(true);
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [fetchDashboard]);

  const handleQuickStatusUpdate = async (applicationId, newStatus) => {
    setUpdatingId(applicationId);
    setActionSuccess('');
    setError('');
    try {
      await recruiterAPI.updateApplicationStatus(
        applicationId,
        newStatus,
        `Updated via Overview quick-action to ${newStatus}`
      );
      setActionSuccess(`Candidate status updated to ${newStatus}!`);
      const refreshed = await recruiterAPI.getDashboard();
      setData(refreshed);
    } catch (err) {
      setError(err.message || 'Failed to update candidate status');
    } finally {
      setUpdatingId(null);
      setTimeout(() => setActionSuccess(''), 3500);
    }
  };

  if (loading) {
    return <DashboardSkeleton label="Loading recruiter analytics & metrics..." />;
  }

  if (error && !data) {
    return (
      <div className="section-container">
        <EmptyState
          icon={BriefcaseIcon}
          title="Unable to Load Recruiter Dashboard"
          description={error}
          action={
            <button type="button" className="btn btn-primary" onClick={fetchDashboard}>
              <RefreshCwIcon size={16} /> Retry
            </button>
          }
        />
      </div>
    );
  }

  const {
    recruiter = {},
    companies = [],
    metrics = {},
    recentApplicants = [],
    recentJobs = []
  } = data || {};

  return (
    <div className="section-container">
      {/* Welcome Banner */}
      <div className="welcome-banner recruiter-welcome-banner">
        <div className="welcome-content">
          <span className="welcome-badge">Hiring Command Center</span>
          <h2>Welcome back, {recruiter.name || 'Recruiter'}!</h2>
          <p className="welcome-headline text-secondary">
            Manage your openings at <strong>{recruiter.companyName || 'your company'}</strong>, review applicants ranked by AI Match Score, and accelerate hiring decisions.
          </p>
          <div className="welcome-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setActiveTab('jobs')}
            >
              <PlusIcon size={16} />
              <span>Post New Job</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setActiveTab('applicants')}
            >
              <UsersIcon size={16} />
              <span>Received Applications</span>
            </button>
          </div>
        </div>
        <div className="welcome-graphic">
          <BriefcaseIcon size={64} className="text-accent" />
        </div>
      </div>

      <AlertBanner
        type="success"
        message={actionSuccess}
        onDismiss={() => setActionSuccess('')}
      />

      {error && (
        <AlertBanner
          type="error"
          message={error}
          onDismiss={() => setError('')}
        />
      )}

      {/* KPI Metric Cards */}
      <div className="metrics-grid">
        <StatCard
          icon={BriefcaseIcon}
          iconVariant="blue"
          label="Active Job Openings"
          value={metrics.activeJobs || 0}
          subtext={`${metrics.totalJobs || 0} Total Listings Posted`}
          onClick={() => setActiveTab('jobs')}
        />
        <StatCard
          icon={UsersIcon}
          iconVariant="purple"
          label="Total Applicants"
          value={metrics.totalApplicants || 0}
          subtext={`${metrics.selectedCandidates || 0} Selected`}
          onClick={() => setActiveTab('applicants')}
        />
        <StatCard
          icon={CheckCircleIcon}
          iconVariant="green"
          label="Shortlisted Talent"
          value={metrics.shortlistedCandidates || 0}
          subtext={`${metrics.rejectedCandidates || 0} Rejected`}
          onClick={() => setActiveTab('applicants')}
        />
        <StatCard
          icon={TargetIcon}
          iconVariant="amber"
          label="Avg. Match Score"
          value={`${metrics.averageMatchScore || 0}%`}
          subtext="AI Candidate Fit Rating"
        />
      </div>

      {/* My Companies Quick Access */}
      {companies.length > 0 && (
        <Card>
          <div className="card-header-flex">
            <div>
              <h3>Your Companies ({companies.length})</h3>
              <p className="text-xs text-secondary">
                Click any company to view candidates who applied to it, or add another company in Company Profile
              </p>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setActiveTab('company')}
            >
              <BuildingIcon size={14} /> Manage / Add Company
            </button>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
            {companies.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  if (onSelectCompanyApplicants) {
                    onSelectCompanyApplicants(c);
                  } else {
                    setActiveTab('applicants');
                  }
                }}
                style={{
                  flex: '1 1 220px',
                  maxWidth: '320px',
                  textAlign: 'left',
                  padding: '12px 14px',
                  borderRadius: '10px',
                  border: '1px solid var(--border)',
                  background: 'var(--surface-subtle)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px'
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: '0.94rem', color: 'var(--text-h)' }} className="text-truncate">
                    {c.name}
                  </div>
                  <div className="text-xs text-muted">
                    {c.activeJobsCount ?? c.jobsCount ?? 0} open job{(c.activeJobsCount ?? c.jobsCount ?? 0) === 1 ? '' : 's'}
                  </div>
                </div>
                <span className="badge-count" style={{ flexShrink: 0 }}>
                  {c.applicantsCount || 0} Applied
                </span>
              </button>
            ))}
          </div>
        </Card>
      )}

      {/* Main Grid: Recent Applicants & Active Openings */}
      <div className="dashboard-columns">
        {/* Recent Applicants */}
        <Card>
          <div className="card-header-flex">
            <div>
              <h3>Recent Candidates & AI Match Scores</h3>
              <p className="text-xs text-secondary">Screen top candidate matches across your active positions</p>
            </div>
            <button
              type="button"
              className="btn btn-link text-sm"
              onClick={() => setActiveTab('applicants')}
            >
              View All ({metrics.totalApplicants || 0}) <ArrowRightIcon size={14} />
            </button>
          </div>

          {recentApplicants.length === 0 ? (
            <EmptyState
              icon={UsersIcon}
              title="No Applicants Yet"
              description="Once candidates apply to your jobs, their resumes will be automatically parsed and scored by AI here."
            />
          ) : (
            <div className="dash-job-list">
              {recentApplicants.map((app) => {
                const score = app.matchScore || 70;
                let scoreBadgeClass = 'badge-score-high';
                if (score < 60) scoreBadgeClass = 'badge-score-low';
                else if (score < 80) scoreBadgeClass = 'badge-score-mid';

                return (
                  <div key={app.id} className="dash-job-item">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1 }}>
                      <div className="avatar-circle recruiter-avatar" style={{ width: '36px', height: '36px', fontSize: '0.88rem' }}>
                        {app.candidateName?.charAt(0) || 'C'}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div className="dash-job-title text-truncate">{app.candidateName}</div>
                        <div className="text-xs text-muted text-truncate">
                          Applied for <span className="text-accent">{app.jobTitle}</span>
                          {app.company ? <> • <strong>{app.company}</strong></> : null}
                        </div>
                      </div>
                    </div>

                    <div className="dash-job-right">
                      <span className={`match-badge ${scoreBadgeClass}`} title="AI Skills Match Percentage">
                        <SparklesIcon size={12} /> {score}% Match
                      </span>

                      <span className={`status-pill status-${app.status === 'applied' || app.status === 'under_review' ? 'pending' : (app.status || 'pending')}`}>
                        {app.statusLabel || (app.status === 'hired' ? 'Selected' : (app.status === 'applied' || app.status === 'under_review' ? 'Pending' : (app.status || 'Pending')))}
                      </span>

                      <div style={{ display: 'flex', gap: '4px' }}>
                        {app.status !== 'shortlisted' && (
                          <button
                            type="button"
                            className="btn-icon"
                            title="Shortlist Candidate"
                            aria-label={`Shortlist ${app.candidateName}`}
                            disabled={updatingId === app.id}
                            onClick={() => handleQuickStatusUpdate(app.id, 'shortlisted')}
                            style={{ color: 'var(--success)', borderColor: 'var(--success-border)' }}
                          >
                            <CheckCircleIcon size={14} />
                          </button>
                        )}
                        {app.status !== 'selected' && app.status !== 'hired' && (
                          <button
                            type="button"
                            className="btn-icon"
                            title="Select Candidate"
                            aria-label={`Select ${app.candidateName}`}
                            disabled={updatingId === app.id}
                            onClick={() => handleQuickStatusUpdate(app.id, 'selected')}
                            style={{ color: 'var(--accent)', borderColor: 'var(--accent-border)' }}
                          >
                            <SparklesIcon size={14} />
                          </button>
                        )}
                        {app.status !== 'rejected' && (
                          <button
                            type="button"
                            className="btn-icon"
                            title="Reject Candidate"
                            aria-label={`Reject ${app.candidateName}`}
                            disabled={updatingId === app.id}
                            onClick={() => handleQuickStatusUpdate(app.id, 'rejected')}
                            style={{ color: 'var(--danger)', borderColor: 'var(--danger-border)' }}
                          >
                            <AlertCircleIcon size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Active Job Openings */}
        <Card>
          <div className="card-header-flex">
            <div>
              <h3>Active Openings</h3>
              <p className="text-xs text-secondary">Your published career listings</p>
            </div>
            <button
              type="button"
              className="btn btn-link text-sm"
              onClick={() => setActiveTab('jobs')}
            >
              Manage All <ArrowRightIcon size={14} />
            </button>
          </div>

          {recentJobs.length === 0 ? (
            <EmptyState
              icon={BriefcaseIcon}
              title="No Jobs Posted Yet"
              description="Post your first open position to start sourcing matching applicants."
              action={
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setActiveTab('jobs')}
                >
                  <PlusIcon size={14} /> Post a Job
                </button>
              }
            />
          ) : (
            <div className="dash-job-list">
              {recentJobs.map((job) => (
                <div
                  key={job.id}
                  style={{
                    padding: '14px',
                    borderRadius: '10px',
                    border: '1px solid var(--border)',
                    background: 'var(--surface-subtle)'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', marginBottom: '6px' }}>
                    <h4 style={{ fontSize: '0.96rem', fontWeight: 700 }}>{job.title}</h4>
                    <span className={`status-pill status-${job.status}`}>{job.status}</span>
                  </div>

                  <div className="text-xs text-muted" style={{ marginBottom: '10px' }}>
                    {job.company ? <strong>{job.company} • </strong> : null}
                    {job.location} • {job.jobType}
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <span className="text-xs text-accent" style={{ fontWeight: 600 }}>
                      {job.applicantsCount || 0} candidate applications
                    </span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        if (onSelectJobApplicants) {
                          onSelectJobApplicants(job.id);
                        } else {
                          setActiveTab('applicants');
                        }
                      }}
                    >
                      View Matches
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};

export default RecruiterDashboardOverview;
