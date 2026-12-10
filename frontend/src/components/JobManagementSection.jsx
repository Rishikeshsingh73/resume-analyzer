import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { recruiterAPI } from '../services/api';
import {
  BriefcaseIcon,
  PlusIcon,
  EditIcon,
  TrashIcon,
  UsersIcon,
  SearchIcon,
  CheckCircleIcon,
  MapPinIcon,
  DollarSignIcon,
  EyeIcon,
  SparklesIcon,
  RefreshCwIcon,
  LayoutGridIcon,
  ListIcon
} from './Icons';
import { Card, StatCard } from './ui/Card';
import { DataTable } from './ui/DataTable';
import { AlertBanner, FormField, FieldError, ButtonSpinner } from './ui/FormControls';
import { CardsSkeleton, TableSkeleton, EmptyState } from './ui/StateFeedback';
import { Modal } from './ui/Modal';
import {
  validateRequiredText,
  validateSalaryRange,
  validateSkillInput,
  hasErrors
} from '../utils/validation';

export const JobManagementSection = ({ onViewApplicantsForJob }) => {
  const [jobs, setJobs] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [viewMode, setViewMode] = useState('cards'); // 'cards' | 'table'

  // Search & Multi-Filter States
  const [searchQuery, setSearchQuery] = useState('');
  const [companyFilter, setCompanyFilter] = useState('all');
  const [locationFilter, setLocationFilter] = useState('all');
  const [skillFilter, setSkillFilter] = useState('all');
  const [experienceFilter, setExperienceFilter] = useState('all');
  const [jobTypeFilter, setJobTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Modal States
  const [modalOpen, setModalOpen] = useState(false);
  const [editingJob, setEditingJob] = useState(null);
  const [savingJob, setSavingJob] = useState(false);
  const [modalError, setModalError] = useState('');
  const [viewingJob, setViewingJob] = useState(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Form Fields
  const [title, setTitle] = useState('');
  const [company, setCompany] = useState('');
  const [companyId, setCompanyId] = useState('');
  const [location, setLocation] = useState('');
  const [jobType, setJobType] = useState('full-time');
  const [experienceLevel, setExperienceLevel] = useState('mid');
  const [experience, setExperience] = useState('');
  const [qualification, setQualification] = useState('');
  const [salaryMin, setSalaryMin] = useState('');
  const [salaryMax, setSalaryMax] = useState('');
  const [status, setStatus] = useState('active');
  const [description, setDescription] = useState('');
  const [requirements, setRequirements] = useState('');
  const [skillsList, setSkillsList] = useState([]);
  const [newSkillName, setNewSkillName] = useState('');

  // Form Validation
  const [fieldErrors, setFieldErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [skillInputError, setSkillInputError] = useState('');

  const fetchJobs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (searchQuery.trim()) params.search = searchQuery.trim();
      if (companyFilter !== 'all') params.companyId = companyFilter;
      if (locationFilter !== 'all') params.location = locationFilter;
      if (skillFilter !== 'all') params.skill = skillFilter;
      if (experienceFilter !== 'all') params.experience = experienceFilter;
      if (jobTypeFilter !== 'all') params.jobType = jobTypeFilter;
      if (statusFilter !== 'all') params.status = statusFilter;

      const [res, compRes] = await Promise.all([
        recruiterAPI.getJobs(params),
        recruiterAPI.getCompanies().catch(() => ({ companies: [] }))
      ]);
      setJobs(res.jobs || []);
      setCompanies(compRes.companies || []);
    } catch (err) {
      setError(err.message || 'Failed to fetch jobs');
    } finally {
      setLoading(false);
    }
  }, [searchQuery, companyFilter, locationFilter, skillFilter, experienceFilter, jobTypeFilter, statusFilter]);

  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  const availableLocations = useMemo(() => {
    const locSet = new Set();
    jobs.forEach((j) => {
      if (j.location) locSet.add(j.location.trim());
    });
    return Array.from(locSet).sort();
  }, [jobs]);

  const availableSkills = useMemo(() => {
    const sMap = new Map();
    jobs.forEach((j) => {
      (j.skills || []).forEach((s) => {
        const name = typeof s === 'string' ? s.trim() : (s.name || '').trim();
        if (name) sMap.set(name, (sMap.get(name) || 0) + 1);
      });
    });
    return Array.from(sMap.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name]) => name);
  }, [jobs]);

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (searchQuery.trim()) count++;
    if (companyFilter !== 'all') count++;
    if (locationFilter !== 'all') count++;
    if (skillFilter !== 'all') count++;
    if (experienceFilter !== 'all') count++;
    if (jobTypeFilter !== 'all') count++;
    if (statusFilter !== 'all') count++;
    return count;
  }, [searchQuery, companyFilter, locationFilter, skillFilter, experienceFilter, jobTypeFilter, statusFilter]);

  const clearAllFilters = () => {
    setSearchQuery('');
    setCompanyFilter('all');
    setLocationFilter('all');
    setSkillFilter('all');
    setExperienceFilter('all');
    setJobTypeFilter('all');
    setStatusFilter('all');
  };

  const resetModalForm = () => {
    setModalError('');
    setFieldErrors({});
    setTouched({});
    setSkillInputError('');
  };

  const openCreateModal = () => {
    setEditingJob(null);
    setTitle('');
    const defaultComp = companies.find((c) => c.isPrimary) || companies[0] || null;
    setCompany(defaultComp?.name || '');
    setCompanyId(defaultComp?.id || '');
    setLocation('');
    setJobType('full-time');
    setExperienceLevel('mid');
    setExperience('');
    setQualification('');
    setSalaryMin('');
    setSalaryMax('');
    setStatus('active');
    setDescription('');
    setRequirements('');
    setSkillsList([]);
    setNewSkillName('');
    resetModalForm();
    setModalOpen(true);
  };

  const openEditModal = (job) => {
    setEditingJob(job);
    setTitle(job.title || '');
    setCompany(job.company || '');
    setCompanyId(job.companyId || '');
    setLocation(job.location || '');
    setJobType(job.jobType || 'full-time');
    setExperienceLevel(job.experienceLevel || 'mid');
    setExperience(job.experience || '');
    setQualification(job.qualification || '');
    setSalaryMin(job.salaryMin ? String(job.salaryMin) : '');
    setSalaryMax(job.salaryMax ? String(job.salaryMax) : '');
    setStatus(job.status || 'active');
    setDescription(job.description || '');
    setRequirements(job.requirements || '');
    setSkillsList(job.skills || []);
    setNewSkillName('');
    resetModalForm();
    setModalOpen(true);
  };

  const runJobValidation = (overrides = {}) => {
    const vals = {
      title,
      location,
      salaryMin,
      salaryMax,
      description,
      skillsList,
      ...overrides
    };
    const salaryErrs = validateSalaryRange(vals.salaryMin, vals.salaryMax);
    return {
      title: validateRequiredText(vals.title, 'Job title', { min: 3, max: 120 }),
      location: validateRequiredText(vals.location, 'Location', { min: 2, max: 120 }),
      salaryMin: salaryErrs.salaryMin,
      salaryMax: salaryErrs.salaryMax,
      skills: vals.skillsList.length === 0 ? 'Add at least one skill for AI candidate matching.' : '',
      description: validateRequiredText(vals.description, 'Role description', { min: 20, max: 4000 })
    };
  };

  const handleFieldBlur = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    setFieldErrors(runJobValidation());
  };

  const handleAddSkill = () => {
    const err = validateSkillInput(newSkillName, skillsList);
    if (err) {
      setSkillInputError(err);
      return;
    }
    const nextSkills = [...skillsList, { name: newSkillName.trim(), isRequired: true }];
    setSkillsList(nextSkills);
    setNewSkillName('');
    setSkillInputError('');
    if (touched.skills) {
      setFieldErrors(runJobValidation({ skillsList: nextSkills }));
    }
  };

  const handleRemoveSkill = (skillIndex) => {
    const nextSkills = skillsList.filter((_, idx) => idx !== skillIndex);
    setSkillsList(nextSkills);
    if (touched.skills) {
      setFieldErrors(runJobValidation({ skillsList: nextSkills }));
    }
  };

  const handleToggleSkillRequired = (skillIndex) => {
    setSkillsList(
      skillsList.map((s, idx) =>
        idx === skillIndex ? { ...s, isRequired: !s.isRequired } : s
      )
    );
  };

  const handleSaveJob = async (e) => {
    e.preventDefault();
    const errs = runJobValidation();
    setFieldErrors(errs);
    setTouched({
      title: true,
      location: true,
      salaryMin: true,
      salaryMax: true,
      skills: true,
      description: true
    });

    if (hasErrors(errs)) {
      setModalError('Please resolve the validation errors highlighted below.');
      return;
    }

    setSavingJob(true);
    setModalError('');

    const payload = {
      title: title.trim(),
      company: company.trim() || undefined,
      companyId: companyId || undefined,
      location: location.trim(),
      jobType,
      experienceLevel,
      experience: experience.trim(),
      qualification: qualification.trim(),
      salaryMin: salaryMin ? Number(salaryMin) : null,
      salaryMax: salaryMax ? Number(salaryMax) : null,
      status,
      description: description.trim(),
      requirements: requirements.trim(),
      skills: skillsList
    };

    try {
      if (editingJob) {
        await recruiterAPI.updateJob(editingJob.id, payload);
        setSuccess('Job opening updated successfully!');
      } else {
        await recruiterAPI.createJob(payload);
        setSuccess('New job opening published successfully!');
      }
      setModalOpen(false);
      await fetchJobs();
    } catch (err) {
      setModalError(err.message || 'Failed to save job');
    } finally {
      setSavingJob(false);
      setTimeout(() => setSuccess(''), 4000);
    }
  };

  const handleToggleStatus = async (job) => {
    const newStatus = job.status === 'active' ? 'closed' : 'active';
    try {
      await recruiterAPI.updateJob(job.id, { status: newStatus });
      setSuccess(`Job "${job.title}" marked as ${newStatus}.`);
      await fetchJobs();
    } catch (err) {
      setError(err.message || 'Failed to toggle status');
    } finally {
      setTimeout(() => setSuccess(''), 3000);
    }
  };

  const handleDeleteJob = async (jobId) => {
    setDeleting(true);
    try {
      await recruiterAPI.deleteJob(jobId);
      setSuccess('Job posting deleted successfully.');
      setDeleteConfirmId(null);
      await fetchJobs();
    } catch (err) {
      setError(err.message || 'Failed to delete job');
    } finally {
      setDeleting(false);
      setTimeout(() => setSuccess(''), 4000);
    }
  };

  const totalJobsCount = jobs.length;
  const activeJobsCount = jobs.filter((j) => j.status === 'active').length;
  const totalApplicantsCount = jobs.reduce((acc, j) => acc + (j.applicantsCount || 0), 0);

  const tableColumns = [
    {
      key: 'title',
      label: 'Job Role & Location',
      sortable: true,
      sortValue: (j) => j.title,
      render: (job) => (
        <div className="table-job-info">
          <button
            type="button"
            className="btn-link"
            style={{ justifyContent: 'flex-start', color: 'var(--text-h)', fontSize: '0.92rem' }}
            onClick={() => setViewingJob(job)}
          >
            {job.title}
          </button>
          <span className="text-xs text-muted">{job.location} • {job.jobType}</span>
        </div>
      )
    },
    {
      key: 'experienceLevel',
      label: 'Level',
      sortable: true,
      sortValue: (j) => j.experienceLevel,
      render: (job) => <span className="job-badge capitalize">{job.experienceLevel}</span>
    },
    {
      key: 'applicantsCount',
      label: 'Applicants',
      sortable: true,
      sortValue: (j) => j.applicantsCount || 0,
      render: (job) => (
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => onViewApplicantsForJob && onViewApplicantsForJob(job.id)}
        >
          <UsersIcon size={13} /> {job.applicantsCount || 0}
        </button>
      )
    },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      sortValue: (j) => j.status,
      render: (job) => <span className={`status-pill status-${job.status}`}>{job.status}</span>
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (job) => (
        <div style={{ display: 'inline-flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="btn-icon"
            onClick={() => setViewingJob(job)}
            title="View details"
            aria-label={`View ${job.title}`}
          >
            <EyeIcon size={15} />
          </button>
          <button
            type="button"
            className="btn-icon"
            onClick={() => openEditModal(job)}
            title="Edit job"
            aria-label={`Edit ${job.title}`}
          >
            <EditIcon size={15} />
          </button>
          <button
            type="button"
            className="btn-icon"
            onClick={() => setDeleteConfirmId(job.id)}
            title="Delete job"
            aria-label={`Delete ${job.title}`}
            style={{ color: 'var(--danger)' }}
          >
            <TrashIcon size={15} />
          </button>
        </div>
      )
    }
  ];

  return (
    <div className="section-container">
      {/* Header */}
      <div className="section-header">
        <div>
          <h2>Job Management & Requisitions</h2>
          <p className="text-secondary">
            Create, edit, search, and manage candidate openings, required skills, and compensation bands.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <div className="view-toggle-group" role="group" aria-label="View mode">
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
          <button type="button" className="btn btn-primary" onClick={openCreateModal}>
            <PlusIcon size={17} />
            <span>Post New Job</span>
          </button>
        </div>
      </div>

      <AlertBanner type="success" message={success} onDismiss={() => setSuccess('')} />
      <AlertBanner type="error" message={error} onDismiss={() => setError('')} />

      {/* Summary KPI Cards */}
      <div className="metrics-grid">
        <StatCard icon={BriefcaseIcon} iconVariant="purple" label="Total Job Listings" value={totalJobsCount} />
        <StatCard icon={CheckCircleIcon} iconVariant="green" label="Active Openings" value={activeJobsCount} />
        <StatCard icon={UsersIcon} iconVariant="blue" label="Total Applicants" value={totalApplicantsCount} />
      </div>

      {/* Multi-Dimensional Filter Bar */}
      <Card className="filter-bar-card">
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
          <div className="search-input-wrap">
            <SearchIcon size={17} className="text-muted" />
            <input
              type="text"
              placeholder="Search by job title, company, description, or keyword..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search job postings"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="btn-link"
                style={{ color: 'var(--text-muted)' }}
                aria-label="Clear search"
              >
                ✕
              </button>
            )}
          </div>

          {activeFiltersCount > 0 && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={clearAllFilters}
              style={{ color: 'var(--danger)' }}
            >
              <RefreshCwIcon size={14} />
              <span>Reset Filters ({activeFiltersCount})</span>
            </button>
          )}
        </div>

        <div className="filter-grid">
          {companies.length > 0 && (
            <div className="filter-select-group">
              <label htmlFor="rec-comp-filter">Company</label>
              <select
                id="rec-comp-filter"
                value={companyFilter}
                onChange={(e) => setCompanyFilter(e.target.value)}
              >
                <option value="all">All Companies ({companies.length})</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="filter-select-group">
            <label htmlFor="rec-loc-filter">
              <MapPinIcon size={13} /> Location
            </label>
            <select
              id="rec-loc-filter"
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
            >
              <option value="all">All Locations</option>
              <option value="remote">Remote Only</option>
              {availableLocations.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-select-group">
            <label htmlFor="rec-skill-filter">
              <SparklesIcon size={13} /> Required Skill
            </label>
            <select
              id="rec-skill-filter"
              value={skillFilter}
              onChange={(e) => setSkillFilter(e.target.value)}
            >
              <option value="all">All Skills</option>
              {availableSkills.map((sk) => (
                <option key={sk} value={sk}>
                  {sk}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-select-group">
            <label htmlFor="rec-exp-filter">Experience Level</label>
            <select
              id="rec-exp-filter"
              value={experienceFilter}
              onChange={(e) => setExperienceFilter(e.target.value)}
            >
              <option value="all">All Experience Levels</option>
              <option value="entry">Entry Level (0-2 yrs)</option>
              <option value="mid">Mid Level (2-5 yrs)</option>
              <option value="senior">Senior Level (5-8 yrs)</option>
              <option value="lead">Lead / Principal (8+ yrs)</option>
            </select>
          </div>

          <div className="filter-select-group">
            <label htmlFor="rec-type-filter">Employment Type</label>
            <select
              id="rec-type-filter"
              value={jobTypeFilter}
              onChange={(e) => setJobTypeFilter(e.target.value)}
            >
              <option value="all">All Job Types</option>
              <option value="full-time">Full-Time</option>
              <option value="part-time">Part-Time</option>
              <option value="contract">Contract</option>
              <option value="internship">Internship</option>
              <option value="remote">Remote</option>
            </select>
          </div>

          <div className="filter-select-group">
            <label htmlFor="rec-status-filter">Listing Status</label>
            <select
              id="rec-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All Statuses</option>
              <option value="active">Active Only</option>
              <option value="closed">Closed Only</option>
              <option value="draft">Draft Only</option>
            </select>
          </div>
        </div>

        {availableSkills.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span className="text-xs text-muted" style={{ fontWeight: 600 }}>
              Popular Skills:
            </span>
            {availableSkills.slice(0, 8).map((sk) => {
              const isSelected = skillFilter.toLowerCase() === sk.toLowerCase();
              return (
                <button
                  key={sk}
                  type="button"
                  onClick={() => setSkillFilter(isSelected ? 'all' : sk)}
                  className={`skill-tag-sm ${isSelected ? 'skill-tag-matched' : ''}`}
                  style={{ cursor: 'pointer' }}
                >
                  {sk} {isSelected && '✓'}
                </button>
              );
            })}
          </div>
        )}
      </Card>

      {/* Jobs Display */}
      {loading ? (
        viewMode === 'table' ? <TableSkeleton rows={5} columns={5} /> : <CardsSkeleton count={4} />
      ) : jobs.length === 0 ? (
        <EmptyState
          icon={BriefcaseIcon}
          title="No Job Postings Found"
          description={
            activeFiltersCount > 0
              ? 'No jobs match your current search, location, skill, or experience filters.'
              : 'You have not created any job listings yet. Create your first opening to attract talent!'
          }
          action={
            activeFiltersCount > 0 ? (
              <button type="button" className="btn btn-secondary" onClick={clearAllFilters}>
                Reset Filters
              </button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={openCreateModal}>
                <PlusIcon size={17} /> Post a Job Now
              </button>
            )
          }
        />
      ) : viewMode === 'table' ? (
        <DataTable
          columns={tableColumns}
          data={jobs}
          keyField="id"
          initialSort={{ key: 'applicantsCount', direction: 'desc' }}
          footerText={`Showing ${jobs.length} job requisitions`}
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {jobs.map((job) => (
            <Card
              key={job.id}
              className="job-manage-card"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '18px',
                alignItems: 'center'
              }}
            >
              <div style={{ flex: 1, minWidth: '280px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', flexWrap: 'wrap' }}>
                  <h3
                    style={{ fontSize: '1.18rem', cursor: 'pointer' }}
                    onClick={() => setViewingJob(job)}
                  >
                    {job.title}
                  </h3>
                  <span className={`status-pill status-${job.status}`}>{job.status}</span>
                  <span className="job-badge capitalize">{job.experienceLevel} level</span>
                  <span className="job-badge capitalize">{job.jobType}</span>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px', fontSize: '0.84rem', marginBottom: '10px' }}>
                  <span className="job-meta-item">
                    <MapPinIcon size={14} className="text-accent" /> {job.location}
                  </span>
                  {(job.salaryMin || job.salaryMax) && (
                    <span className="job-meta-item text-green" style={{ fontWeight: 600 }}>
                      <DollarSignIcon size={14} />
                      ₹{(job.salaryMin || 0).toLocaleString()} - ₹{(job.salaryMax || 0).toLocaleString()} / yr
                    </span>
                  )}
                  {job.qualification && (
                    <span className="text-xs text-secondary">
                      Qualification: <strong>{job.qualification}</strong>
                    </span>
                  )}
                  {job.experience && (
                    <span className="text-xs text-secondary">
                      Experience: <strong>{job.experience}</strong>
                    </span>
                  )}
                  {job.company && (
                    <span className="text-muted">
                      Company: <strong>{job.company}</strong>
                    </span>
                  )}
                </div>

                {job.description && (
                  <p className="job-description-excerpt">{job.description}</p>
                )}

                <div className="skills-cloud">
                  {(job.skills || []).map((skill, sIdx) => {
                    const skillName = typeof skill === 'string' ? skill : skill.name;
                    const isReq = typeof skill === 'string' ? true : skill.isRequired !== false;
                    return (
                      <span
                        key={sIdx}
                        className={`skill-tag-sm ${isReq ? 'skill-tag-matched' : ''}`}
                      >
                        {skillName} {isReq && '★'}
                      </span>
                    );
                  })}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setViewingJob(job)}
                >
                  <EyeIcon size={14} />
                  <span>Details</span>
                </button>

                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onViewApplicantsForJob && onViewApplicantsForJob(job.id)}
                >
                  <UsersIcon size={14} />
                  <span>Applicants ({job.applicantsCount || 0})</span>
                </button>

                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleToggleStatus(job)}
                  style={{
                    borderColor: job.status === 'active' ? 'var(--success-border)' : 'var(--border-strong)',
                    color: job.status === 'active' ? 'var(--success)' : 'var(--text-muted)'
                  }}
                >
                  {job.status === 'active' ? 'Active' : 'Closed'}
                </button>

                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => openEditModal(job)}
                >
                  <EditIcon size={14} />
                  <span>Edit</span>
                </button>

                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => setDeleteConfirmId(job.id)}
                  title="Delete job posting"
                  aria-label={`Delete ${job.title}`}
                  style={{ color: 'var(--danger)' }}
                >
                  <TrashIcon size={15} />
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* View Job Details Modal */}
      <Modal
        open={Boolean(viewingJob)}
        onClose={() => setViewingJob(null)}
        title={viewingJob?.title}
        subtitle={viewingJob ? `${viewingJob.company} • ${viewingJob.location}` : ''}
        size="lg"
        footer={
          viewingJob && (
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setViewingJob(null)}>
                Close
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  const toEdit = viewingJob;
                  setViewingJob(null);
                  openEditModal(toEdit);
                }}
              >
                <EditIcon size={15} /> Edit Opening
              </button>
            </>
          )
        }
      >
        {viewingJob && (
          <div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '16px', alignItems: 'center' }}>
              <span className={`status-pill status-${viewingJob.status}`}>{viewingJob.status}</span>
              <span className="job-badge capitalize">{viewingJob.experience || `${viewingJob.experienceLevel} level`}</span>
              <span className="job-badge capitalize">{viewingJob.jobType}</span>
              {(viewingJob.salaryMin || viewingJob.salaryMax) && (
                <span className="text-sm text-green" style={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <DollarSignIcon size={14} />
                  ₹{(viewingJob.salaryMin || 0).toLocaleString()} - ₹{(viewingJob.salaryMax || 0).toLocaleString()} / yr
                </span>
              )}
            </div>

            {viewingJob.qualification && (
              <div style={{ marginBottom: '14px' }}>
                <h4 style={{ fontSize: '0.94rem', marginBottom: '4px' }}>Qualification</h4>
                <p className="text-sm text-secondary">{viewingJob.qualification}</p>
              </div>
            )}

            <div style={{ marginBottom: '16px' }}>
              <h4 style={{ fontSize: '0.96rem', marginBottom: '6px' }}>Description</h4>
              <p className="text-sm text-secondary" style={{ whiteSpace: 'pre-line', lineHeight: 1.55 }}>
                {viewingJob.description}
              </p>
            </div>

            {viewingJob.requirements && (
              <div style={{ marginBottom: '16px' }}>
                <h4 style={{ fontSize: '0.96rem', marginBottom: '6px' }}>Requirements & Qualifications</h4>
                <p className="text-sm text-secondary" style={{ whiteSpace: 'pre-line', lineHeight: 1.55 }}>
                  {viewingJob.requirements}
                </p>
              </div>
            )}

            <div>
              <h4 style={{ fontSize: '0.96rem', marginBottom: '8px' }}>Skills & Competencies</h4>
              <div className="skills-cloud">
                {(viewingJob.skills || []).map((s, idx) => {
                  const sName = typeof s === 'string' ? s : s.name;
                  const isReq = typeof s === 'string' ? true : s.isRequired !== false;
                  return (
                    <span key={idx} className={`skill-tag-sm ${isReq ? 'skill-tag-matched' : ''}`}>
                      {sName} {isReq ? '★ Required' : 'Optional'}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteConfirmId)}
        onClose={() => !deleting && setDeleteConfirmId(null)}
        title="Delete Job Posting?"
        size="sm"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setDeleteConfirmId(null)}
              disabled={deleting}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => handleDeleteJob(deleteConfirmId)}
              disabled={deleting}
            >
              {deleting && <ButtonSpinner />}
              <span>{deleting ? 'Deleting...' : 'Yes, Delete Job'}</span>
            </button>
          </>
        }
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
          <div style={{ color: 'var(--danger)', flexShrink: 0, marginTop: '2px' }}>
            <TrashIcon size={22} />
          </div>
          <p className="text-secondary text-sm" style={{ lineHeight: 1.55 }}>
            Are you sure you want to permanently delete this job listing? Any candidate applications associated with this posting will also be removed.
          </p>
        </div>
      </Modal>

      {/* Create / Edit Job Modal */}
      <Modal
        open={modalOpen}
        onClose={() => !savingJob && setModalOpen(false)}
        title={editingJob ? 'Edit Job Posting' : 'Post a New Job Opportunity'}
        size="lg"
      >
        <AlertBanner
          type="error"
          message={modalError}
          onDismiss={() => setModalError('')}
        />

        <form onSubmit={handleSaveJob} className="form-stack" style={{ marginTop: modalError ? '14px' : 0 }} noValidate>
          <FormField id="job-company-select" label="Company Name">
            {companies.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <select
                  id="job-company-select"
                  value={companyId || '__custom__'}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '__custom__') {
                      setCompanyId('');
                    } else {
                      setCompanyId(val);
                      const found = companies.find((c) => c.id === val);
                      if (found) setCompany(found.name);
                    }
                  }}
                >
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                  <option value="__custom__">+ Enter a different / new company name</option>
                </select>
                {!companyId && (
                  <input
                    type="text"
                    placeholder="e.g. Map My India"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                  />
                )}
              </div>
            ) : (
              <input
                id="job-company-select"
                type="text"
                placeholder="e.g. Map My India"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
              />
            )}
          </FormField>

          <div className="form-grid-2">
            <FormField
              id="job-title"
              label="Job Title"
              required
              error={touched.title ? fieldErrors.title : ''}
            >
              <input
                id="job-title"
                type="text"
                className={touched.title && fieldErrors.title ? 'is-invalid' : ''}
                placeholder="e.g. Senior Full Stack Engineer"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (touched.title) setFieldErrors(runJobValidation({ title: e.target.value }));
                }}
                onBlur={() => handleFieldBlur('title')}
              />
            </FormField>

            <FormField
              id="job-location"
              label="Location"
              required
              error={touched.location ? fieldErrors.location : ''}
            >
              <input
                id="job-location"
                type="text"
                className={touched.location && fieldErrors.location ? 'is-invalid' : ''}
                placeholder="e.g. Bengaluru, India or Remote"
                value={location}
                onChange={(e) => {
                  setLocation(e.target.value);
                  if (touched.location) setFieldErrors(runJobValidation({ location: e.target.value }));
                }}
                onBlur={() => handleFieldBlur('location')}
              />
            </FormField>
          </div>

          <div className="form-grid-3">
            <FormField id="job-type" label="Employment Type">
              <select
                id="job-type"
                value={jobType}
                onChange={(e) => setJobType(e.target.value)}
              >
                <option value="full-time">Full-Time</option>
                <option value="part-time">Part-Time</option>
                <option value="contract">Contract</option>
                <option value="internship">Internship</option>
                <option value="remote">Remote</option>
              </select>
            </FormField>

            <FormField id="job-experience" label="Experience Level">
              <select
                id="job-experience"
                value={experienceLevel}
                onChange={(e) => setExperienceLevel(e.target.value)}
              >
                <option value="entry">Entry Level (0-2 yrs)</option>
                <option value="mid">Mid Level (2-5 yrs)</option>
                <option value="senior">Senior Level (5-8 yrs)</option>
                <option value="lead">Lead / Principal (8+ yrs)</option>
              </select>
            </FormField>

            <FormField id="job-status" label="Listing Status">
              <select
                id="job-status"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="active">Active (Accepting Applications)</option>
                <option value="closed">Closed</option>
                <option value="draft">Draft</option>
              </select>
            </FormField>
          </div>

          <div className="form-grid-2">
            <FormField id="job-qualification" label="Qualification">
              <input
                id="job-qualification"
                type="text"
                placeholder="e.g. B.Tech / B.E. in CS or equivalent"
                value={qualification}
                onChange={(e) => setQualification(e.target.value)}
              />
            </FormField>

            <FormField id="job-exp-years" label="Experience Required">
              <input
                id="job-exp-years"
                type="text"
                placeholder="e.g. 2-4 years"
                value={experience}
                onChange={(e) => setExperience(e.target.value)}
              />
            </FormField>
          </div>

          <div className="form-grid-2">
            <FormField
              id="job-sal-min"
              label="Min Annual Salary (₹ / $)"
              error={touched.salaryMin ? fieldErrors.salaryMin : ''}
            >
              <input
                id="job-sal-min"
                type="number"
                className={touched.salaryMin && fieldErrors.salaryMin ? 'is-invalid' : ''}
                placeholder="e.g. 600000"
                value={salaryMin}
                onChange={(e) => {
                  setSalaryMin(e.target.value);
                  if (touched.salaryMin || touched.salaryMax) {
                    setFieldErrors(runJobValidation({ salaryMin: e.target.value }));
                  }
                }}
                onBlur={() => handleFieldBlur('salaryMin')}
              />
            </FormField>

            <FormField
              id="job-sal-max"
              label="Max Annual Compensation (₹ / $)"
              error={touched.salaryMax ? fieldErrors.salaryMax : ''}
            >
              <input
                id="job-sal-max"
                type="number"
                className={touched.salaryMax && fieldErrors.salaryMax ? 'is-invalid' : ''}
                placeholder="e.g. 1200000"
                value={salaryMax}
                onChange={(e) => {
                  setSalaryMax(e.target.value);
                  if (touched.salaryMax || touched.salaryMin) {
                    setFieldErrors(runJobValidation({ salaryMax: e.target.value }));
                  }
                }}
                onBlur={() => handleFieldBlur('salaryMax')}
              />
            </FormField>
          </div>

          {/* Skills Requirement Builder */}
          <div className="form-group">
            <label className="form-label">
              <span>
                Key Required Skills & Competencies <span className="required-star">*</span>
              </span>
            </label>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input
                type="text"
                className={skillInputError || (touched.skills && fieldErrors.skills) ? 'is-invalid' : ''}
                placeholder="Add a technical skill (e.g. Docker, Python, React)..."
                value={newSkillName}
                onChange={(e) => {
                  setNewSkillName(e.target.value);
                  if (skillInputError) setSkillInputError('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddSkill();
                  }
                }}
              />
              <button type="button" className="btn btn-secondary" onClick={handleAddSkill}>
                Add
              </button>
            </div>
            <FieldError error={skillInputError || (touched.skills ? fieldErrors.skills : '')} />

            <div className="skills-builder-chips" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '6px' }}>
              {skillsList.map((skill, index) => (
                <div
                  key={index}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '4px 10px',
                    borderRadius: '999px',
                    background: skill.isRequired ? 'var(--accent-bg)' : 'var(--surface-subtle)',
                    border: skill.isRequired ? '1px solid var(--accent-border)' : '1px solid var(--border)',
                    fontSize: '0.8rem'
                  }}
                >
                  <span style={{ fontWeight: 600, color: skill.isRequired ? 'var(--accent)' : 'var(--text)' }}>
                    {skill.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleToggleSkillRequired(index)}
                    style={{
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: '0.72rem',
                      color: skill.isRequired ? 'var(--success)' : 'var(--text-muted)'
                    }}
                    title={skill.isRequired ? 'Required (Click to make optional)' : 'Optional (Click to make required)'}
                  >
                    {skill.isRequired ? '★ Req' : 'Opt'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveSkill(index)}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--danger)', fontWeight: 'bold' }}
                    aria-label={`Remove ${skill.name}`}
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          </div>

          <FormField
            id="job-description"
            label="Role Description"
            required
            error={touched.description ? fieldErrors.description : ''}
            hint="Minimum 20 characters for accurate AI skill matching"
          >
            <textarea
              id="job-description"
              rows={4}
              className={touched.description && fieldErrors.description ? 'is-invalid' : ''}
              placeholder="Outline the responsibilities, project scopes, and day-to-day impact..."
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                if (touched.description) setFieldErrors(runJobValidation({ description: e.target.value }));
              }}
              onBlur={() => handleFieldBlur('description')}
            />
          </FormField>

          <FormField id="job-requirements" label="Job Requirements & Qualifications">
            <textarea
              id="job-requirements"
              rows={3}
              placeholder="Required background, educational credentials, years of experience, or certifications..."
              value={requirements}
              onChange={(e) => setRequirements(e.target.value)}
            />
          </FormField>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '8px' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setModalOpen(false)}
              disabled={savingJob}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={savingJob}>
              {savingJob && <ButtonSpinner />}
              <span>{savingJob ? 'Saving Job...' : editingJob ? 'Save Changes' : 'Publish Job Opening'}</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default JobManagementSection;
