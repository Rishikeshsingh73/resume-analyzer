import React, { useState, useEffect, useCallback } from 'react';
import { recruiterAPI } from '../services/api';
import {
  UsersIcon,
  SparklesIcon,
  CheckCircleIcon,
  XCircleIcon,
  SearchIcon,
  BriefcaseIcon,
  FileTextIcon,
  EyeIcon,
  LayoutGridIcon,
  ListIcon,
  RefreshCwIcon,
  BuildingIcon
} from './Icons';
import { Card } from './ui/Card';
import { DataTable } from './ui/DataTable';
import { AlertBanner, FormField, ButtonSpinner } from './ui/FormControls';
import { CardsSkeleton, TableSkeleton, EmptyState } from './ui/StateFeedback';
import { Modal } from './ui/Modal';

const NOTES_MAX_LENGTH = 1000;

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

export const ApplicantsSection = ({ selectedJobId = null, selectedCompanyId = null }) => {
  const [applicants, setApplicants] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [viewMode, setViewMode] = useState('cards');

  // Filters
  const [companyFilter, setCompanyFilter] = useState(selectedCompanyId || 'all');
  const [jobFilter, setJobFilter] = useState(selectedJobId || 'all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Candidate Detail Modal
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [selectedApplicant, setSelectedApplicant] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [modalError, setModalError] = useState('');
  const [recruiterNotes, setRecruiterNotes] = useState('');
  const [notesError, setNotesError] = useState('');
  const [updatingId, setUpdatingId] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);

  useEffect(() => {
    setCompanyFilter(selectedCompanyId || 'all');
  }, [selectedCompanyId]);

  useEffect(() => {
    setJobFilter(selectedJobId || 'all');
  }, [selectedJobId]);

  const fetchApplicantsAndJobs = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const [appRes, jobRes, compRes] = await Promise.all([
        recruiterAPI.getApplicants({
          jobId: jobFilter !== 'all' ? jobFilter : undefined,
          companyId: companyFilter !== 'all' ? companyFilter : undefined
        }),
        recruiterAPI.getJobs(),
        recruiterAPI.getCompanies().catch(() => ({ companies: [] }))
      ]);
      setApplicants(appRes.applicants || []);
      setJobs(jobRes.jobs || []);
      setCompanies(compRes.companies || []);
    } catch (err) {
      if (!silent) setError(err.message || 'Failed to fetch received applications');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [jobFilter, companyFilter]);

  useEffect(() => {
    fetchApplicantsAndJobs(false);
    const handleFocus = () => fetchApplicantsAndJobs(true);
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [fetchApplicantsAndJobs]);

  const handleUpdateStatus = async (applicationId, newStatus, customNotes = null) => {
    const notesToSave = customNotes !== null ? customNotes : recruiterNotes;
    if (notesToSave && notesToSave.length > NOTES_MAX_LENGTH) {
      setNotesError(`Evaluation notes must be ${NOTES_MAX_LENGTH} characters or fewer.`);
      return;
    }

    setUpdatingId(applicationId);
    setError('');
    setModalError('');
    setSuccess('');

    try {
      await recruiterAPI.updateApplicationStatus(applicationId, newStatus, notesToSave);
      const label = getStatusLabel(newStatus);
      setSuccess(`Application marked as ${label} and saved to database.`);

      setApplicants((prev) =>
        prev.map((a) =>
          a.id === applicationId
            ? { ...a, status: newStatus, statusLabel: label, recruiterNotes: notesToSave }
            : a
        )
      );

      if (selectedApplicant && selectedApplicant.id === applicationId) {
        setSelectedApplicant((prev) => ({
          ...prev,
          status: newStatus,
          statusLabel: label,
          recruiterNotes: notesToSave
        }));
      }
    } catch (err) {
      const msg = err.message || 'Failed to update application status';
      if (detailModalOpen) {
        setModalError(msg);
      } else {
        setError(msg);
      }
    } finally {
      setUpdatingId(null);
      setTimeout(() => setSuccess(''), 4000);
    }
  };

  const handleViewResume = async (appId, fileName = 'resume.pdf') => {
    setDownloadingId(appId);
    setError('');
    try {
      const blob = await recruiterAPI.downloadApplicantResume(appId);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', fileName);
      link.setAttribute('target', '_blank');
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => window.URL.revokeObjectURL(url), 5000);
    } catch (err) {
      setError(err.message || 'Unable to download candidate resume');
    } finally {
      setDownloadingId(null);
    }
  };

  const openApplicantDetail = async (appId) => {
    setDetailLoading(true);
    setDetailModalOpen(true);
    setModalError('');
    setNotesError('');
    try {
      const res = await recruiterAPI.getApplicationDetail(appId);
      setSelectedApplicant(res.application);
      setRecruiterNotes(res.application?.recruiterNotes || '');
    } catch (err) {
      setModalError(err.message || 'Failed to load application detail');
    } finally {
      setDetailLoading(false);
    }
  };

  const counts = {
    all: applicants.length,
    pending: applicants.filter((a) => getCanonicalStatus(a.status) === 'pending').length,
    shortlisted: applicants.filter((a) => getCanonicalStatus(a.status) === 'shortlisted').length,
    rejected: applicants.filter((a) => getCanonicalStatus(a.status) === 'rejected').length
  };

  const filteredApplicants = applicants.filter((app) => {
    const cStatus = getCanonicalStatus(app.status);
    if (statusFilter !== 'all' && cStatus !== statusFilter) {
      return false;
    }
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      (app.candidateName || '').toLowerCase().includes(q) ||
      (app.candidateEmail || '').toLowerCase().includes(q) ||
      (app.jobTitle || '').toLowerCase().includes(q) ||
      (app.company || '').toLowerCase().includes(q) ||
      (app.candidateSkills || app.matchedSkills || []).some((s) => s.toLowerCase().includes(q))
    );
  });

  const getScoreMeta = (score = 0) => {
    if (score < 60) return { badgeClass: 'badge-score-low', label: 'Basic Match' };
    if (score < 80) return { badgeClass: 'badge-score-mid', label: 'Good Match' };
    return { badgeClass: 'badge-score-high', label: 'Strong Match' };
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  };

  const applicantColumns = [
    {
      key: 'candidateName',
      label: 'Candidate',
      sortable: true,
      sortValue: (row) => row.candidateName,
      render: (app) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div className="avatar-circle recruiter-avatar" style={{ width: '34px', height: '34px', fontSize: '0.84rem' }}>
            {app.candidateName?.charAt(0) || 'C'}
          </div>
          <div className="table-job-info">
            <span className="table-job-title">{app.candidateName}</span>
            <span className="text-xs text-muted">{app.candidateEmail}</span>
          </div>
        </div>
      )
    },
    {
      key: 'jobTitle',
      label: 'Applied Job Title',
      sortable: true,
      sortValue: (row) => row.jobTitle,
      render: (app) => (
        <div className="table-job-info">
          <span className="text-sm" style={{ fontWeight: 600, color: 'var(--text-h)' }}>{app.jobTitle}</span>
          <span className="text-xs text-muted">
            {app.company ? `${app.company} • ` : ''}{formatDate(app.appliedAt)}
          </span>
        </div>
      )
    },
    {
      key: 'matchScore',
      label: 'AI Match %',
      sortable: true,
      sortValue: (row) => row.matchScore || 0,
      render: (app) => {
        const score = app.matchScore ?? 0;
        const { badgeClass } = getScoreMeta(score);
        return (
          <span className={`match-badge ${badgeClass}`}>
            <SparklesIcon size={12} /> {score}%
          </span>
        );
      }
    },
    {
      key: 'candidateSkills',
      label: 'Skills & Resume',
      render: (app) => {
        const skills = app.candidateSkills?.length ? app.candidateSkills : (app.matchedSkills || []);
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxWidth: '250px' }}>
            <div className="skills-cloud">
              {skills.slice(0, 3).map((sk, i) => (
                <span key={i} className="skill-tag-sm skill-tag-matched">
                  {sk}
                </span>
              ))}
              {skills.length > 3 && (
                <span className="text-xs text-muted">+{skills.length - 3}</span>
              )}
            </div>
            <button
              type="button"
              className="btn-link text-xs"
              disabled={downloadingId === app.id}
              onClick={() => handleViewResume(app.id, app.resumeFileName)}
            >
              <FileTextIcon size={12} />
              <span>{downloadingId === app.id ? 'Downloading...' : (app.resumeFileName || 'Download Resume')}</span>
            </button>
          </div>
        );
      }
    },
    {
      key: 'status',
      label: 'Status',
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
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (app) => {
        const cStatus = getCanonicalStatus(app.status);
        const isUpdating = updatingId === app.id;
        return (
          <div style={{ display: 'inline-flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => openApplicantDetail(app.id)}
            >
              <EyeIcon size={13} /> Details
            </button>
            <button
              type="button"
              className={`btn btn-sm ${cStatus === 'shortlisted' ? 'btn-shortlist-active' : 'btn-shortlist'}`}
              disabled={isUpdating || cStatus === 'shortlisted'}
              onClick={() => handleUpdateStatus(app.id, 'shortlisted')}
            >
              <CheckCircleIcon size={13} /> Shortlist
            </button>
            <button
              type="button"
              className={`btn btn-sm ${cStatus === 'rejected' ? 'btn-danger' : 'btn-reject'}`}
              disabled={isUpdating || cStatus === 'rejected'}
              onClick={() => handleUpdateStatus(app.id, 'rejected')}
            >
              <XCircleIcon size={13} /> Reject
            </button>
          </div>
        );
      }
    }
  ];

  const resetFilters = () => {
    setCompanyFilter('all');
    setJobFilter('all');
    setStatusFilter('all');
    setSearchQuery('');
  };

  return (
    <div className="section-container">
      <div className="section-header">
        <div>
          <h2>Received Applications</h2>
          <p className="text-secondary">
            Review candidates who applied to your job postings, inspect extracted skills, education, experience, and resumes, and shortlist or reject applicants.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={fetchApplicantsAndJobs}
            title="Refresh applications"
          >
            <RefreshCwIcon size={14} /> Refresh
          </button>
          <div className="view-toggle-group" role="group" aria-label="Applications view mode">
            <button
              type="button"
              className={`view-toggle-btn ${viewMode === 'cards' ? 'active' : ''}`}
              onClick={() => setViewMode('cards')}
            >
              <LayoutGridIcon size={14} /> Cards
            </button>
            <button
              type="button"
              className={`view-toggle-btn ${viewMode === 'table' ? 'active' : ''}`}
              onClick={() => setViewMode('table')}
            >
              <ListIcon size={14} /> Table
            </button>
          </div>
          <span className="badge-count">{filteredApplicants.length} Applications</span>
        </div>
      </div>

      <AlertBanner type="success" message={success} onDismiss={() => setSuccess('')} />
      <AlertBanner type="error" message={error} onDismiss={() => setError('')} />

      {/* Filter Toolbar */}
      <Card>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
          <div className="search-input-wrap">
            <SearchIcon size={17} className="text-muted" />
            <input
              type="text"
              placeholder="Search candidate name, company (e.g. Map My India), job title, or skills..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search received applications"
            />
          </div>

          {companies.length > 0 && (
            <div className="filter-select-group" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <BuildingIcon size={16} className="text-muted" />
              <select
                value={companyFilter}
                onChange={(e) => setCompanyFilter(e.target.value)}
                aria-label="Filter by company"
              >
                <option value="all">All Companies ({companies.length})</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.applicantsCount || 0})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="filter-select-group" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <BriefcaseIcon size={16} className="text-muted" />
            <select
              value={jobFilter}
              onChange={(e) => setJobFilter(e.target.value)}
              aria-label="Filter by job"
            >
              <option value="all">All Jobs ({jobs.length})</option>
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title}{j.company ? ` (${j.company})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="role-switch-pills" role="group" aria-label="Filter applications by status">
            {[
              { id: 'all', label: `All Applications (${counts.all})` },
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
        </div>
      </Card>

      {/* Applicants Display */}
      {loading ? (
        viewMode === 'table' ? <TableSkeleton rows={5} columns={6} /> : <CardsSkeleton count={3} />
      ) : filteredApplicants.length === 0 ? (
        <EmptyState
          icon={UsersIcon}
          title="No Received Applications Found"
          description={
            searchQuery || companyFilter !== 'all' || jobFilter !== 'all' || statusFilter !== 'all'
              ? 'No applications match the current filter selection.'
              : 'When candidates apply to your active job postings, their applications, resumes, and AI match scores will appear here automatically.'
          }
          action={
            (companyFilter !== 'all' || jobFilter !== 'all' || statusFilter !== 'all' || searchQuery) && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={resetFilters}>
                Reset Filters
              </button>
            )
          }
        />
      ) : viewMode === 'table' ? (
        <DataTable
          columns={applicantColumns}
          data={filteredApplicants}
          keyField="id"
          initialSort={{ key: 'matchScore', direction: 'desc' }}
          footerText={`Showing ${filteredApplicants.length} of ${applicants.length} received applications`}
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {filteredApplicants.map((app) => {
            const score = app.matchScore ?? 0;
            const { badgeClass, label: scoreLabel } = getScoreMeta(score);
            const cStatus = getCanonicalStatus(app.status);
            const isUpdating = updatingId === app.id;
            const skills = app.candidateSkills?.length ? app.candidateSkills : (app.matchedSkills || []);
            const education = Array.isArray(app.candidateEducation) ? app.candidateEducation : [];
            const experience = Array.isArray(app.candidateExperience) ? app.candidateExperience : [];

            return (
              <Card key={app.id} className="received-application-card">
                <div className="received-app-top">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: '220px' }}>
                    <div className="avatar-circle recruiter-avatar" style={{ width: '44px', height: '44px', fontSize: '1.05rem' }}>
                      {app.candidateName?.charAt(0) || 'C'}
                    </div>
                    <div>
                      <h3 style={{ fontSize: '1.08rem', marginBottom: '2px' }}>{app.candidateName}</h3>
                      <p className="text-xs text-muted">{app.candidateEmail}</p>
                      <p className="text-xs text-secondary" style={{ marginTop: '4px' }}>
                        Applied for: <strong className="text-accent">{app.jobTitle}</strong>
                        {app.company ? (
                          <> at <strong>{app.company}</strong></>
                        ) : null}{' '}
                        • {formatDate(app.appliedAt)}
                      </p>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <div className={`match-badge ${badgeClass}`}>
                      <SparklesIcon size={13} /> {score}% AI Match • {app.matchRating || scoreLabel}
                    </div>
                    <span className={`status-pill status-${cStatus}`}>
                      {getStatusLabel(cStatus)}
                    </span>
                  </div>
                </div>

                <div className="received-app-details-grid">
                  <div>
                    <span className="group-label">Candidate Skills</span>
                    {skills.length > 0 ? (
                      <div className="skills-cloud">
                        {skills.slice(0, 10).map((skill, sIdx) => {
                          const isMatched = (app.matchedSkills || []).some(
                            (ms) => ms.toLowerCase() === skill.toLowerCase()
                          );
                          return (
                            <span
                              key={sIdx}
                              className={`skill-tag-sm ${isMatched ? 'skill-tag-matched' : ''}`}
                            >
                              {isMatched ? '✓ ' : ''}{skill}
                            </span>
                          );
                        })}
                        {skills.length > 10 && (
                          <span className="text-xs text-muted">+{skills.length - 10} more</span>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-muted">No skills extracted</p>
                    )}
                  </div>

                  <div>
                    <span className="group-label">Education &amp; Experience</span>
                    <div className="text-xs text-secondary" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <div>
                        <strong>Education:</strong>{' '}
                        {education.length > 0 ? education.join(', ') : 'Not specified in resume'}
                      </div>
                      <div>
                        <strong>Experience:</strong>{' '}
                        {experience.length > 0 ? experience.slice(0, 2).join(' • ') : 'Not specified in resume'}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="received-app-footer">
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={downloadingId === app.id}
                      onClick={() => handleViewResume(app.id, app.resumeFileName)}
                    >
                      <FileTextIcon size={14} />
                      <span>
                        {downloadingId === app.id
                          ? 'Opening Resume...'
                          : `Resume: ${app.resumeFileName || 'Download'}`}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => openApplicantDetail(app.id)}
                    >
                      <EyeIcon size={14} />
                      <span>Full Evaluation</span>
                    </button>
                  </div>

                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className={`btn btn-sm ${cStatus === 'shortlisted' ? 'btn-shortlist-active' : 'btn-shortlist'}`}
                      disabled={isUpdating || cStatus === 'shortlisted'}
                      onClick={() => handleUpdateStatus(app.id, 'shortlisted')}
                    >
                      {isUpdating && updatingId === app.id && <ButtonSpinner />}
                      <CheckCircleIcon size={14} />
                      <span>Shortlist</span>
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${cStatus === 'rejected' ? 'btn-danger' : 'btn-reject'}`}
                      disabled={isUpdating || cStatus === 'rejected'}
                      onClick={() => handleUpdateStatus(app.id, 'rejected')}
                    >
                      <XCircleIcon size={14} />
                      <span>Reject</span>
                    </button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Detailed Applicant Review Modal */}
      <Modal
        open={detailModalOpen}
        onClose={() => !updatingId && setDetailModalOpen(false)}
        title={selectedApplicant?.candidate?.name || 'Candidate Evaluation'}
        subtitle={
          selectedApplicant
            ? `${selectedApplicant.job?.title || 'Role'} • ${selectedApplicant.candidate?.email}`
            : 'Evaluation Dossier'
        }
        size="lg"
      >
        {detailLoading ? (
          <div style={{ padding: '44px 16px', textAlign: 'center' }}>
            <div className="spinner-large"></div>
            <p className="text-secondary text-sm">Loading candidate evaluation dossier...</p>
          </div>
        ) : selectedApplicant ? (
          <div>
            <AlertBanner
              type="error"
              message={modalError}
              onDismiss={() => setModalError('')}
            />

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '12px',
                padding: '14px 16px',
                borderRadius: '10px',
                background: 'var(--surface-subtle)',
                border: '1px solid var(--border)',
                marginTop: modalError ? '12px' : 0,
                marginBottom: '18px'
              }}
            >
              <div>
                <span className="text-xs text-muted" style={{ textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Applied Position • {formatDate(selectedApplicant.appliedAt)}
                </span>
                <h4 style={{ marginTop: '2px' }}>
                  {selectedApplicant.job?.title} ({selectedApplicant.job?.company})
                </h4>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <div className="match-badge badge-score-high" style={{ fontSize: '0.92rem', padding: '5px 12px' }}>
                  <SparklesIcon size={15} /> {selectedApplicant.matchScore}% Match Score
                </div>
                <span className={`status-pill status-${getCanonicalStatus(selectedApplicant.status)}`}>
                  {getStatusLabel(selectedApplicant.status)}
                </span>
              </div>
            </div>

            <div style={{ marginBottom: '18px' }}>
              <h4 style={{ marginBottom: '10px', fontSize: '0.94rem' }}>Skills &amp; Competency Analysis</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div>
                  <span className="text-xs text-muted" style={{ display: 'block', marginBottom: '4px' }}>
                    Candidate Extracted Skills:
                  </span>
                  <div className="skills-cloud">
                    {(selectedApplicant.resume?.skills || []).map((skill, sIdx) => (
                      <span key={sIdx} className="skill-tag-sm skill-tag-matched">
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>

                {(selectedApplicant.missingSkills || []).length > 0 && (
                  <div>
                    <span className="text-xs text-muted" style={{ display: 'block', marginBottom: '4px' }}>
                      Missing Job Skills:
                    </span>
                    <div className="skills-cloud">
                      {selectedApplicant.missingSkills.map((skill, mIdx) => (
                        <span key={mIdx} className="skill-pill-amber" style={{ fontSize: '0.76rem', padding: '3px 8px' }}>
                          ✕ {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div style={{ marginBottom: '18px' }}>
              <h4 style={{ marginBottom: '8px', fontSize: '0.94rem' }}>Resume, Education &amp; Experience</h4>
              <div style={{ padding: '14px', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--surface-subtle)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <FileTextIcon size={16} className="text-accent" />
                    <span className="text-sm" style={{ fontWeight: 600 }}>
                      {selectedApplicant.resume?.fileName || 'candidate_resume.pdf'}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={downloadingId === selectedApplicant.id}
                    onClick={() => handleViewResume(selectedApplicant.id, selectedApplicant.resume?.fileName)}
                  >
                    <FileTextIcon size={14} />
                    <span>{downloadingId === selectedApplicant.id ? 'Downloading...' : 'Download Resume'}</span>
                  </button>
                </div>

                <div className="text-xs text-secondary" style={{ display: 'flex', flexDirection: 'column', gap: '6px', lineHeight: 1.5 }}>
                  <div>
                    <strong>Education:</strong>{' '}
                    {Array.isArray(selectedApplicant.resume?.education) && selectedApplicant.resume.education.length > 0
                      ? selectedApplicant.resume.education.join(', ')
                      : 'Not specified'}
                  </div>
                  <div>
                    <strong>Experience:</strong>{' '}
                    {Array.isArray(selectedApplicant.resume?.experience) && selectedApplicant.resume.experience.length > 0
                      ? selectedApplicant.resume.experience.join(' • ')
                      : 'Not specified'}
                  </div>
                </div>
              </div>
            </div>

            <div style={{ marginBottom: '18px' }}>
              <FormField
                id="recruiter-eval-notes"
                label="Recruiter Notes"
                error={notesError}
                charCount={recruiterNotes.length}
                maxLength={NOTES_MAX_LENGTH}
              >
                <textarea
                  id="recruiter-eval-notes"
                  rows={3}
                  className={notesError ? 'is-invalid' : ''}
                  placeholder="Add optional screening comments or interview feedback..."
                  value={recruiterNotes}
                  onChange={(e) => {
                    const val = e.target.value;
                    setRecruiterNotes(val);
                    if (val.length > NOTES_MAX_LENGTH) {
                      setNotesError(`Evaluation notes must be ${NOTES_MAX_LENGTH} characters or fewer.`);
                    } else if (notesError) {
                      setNotesError('');
                    }
                  }}
                />
              </FormField>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', borderTop: '1px solid var(--border)', paddingTop: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="text-xs text-muted">Status:</span>
                <span className={`status-pill status-${getCanonicalStatus(selectedApplicant.status)}`}>
                  {getStatusLabel(selectedApplicant.status)}
                </span>
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-shortlist btn-sm"
                  disabled={Boolean(updatingId)}
                  onClick={() => handleUpdateStatus(selectedApplicant.id, 'shortlisted', recruiterNotes)}
                >
                  {updatingId === selectedApplicant.id && <ButtonSpinner />}
                  <CheckCircleIcon size={14} />
                  <span>Shortlist</span>
                </button>
                <button
                  type="button"
                  className="btn btn-reject btn-sm"
                  disabled={Boolean(updatingId)}
                  onClick={() => handleUpdateStatus(selectedApplicant.id, 'rejected', recruiterNotes)}
                >
                  <XCircleIcon size={14} />
                  <span>Reject</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <AlertBanner type="error" message={modalError || 'Applicant details unavailable.'} />
        )}
      </Modal>
    </div>
  );
};

export default ApplicantsSection;
