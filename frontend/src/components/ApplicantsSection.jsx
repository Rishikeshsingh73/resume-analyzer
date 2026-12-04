import React, { useState, useEffect, useCallback } from 'react';
import { recruiterAPI } from '../services/api';
import {
  UsersIcon,
  SparklesIcon,
  CheckCircleIcon,
  AlertCircleIcon,
  SearchIcon,
  BriefcaseIcon,
  FileTextIcon,
  EyeIcon,
  LayoutGridIcon,
  ListIcon
} from './Icons';
import { Card } from './ui/Card';
import { DataTable } from './ui/DataTable';
import { AlertBanner, FormField, ButtonSpinner } from './ui/FormControls';
import { CardsSkeleton, TableSkeleton, EmptyState } from './ui/StateFeedback';
import { Modal } from './ui/Modal';

const NOTES_MAX_LENGTH = 1000;

export const ApplicantsSection = ({ selectedJobId = null }) => {
  const [applicants, setApplicants] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [viewMode, setViewMode] = useState('table'); // 'table' | 'cards'

  // Filters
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
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const fetchApplicantsAndJobs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [appRes, jobRes] = await Promise.all([
        recruiterAPI.getApplicants({
          jobId: jobFilter !== 'all' ? jobFilter : undefined,
          status: statusFilter !== 'all' ? statusFilter : undefined
        }),
        recruiterAPI.getJobs()
      ]);
      setApplicants(appRes.applicants || []);
      setJobs(jobRes.jobs || []);
    } catch (err) {
      setError(err.message || 'Failed to fetch applicants');
    } finally {
      setLoading(false);
    }
  }, [jobFilter, statusFilter]);

  useEffect(() => {
    fetchApplicantsAndJobs();
  }, [fetchApplicantsAndJobs]);

  const handleUpdateStatus = async (applicationId, newStatus, customNotes = null) => {
    const notesToSave = customNotes !== null ? customNotes : recruiterNotes;
    if (notesToSave && notesToSave.length > NOTES_MAX_LENGTH) {
      setNotesError(`Evaluation notes must be ${NOTES_MAX_LENGTH} characters or fewer.`);
      return;
    }

    setUpdatingStatus(true);
    setError('');
    setModalError('');
    setSuccess('');

    try {
      await recruiterAPI.updateApplicationStatus(applicationId, newStatus, notesToSave);
      setSuccess(`Candidate updated to "${newStatus.replace('_', ' ')}" successfully!`);

      setApplicants((prev) =>
        prev.map((a) =>
          a.id === applicationId
            ? { ...a, status: newStatus, recruiterNotes: notesToSave }
            : a
        )
      );

      if (selectedApplicant && selectedApplicant.id === applicationId) {
        setSelectedApplicant((prev) => ({
          ...prev,
          status: newStatus,
          recruiterNotes: notesToSave
        }));
      }
    } catch (err) {
      const msg = err.message || 'Failed to update candidate status';
      if (detailModalOpen) {
        setModalError(msg);
      } else {
        setError(msg);
      }
    } finally {
      setUpdatingStatus(false);
      setTimeout(() => setSuccess(''), 4000);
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
      setModalError(err.message || 'Failed to load applicant detail');
    } finally {
      setDetailLoading(false);
    }
  };

  const filteredApplicants = applicants.filter((app) => {
    const q = searchQuery.toLowerCase();
    return (
      app.candidateName.toLowerCase().includes(q) ||
      app.candidateEmail.toLowerCase().includes(q) ||
      app.jobTitle.toLowerCase().includes(q) ||
      (app.matchedSkills || []).some((s) => s.toLowerCase().includes(q))
    );
  });

  const getScoreMeta = (score = 70) => {
    if (score < 60) return { badgeClass: 'badge-score-low', label: 'Basic Match' };
    if (score < 80) return { badgeClass: 'badge-score-mid', label: 'Good Match' };
    return { badgeClass: 'badge-score-high', label: 'Exceptional Match' };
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
      label: 'Applied Role',
      sortable: true,
      sortValue: (row) => row.jobTitle,
      render: (app) => <span className="text-sm" style={{ fontWeight: 600 }}>{app.jobTitle}</span>
    },
    {
      key: 'matchScore',
      label: 'AI Match Score',
      sortable: true,
      sortValue: (row) => row.matchScore || 0,
      render: (app) => {
        const score = app.matchScore || 70;
        const { badgeClass } = getScoreMeta(score);
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <span className={`match-badge ${badgeClass}`}>
              <SparklesIcon size={12} /> {score}%
            </span>
            {app.skillMatchPercentage !== undefined && app.skillMatchPercentage !== null && (
              <span className="text-xs text-muted">{app.skillMatchPercentage}% skills</span>
            )}
          </div>
        );
      }
    },
    {
      key: 'matchedSkills',
      label: 'Top Matched Skills',
      render: (app) => (
        <div className="skills-cloud" style={{ maxWidth: '240px' }}>
          {(app.matchedSkills || []).slice(0, 3).map((sk, i) => (
            <span key={i} className="skill-tag-sm skill-tag-matched">
              {sk}
            </span>
          ))}
          {(app.matchedSkills || []).length > 3 && (
            <span className="text-xs text-muted">+{app.matchedSkills.length - 3}</span>
          )}
        </div>
      )
    },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      sortValue: (row) => row.status,
      render: (app) => (
        <span className={`status-pill status-${app.status}`}>
          {app.status === 'under_review' ? 'Under Review' : app.status}
        </span>
      )
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (app) => (
        <div style={{ display: 'inline-flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => openApplicantDetail(app.id)}
          >
            <EyeIcon size={14} /> Review
          </button>
          <button
            type="button"
            className="btn-icon"
            title="Shortlist"
            aria-label={`Shortlist ${app.candidateName}`}
            onClick={() => handleUpdateStatus(app.id, 'shortlisted')}
            style={{ color: 'var(--success)', borderColor: 'var(--success-border)' }}
          >
            <CheckCircleIcon size={14} />
          </button>
          <button
            type="button"
            className="btn-icon"
            title="Reject"
            aria-label={`Reject ${app.candidateName}`}
            onClick={() => handleUpdateStatus(app.id, 'rejected')}
            style={{ color: 'var(--danger)', borderColor: 'var(--danger-border)' }}
          >
            <AlertCircleIcon size={14} />
          </button>
        </div>
      )
    }
  ];

  const resetFilters = () => {
    setJobFilter('all');
    setStatusFilter('all');
    setSearchQuery('');
  };

  return (
    <div className="section-container">
      <div className="section-header">
        <div>
          <h2>Applicants & AI Match Scores</h2>
          <p className="text-secondary">
            Evaluate candidate applications ranked dynamically by resume skills alignment and screening benchmarks.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <div className="view-toggle-group" role="group" aria-label="Applicants view mode">
            <button
              type="button"
              className={`view-toggle-btn ${viewMode === 'table' ? 'active' : ''}`}
              onClick={() => setViewMode('table')}
            >
              <ListIcon size={14} /> Table
            </button>
            <button
              type="button"
              className={`view-toggle-btn ${viewMode === 'cards' ? 'active' : ''}`}
              onClick={() => setViewMode('cards')}
            >
              <LayoutGridIcon size={14} /> Cards
            </button>
          </div>
          <span className="badge-count">{filteredApplicants.length} Candidates</span>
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
              placeholder="Search candidate name, email, or skills..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search applicants"
            />
          </div>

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
                  {j.title}
                </option>
              ))}
            </select>
          </div>

          <div className="role-switch-pills">
            {[
              { id: 'all', label: 'All' },
              { id: 'applied', label: 'Applied' },
              { id: 'shortlisted', label: 'Shortlisted' },
              { id: 'rejected', label: 'Rejected' },
              { id: 'selected', label: 'Selected' }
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
          title="No Candidates Found"
          description={
            searchQuery || jobFilter !== 'all' || statusFilter !== 'all'
              ? 'No applicants match the current filter selection.'
              : 'Candidates who apply to your job postings will appear here, scored and ranked automatically.'
          }
          action={
            (jobFilter !== 'all' || statusFilter !== 'all' || searchQuery) && (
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
          footerText={`Showing ${filteredApplicants.length} of ${applicants.length} applicants`}
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {filteredApplicants.map((app) => {
            const score = app.matchScore || 70;
            const { badgeClass, label: scoreLabel } = getScoreMeta(score);

            return (
              <Card key={app.id} className="candidate-applicant-card">
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '8px' }}>
                    <div className="avatar-circle" style={{ width: '42px', height: '42px', fontSize: '1.05rem' }}>
                      {app.candidateName?.charAt(0) || 'C'}
                    </div>
                    <div>
                      <h4 style={{ fontSize: '1.02rem' }}>{app.candidateName}</h4>
                      <p className="text-xs text-muted">{app.candidateEmail}</p>
                    </div>
                  </div>
                  <div className="text-xs text-secondary" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <div>
                      Applied for: <strong className="text-accent">{app.jobTitle}</strong>
                    </div>
                    {app.candidatePhone && app.candidatePhone !== 'N/A' && (
                      <div className="text-muted">{app.candidatePhone}</div>
                    )}
                  </div>
                </div>

                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
                    <div className={`match-badge ${badgeClass}`}>
                      <SparklesIcon size={13} /> {score}% Match • {app.matchRating || scoreLabel}
                    </div>
                    {app.skillMatchPercentage !== undefined && app.skillMatchPercentage !== null && (
                      <span className="status-pill status-shortlisted">
                        {app.skillMatchPercentage}% Skills
                      </span>
                    )}
                    <span className={`status-pill status-${app.status}`}>
                      {app.status === 'under_review' ? 'Under Review' : app.status}
                    </span>
                  </div>

                  <div className="skills-cloud" style={{ marginBottom: '6px' }}>
                    <span className="text-xs text-muted" style={{ alignSelf: 'center' }}>Matches:</span>
                    {(app.matchedSkills || []).slice(0, 5).map((skill, sIdx) => (
                      <span key={sIdx} className="skill-tag-sm skill-tag-matched">
                        ✓ {skill}
                      </span>
                    ))}
                    {(app.matchedSkills || []).length > 5 && (
                      <span className="text-xs text-muted">+{app.matchedSkills.length - 5} more</span>
                    )}
                  </div>

                  {(app.missingSkills || []).length > 0 && (
                    <div className="skills-cloud">
                      <span className="text-xs text-muted" style={{ alignSelf: 'center' }}>Gaps:</span>
                      {app.missingSkills.slice(0, 3).map((skill, mIdx) => (
                        <span key={mIdx} className="skill-pill-amber" style={{ fontSize: '0.72rem', padding: '2px 7px' }}>
                          ✕ {skill}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: '140px' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => openApplicantDetail(app.id)}
                  >
                    <EyeIcon size={14} />
                    <span>View Profile</span>
                  </button>

                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className={`btn btn-sm ${app.status === 'shortlisted' ? 'btn-primary' : 'btn-secondary'}`}
                      style={{ flex: 1, color: app.status === 'shortlisted' ? '#fff' : 'var(--success)' }}
                      onClick={() => handleUpdateStatus(app.id, 'shortlisted')}
                    >
                      <CheckCircleIcon size={13} /> Shortlist
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${app.status === 'selected' || app.status === 'hired' ? 'btn-primary' : 'btn-secondary'}`}
                      style={{ flex: 1 }}
                      onClick={() => handleUpdateStatus(app.id, 'selected')}
                    >
                      <SparklesIcon size={13} /> Select
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${app.status === 'rejected' ? 'btn-danger' : 'btn-secondary'}`}
                      style={{ flex: 1, color: app.status === 'rejected' ? '#fff' : 'var(--danger)' }}
                      onClick={() => handleUpdateStatus(app.id, 'rejected')}
                    >
                      <AlertCircleIcon size={13} /> Reject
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
        onClose={() => !updatingStatus && setDetailModalOpen(false)}
        title={selectedApplicant?.candidate?.name || 'Candidate Evaluation'}
        subtitle={
          selectedApplicant
            ? `${selectedApplicant.candidate?.headline || 'Candidate Profile'} • ${selectedApplicant.candidate?.email}`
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
                  Position Applied
                </span>
                <h4 style={{ marginTop: '2px' }}>
                  {selectedApplicant.job?.title} ({selectedApplicant.job?.company})
                </h4>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                {selectedApplicant.skillMatchPercentage !== undefined && selectedApplicant.skillMatchPercentage !== null && (
                  <span className="status-pill status-shortlisted">
                    {selectedApplicant.skillMatchPercentage}% Skill Match
                  </span>
                )}
                <div className="match-badge badge-score-high" style={{ fontSize: '0.92rem', padding: '5px 12px' }}>
                  <SparklesIcon size={15} /> {selectedApplicant.matchScore}% Match Score
                </div>
              </div>
            </div>

            {selectedApplicant.matchBreakdown && (
              <div style={{ marginBottom: '18px', padding: '14px 16px', borderRadius: '10px', background: 'var(--surface-subtle)', border: '1px solid var(--border)' }}>
                <h4 style={{ marginBottom: '8px', fontSize: '0.92rem' }}>Explainable Match Score Breakdown</h4>
                {selectedApplicant.matchBreakdown.summary && (
                  <p className="text-xs text-secondary" style={{ marginBottom: '12px', lineHeight: 1.5 }}>
                    {selectedApplicant.matchBreakdown.summary}
                  </p>
                )}
                {Array.isArray(selectedApplicant.matchBreakdown.components) && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {selectedApplicant.matchBreakdown.components.map((comp) => {
                      const pct = comp.maxScore > 0 ? Math.min(100, (comp.score / comp.maxScore) * 100) : 0;
                      return (
                        <div key={comp.key}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', fontWeight: 600, marginBottom: '3px' }}>
                            <span>{comp.label} ({comp.weightPercentage}% weight)</span>
                            <span>{comp.score} / {comp.maxScore} pts ({comp.rawPercentage}%)</span>
                          </div>
                          <div className="progress-bar-bg">
                            <div className="progress-bar-fill fill-accent" style={{ width: `${pct}%` }}></div>
                          </div>
                          <p className="text-xs text-muted" style={{ marginTop: '2px' }}>{comp.details}</p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div style={{ marginBottom: '18px' }}>
              <h4 style={{ marginBottom: '10px', fontSize: '0.94rem' }}>Skills & Competency Analysis</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div>
                  <span className="text-xs text-muted" style={{ display: 'block', marginBottom: '4px' }}>
                    Directly Matched Job Skills:
                  </span>
                  <div className="skills-cloud">
                    {(selectedApplicant.matchedSkills || []).map((skill, sIdx) => (
                      <span key={sIdx} className="skill-tag-sm skill-tag-matched">
                        ✓ {skill}
                      </span>
                    ))}
                  </div>
                </div>

                {(selectedApplicant.missingSkills || []).length > 0 && (
                  <div>
                    <span className="text-xs text-muted" style={{ display: 'block', marginBottom: '4px' }}>
                      Missing Job Requirements:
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
              <h4 style={{ marginBottom: '8px', fontSize: '0.94rem' }}>Resume & Profile Details</h4>
              <div style={{ padding: '12px 14px', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--surface-subtle)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                  <FileTextIcon size={16} className="text-accent" />
                  <span className="text-sm" style={{ fontWeight: 600 }}>
                    {selectedApplicant.resume?.fileName || 'candidate_resume.pdf'}
                  </span>
                </div>
                <p className="text-xs text-secondary" style={{ lineHeight: 1.5 }}>
                  {selectedApplicant.resume?.experience ||
                    selectedApplicant.candidate?.bio ||
                    'Extracted skills and qualifications verified against ATS screener.'}
                </p>
              </div>
            </div>

            <div style={{ marginBottom: '18px' }}>
              <FormField
                id="recruiter-eval-notes"
                label="Recruiter Internal Feedback & Notes"
                error={notesError}
                charCount={recruiterNotes.length}
                maxLength={NOTES_MAX_LENGTH}
              >
                <textarea
                  id="recruiter-eval-notes"
                  rows={3}
                  className={notesError ? 'is-invalid' : ''}
                  placeholder="Add interview feedback, screening comments, or hiring timeline notes..."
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
                <span className={`status-pill status-${selectedApplicant.status}`}>
                  {selectedApplicant.status}
                </span>
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={updatingStatus}
                  onClick={() => handleUpdateStatus(selectedApplicant.id, 'applied', recruiterNotes)}
                >
                  Mark Applied
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  disabled={updatingStatus}
                  onClick={() => handleUpdateStatus(selectedApplicant.id, 'rejected', recruiterNotes)}
                >
                  Reject
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ color: 'var(--success)', borderColor: 'var(--success-border)' }}
                  disabled={updatingStatus}
                  onClick={() => handleUpdateStatus(selectedApplicant.id, 'shortlisted', recruiterNotes)}
                >
                  Shortlist
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={updatingStatus}
                  onClick={() => handleUpdateStatus(selectedApplicant.id, 'selected', recruiterNotes)}
                >
                  {updatingStatus && <ButtonSpinner />}
                  <span>Select Candidate</span>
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
