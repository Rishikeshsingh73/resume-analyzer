import React, { useState, useEffect, useCallback } from 'react';
import { candidateAPI, resolveAssetUrl } from '../services/api';
import { BriefcaseIcon, ArrowRightIcon, MapPinIcon, SearchIcon, RefreshCwIcon } from './Icons';
import ApplicationStatusTracker from './ApplicationStatusTracker';
import { DataTable } from './ui/DataTable';
import { EmptyState, TableSkeleton } from './ui/StateFeedback';

const getCanonicalStatus = (status = 'pending') => {
  const s = String(status).toLowerCase();
  if (s === 'applied' || s === 'under_review' || s === 'pending') return 'pending';
  if (s === 'shortlisted') return 'shortlisted';
  if (s === 'rejected') return 'rejected';
  if (s === 'selected' || s === 'hired') return 'selected';
  return s;
};

const getStatusLabel = (status = 'pending') => {
  const c = getCanonicalStatus(status);
  if (c === 'pending') return 'Pending';
  if (c === 'shortlisted') return 'Shortlisted';
  if (c === 'rejected') return 'Rejected';
  if (c === 'selected') return 'Selected';
  return c.charAt(0).toUpperCase() + c.slice(1);
};

export const AppliedJobsSection = ({ onNavigateToJobs }) => {
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedAppId, setSelectedAppId] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const fetchApplications = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      setError('');
      const res = await candidateAPI.getApplications();
      if (res.applications) {
        setApplications(res.applications);
      }
    } catch (err) {
      if (!silent) setError(err.message || 'Failed to load your applications.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchApplications(false);

    // Auto-refresh on window focus and every 10 seconds so recruiter status changes appear automatically
    const handleFocus = () => fetchApplications(true);
    window.addEventListener('focus', handleFocus);
    const intervalId = setInterval(() => fetchApplications(true), 10000);

    return () => {
      window.removeEventListener('focus', handleFocus);
      clearInterval(intervalId);
    };
  }, [fetchApplications]);

  const counts = {
    all: applications.length,
    pending: applications.filter((a) => getCanonicalStatus(a.status) === 'pending').length,
    shortlisted: applications.filter((a) => getCanonicalStatus(a.status) === 'shortlisted').length,
    rejected: applications.filter((a) => getCanonicalStatus(a.status) === 'rejected').length
  };

  const filteredApplications = applications.filter((app) => {
    const q = searchQuery.toLowerCase().trim();
    const matchesSearch =
      !q ||
      (app.jobTitle || '').toLowerCase().includes(q) ||
      (app.company || '').toLowerCase().includes(q) ||
      (app.location && app.location.toLowerCase().includes(q));

    const cStatus = getCanonicalStatus(app.status);
    const matchesStatus = statusFilter === 'all' || cStatus === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const columns = [
    {
      key: 'company',
      label: 'Company & Job Title',
      sortable: true,
      sortValue: (row) => row.jobTitle,
      render: (app) => {
        const logoUrl = resolveAssetUrl(app.companyLogo);
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div className="company-logo-preview-box small">
              {logoUrl ? (
                <img src={logoUrl} alt={app.company} className="company-logo-img" />
              ) : (
                <span className="company-logo-monogram">
                  {app.company ? app.company.charAt(0).toUpperCase() : 'C'}
                </span>
              )}
            </div>
            <div className="table-job-info">
              <span className="table-job-title">{app.jobTitle}</span>
              <span className="table-job-company">{app.company}</span>
            </div>
          </div>
        );
      }
    },
    {
      key: 'location',
      label: 'Location',
      sortable: true,
      sortValue: (row) => row.location || 'Remote',
      render: (app) => (
        <span className="text-sm text-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
          <MapPinIcon size={13} /> {app.location || 'Remote'}
        </span>
      )
    },
    {
      key: 'appliedAt',
      label: 'Application Date',
      sortable: true,
      sortValue: (row) => new Date(row.appliedAt || 0).getTime(),
      render: (app) => (
        <span className="text-sm">
          {new Date(app.appliedAt).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            year: 'numeric'
          })}
        </span>
      )
    },
    {
      key: 'matchScore',
      label: 'AI Match Score',
      sortable: true,
      sortValue: (row) => row.matchScore || 0,
      render: (app) => <span className="match-score-pill">{app.matchScore}%</span>
    },
    {
      key: 'status',
      label: 'Application Status',
      sortable: true,
      sortValue: (row) => getCanonicalStatus(row.status),
      render: (app) => {
        const cStatus = getCanonicalStatus(app.status);
        return (
          <span className={`status-pill status-${cStatus}`}>
            {getStatusLabel(cStatus)}
          </span>
        );
      }
    },
    {
      key: 'action',
      label: 'Details',
      align: 'right',
      render: (app) => (
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setSelectedAppId(app.id)}
        >
          Track Status
        </button>
      )
    }
  ];

  if (loading) {
    return (
      <div className="section-container">
        <div className="section-header">
          <div>
            <h2>My Applications</h2>
            <p className="text-secondary">
              Track your submitted applications and real-time recruiter decisions (Pending, Shortlisted, or Rejected).
            </p>
          </div>
        </div>
        <TableSkeleton rows={5} columns={6} />
      </div>
    );
  }

  if (error && applications.length === 0) {
    return (
      <div className="section-container">
        <EmptyState
          icon={BriefcaseIcon}
          title="Unable to Load My Applications"
          description={error}
          action={
            <button type="button" className="btn btn-primary" onClick={() => fetchApplications(false)}>
              <RefreshCwIcon size={16} /> Retry
            </button>
          }
        />
      </div>
    );
  }

  return (
    <div className="section-container">
      <div className="section-header">
        <div>
          <h2>My Applications</h2>
          <p className="text-secondary">
            Automatically updated with recruiter decisions across Pending, Shortlisted, and Rejected statuses.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => fetchApplications(false)}
          >
            <RefreshCwIcon size={14} /> Refresh
          </button>
          <span className="badge-count">
            {applications.length} {applications.length === 1 ? 'Application' : 'Applications'}
          </span>
        </div>
      </div>

      {applications.length === 0 ? (
        <EmptyState
          icon={BriefcaseIcon}
          title="No Applications Submitted Yet"
          description="Browse Available Jobs to apply with your uploaded resume and track your application status here."
          action={
            <button type="button" className="btn btn-primary" onClick={onNavigateToJobs}>
              Browse Available Jobs <ArrowRightIcon size={16} />
            </button>
          }
        />
      ) : (
        <DataTable
          columns={columns}
          data={filteredApplications}
          keyField="id"
          initialSort={{ key: 'appliedAt', direction: 'desc' }}
          emptyTitle="No Matching Applications"
          emptyDescription="No submitted applications match your current status filter or search query."
          emptyAction={
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setStatusFilter('all');
                setSearchQuery('');
              }}
            >
              Reset Filters
            </button>
          }
          footerText={`Showing ${filteredApplications.length} of ${applications.length} applications`}
          toolbar={
            <>
              <div className="role-switch-pills">
                {[
                  { id: 'all', label: `All (${counts.all})` },
                  { id: 'pending', label: `Pending (${counts.pending})` },
                  { id: 'shortlisted', label: `Shortlisted (${counts.shortlisted})` },
                  { id: 'rejected', label: `Rejected (${counts.rejected})` }
                ].map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    className={`role-pill-btn ${statusFilter === st.id ? 'active' : ''}`}
                    onClick={() => setStatusFilter(st.id)}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              <div className="search-input-wrap" style={{ flex: '0 1 260px', padding: '7px 12px' }}>
                <SearchIcon size={15} className="text-muted" />
                <input
                  type="text"
                  placeholder="Search company or job title..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  aria-label="Search my applications"
                />
              </div>
            </>
          }
        />
      )}

      {selectedAppId && (
        <ApplicationStatusTracker
          applicationId={selectedAppId}
          onClose={() => setSelectedAppId(null)}
        />
      )}
    </div>
  );
};

export default AppliedJobsSection;
