import React, { useState, useEffect, useCallback } from 'react';
import { candidateAPI } from '../services/api';
import { BriefcaseIcon, ArrowRightIcon, MapPinIcon, SearchIcon, RefreshCwIcon } from './Icons';
import ApplicationStatusTracker from './ApplicationStatusTracker';
import { DataTable } from './ui/DataTable';
import { EmptyState, TableSkeleton } from './ui/StateFeedback';

export const AppliedJobsSection = ({ onNavigateToJobs }) => {
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedAppId, setSelectedAppId] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const fetchApplications = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await candidateAPI.getApplications();
      if (res.applications) {
        setApplications(res.applications);
      }
    } catch (err) {
      setError(err.message || 'Failed to load submitted applications.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchApplications();
  }, [fetchApplications]);

  const counts = {
    all: applications.length,
    applied: applications.filter((a) => a.status === 'applied').length,
    shortlisted: applications.filter((a) => a.status === 'shortlisted').length,
    rejected: applications.filter((a) => a.status === 'rejected').length,
    selected: applications.filter((a) => a.status === 'selected' || a.status === 'hired').length
  };

  const filteredApplications = applications.filter((app) => {
    const q = searchQuery.toLowerCase().trim();
    const matchesSearch =
      !q ||
      app.jobTitle.toLowerCase().includes(q) ||
      app.company.toLowerCase().includes(q) ||
      (app.location && app.location.toLowerCase().includes(q));

    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'selected'
        ? app.status === 'selected' || app.status === 'hired'
        : app.status === statusFilter);

    return matchesSearch && matchesStatus;
  });

  const columns = [
    {
      key: 'jobTitle',
      label: 'Job Title & Company',
      sortable: true,
      sortValue: (row) => row.jobTitle,
      render: (app) => (
        <div className="table-job-info">
          <span className="table-job-title">{app.jobTitle}</span>
          <span className="table-job-company">{app.company}</span>
        </div>
      )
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
      key: 'matchScore',
      label: 'Match Score',
      sortable: true,
      sortValue: (row) => row.matchScore || 0,
      render: (app) => <span className="match-score-pill">{app.matchScore}%</span>
    },
    {
      key: 'appliedAt',
      label: 'Applied On',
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
      key: 'status',
      label: 'Current Status',
      sortable: true,
      sortValue: (row) => row.status,
      render: (app) => {
        const canonicalStatus = app.status === 'hired' ? 'selected' : app.status;
        const displayLabel =
          app.statusLabel ||
          (canonicalStatus === 'selected'
            ? 'Selected'
            : canonicalStatus.charAt(0).toUpperCase() + canonicalStatus.slice(1).replace('_', ' '));
        return <span className={`status-pill status-${canonicalStatus}`}>{displayLabel}</span>;
      }
    },
    {
      key: 'action',
      label: 'Action',
      align: 'right',
      render: (app) => (
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setSelectedAppId(app.id)}
        >
          Track Progress
        </button>
      )
    }
  ];

  if (loading) {
    return (
      <div className="section-container">
        <div className="section-header">
          <div>
            <h2>Applied Jobs & Status Tracker</h2>
            <p className="text-secondary">
              Monitor real-time status across all 4 stages: Applied, Shortlisted, Rejected, and Selected.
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
          title="Unable to Load Applications"
          description={error}
          action={
            <button type="button" className="btn btn-primary" onClick={fetchApplications}>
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
          <h2>Applied Jobs & Status Tracker</h2>
          <p className="text-secondary">
            Monitor real-time status across all 4 stages: Applied, Shortlisted, Rejected, and Selected.
          </p>
        </div>
        <span className="badge-count">
          {applications.length} {applications.length === 1 ? 'Application' : 'Applications'}
        </span>
      </div>

      {applications.length === 0 ? (
        <EmptyState
          icon={BriefcaseIcon}
          title="No Applications Submitted Yet"
          description="Browse our AI-recommended jobs to apply with your uploaded resume and track your application journey."
          action={
            <button type="button" className="btn btn-primary" onClick={onNavigateToJobs}>
              Browse Recommended Jobs <ArrowRightIcon size={16} />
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
                  { id: 'applied', label: `Applied (${counts.applied})` },
                  { id: 'shortlisted', label: `Shortlisted (${counts.shortlisted})` },
                  { id: 'selected', label: `Selected (${counts.selected})` },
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
                  placeholder="Search applied roles..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  aria-label="Search applied jobs"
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
