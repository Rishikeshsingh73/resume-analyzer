import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { candidateAPI, resolveAssetUrl } from '../services/api';
import {
  BriefcaseIcon,
  MapPinIcon,
  DollarSignIcon,
  CheckCircleIcon,
  SparklesIcon,
  SearchIcon,
  FilterIcon,
  EyeIcon,
  RefreshCwIcon,
  BuildingIcon
} from './Icons';
import { Card } from './ui/Card';
import { AlertBanner, ButtonSpinner } from './ui/FormControls';
import { CardsSkeleton, EmptyState } from './ui/StateFeedback';
import { Modal } from './ui/Modal';

export const RecommendedJobsSection = ({ onNavigateToApplications, onNavigateToUpload }) => {
  const [jobs, setJobs] = useState([]);
  const [candidateSkills, setCandidateSkills] = useState([]);
  const [hasResume, setHasResume] = useState(false);
  const [skillSource, setSkillSource] = useState('none');
  const [appliedJobIds, setAppliedJobIds] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [applyingId, setApplyingId] = useState(null);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  // Filters State
  const [searchQuery, setSearchQuery] = useState('');
  const [companyFilter, setCompanyFilter] = useState('all');
  const [availableCompanies, setAvailableCompanies] = useState([]);
  const [locationFilter, setLocationFilter] = useState('all');
  const [skillFilter, setSkillFilter] = useState('all');
  const [experienceFilter, setExperienceFilter] = useState('all');
  const [jobTypeFilter, setJobTypeFilter] = useState('all');
  const [minOverlapFilter, setMinOverlapFilter] = useState('all');
  const [sortBy, setSortBy] = useState('matchScore');

  // Modal State
  const [viewingJob, setViewingJob] = useState(null);

  const loadData = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const params = {};
      if (searchQuery.trim()) params.search = searchQuery.trim();
      if (companyFilter !== 'all') params.company = companyFilter;
      if (locationFilter !== 'all') params.location = locationFilter;
      if (skillFilter !== 'all') params.skill = skillFilter;
      if (experienceFilter !== 'all') params.experience = experienceFilter;
      if (jobTypeFilter !== 'all') params.jobType = jobTypeFilter;
      if (minOverlapFilter !== 'all') params.minOverlap = minOverlapFilter;

      const [jobsRes, appsRes] = await Promise.all([
        candidateAPI.getRecommendedJobs(params),
        candidateAPI.getApplications().catch(() => ({ applications: [] }))
      ]);

      if (jobsRes.jobs) {
        setJobs(jobsRes.jobs);
      }
      if (Array.isArray(jobsRes.companies)) {
        setAvailableCompanies(jobsRes.companies);
      }
      setHasResume(Boolean(jobsRes.hasResume));
      if (Array.isArray(jobsRes.candidateExtractedSkills)) {
        setCandidateSkills(jobsRes.candidateExtractedSkills);
      }
      if (jobsRes.skillSource) {
        setSkillSource(jobsRes.skillSource);
      }

      if (appsRes.applications) {
        const idSet = new Set(
          appsRes.applications.map((app) => (app.jobId?._id || app.jobId?.id || app.jobId).toString())
        );
        setAppliedJobIds(idSet);
      }
    } catch (err) {
      if (!silent) setFeedback({ type: 'error', text: err.message });
    } finally {
      if (!silent) setLoading(false);
    }
  }, [searchQuery, companyFilter, locationFilter, skillFilter, experienceFilter, jobTypeFilter, minOverlapFilter]);

  useEffect(() => {
    loadData(false);
    const handleFocus = () => loadData(true);
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [loadData]);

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
      (j.requiredSkills || []).forEach((s) => {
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
    if (minOverlapFilter !== 'all') count++;
    return count;
  }, [searchQuery, companyFilter, locationFilter, skillFilter, experienceFilter, jobTypeFilter, minOverlapFilter]);

  const clearAllFilters = () => {
    setSearchQuery('');
    setCompanyFilter('all');
    setLocationFilter('all');
    setSkillFilter('all');
    setExperienceFilter('all');
    setJobTypeFilter('all');
    setMinOverlapFilter('all');
    setSortBy('matchScore');
  };

  const handleApply = async (job) => {
    setApplyingId(job.id);
    setFeedback({ type: '', text: '' });

    try {
      await candidateAPI.applyForJob(job.id);
      setFeedback({
        type: 'success',
        text: 'Application Submitted Successfully'
      });
      setAppliedJobIds((prev) => new Set([...prev, job.id.toString()]));
      setJobs((prev) =>
        prev.map((item) =>
          item.id === job.id ? { ...item, hasApplied: true, applicationStatus: 'pending' } : item
        )
      );
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setApplyingId(null);
    }
  };

  const formatSalary = (job) => {
    if (job.salary) return job.salary;
    const { salaryMin: min, salaryMax: max } = job;
    if (!min && !max) return 'Competitive compensation';
    const formatter = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
    if (min && max) return `₹${formatter.format(min)} - ₹${formatter.format(max)} / yr`;
    if (min) return `From ₹${formatter.format(min)} / yr`;
    return `Up to ₹${formatter.format(max)} / yr`;
  };

  const sortedJobs = useMemo(() => {
    const list = [...jobs];
    if (sortBy === 'matchScore') {
      list.sort((a, b) => (b.matchScore || 0) - (a.matchScore || 0));
    } else if (sortBy === 'skillOverlap') {
      list.sort((a, b) => {
        const overlapDiff = (b.skillMatchPercentage || 0) - (a.skillMatchPercentage || 0);
        if (overlapDiff !== 0) return overlapDiff;
        return (b.matchScore || 0) - (a.matchScore || 0);
      });
    } else if (sortBy === 'salary') {
      list.sort((a, b) => (b.salaryMax || 0) - (a.salaryMax || 0));
    } else if (sortBy === 'recent') {
      list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    }
    return list;
  }, [jobs, sortBy]);

  return (
    <div className="section-container">
      <div className="section-header">
        <div>
          <h2>Available Jobs &amp; Eligible Companies</h2>
          <p className="text-secondary">
            Explore all active jobs posted by recruiters with company details and real-time AI resume match scores.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => loadData(false)}>
            <RefreshCwIcon size={14} /> Refresh
          </button>
          <span className="badge-count">{sortedJobs.length} Active Jobs</span>
        </div>
      </div>

      <AlertBanner
        type={feedback.type || 'info'}
        message={feedback.text}
        onDismiss={() => setFeedback({ type: '', text: '' })}
      />

      {feedback.type === 'success' && onNavigateToApplications && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '-10px' }}>
          <button type="button" className="btn-link text-sm" onClick={onNavigateToApplications}>
            View in My Applications →
          </button>
        </div>
      )}

      {/* Candidate Extracted Skills Banner */}
      <Card style={{ padding: '16px 20px', background: 'var(--surface-subtle)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ flex: 1, minWidth: '240px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <SparklesIcon size={16} className="text-accent" />
              <span style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--text-h)' }}>
                {candidateSkills.length > 0
                  ? `AI Match computed using ${candidateSkills.length} extracted ${skillSource === 'resume' ? 'resume' : 'profile'} skills`
                  : 'Upload your resume to calculate AI match percentages'}
              </span>
            </div>
            {candidateSkills.length > 0 ? (
              <div className="skills-cloud">
                {candidateSkills.slice(0, 12).map((sk) => (
                  <span key={sk} className="skill-tag-sm skill-tag-matched">
                    {sk}
                  </span>
                ))}
                {candidateSkills.length > 12 && (
                  <span className="skill-tag-sm skill-tag-missing">
                    +{candidateSkills.length - 12} more
                  </span>
                )}
              </div>
            ) : (
              <p className="text-secondary text-sm">
                Upload your PDF or DOCX resume to unlock personalized AI resume match scores and 1-click applications.
              </p>
            )}
          </div>
          {!hasResume && onNavigateToUpload && (
            <button type="button" className="btn btn-primary btn-sm" onClick={onNavigateToUpload}>
              Upload Resume
            </button>
          )}
        </div>
      </Card>

      {/* Multi-Filter Bar */}
      <Card className="filter-bar-card">
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
          <div className="search-input-wrap">
            <SearchIcon size={17} className="text-muted" />
            <input
              type="text"
              placeholder="Search matched job, company name (e.g. Map My India), skill, or qualification..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search matched job or company"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="btn-link"
                style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}
                title="Clear search"
                aria-label="Clear search"
              >
                ✕
              </button>
            )}
          </div>

          <div className="filter-select-group" style={{ minWidth: '190px' }}>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sort jobs by"
            >
              <option value="matchScore">Sort: AI Match Percentage</option>
              <option value="skillOverlap">Sort: Skill Overlap</option>
              <option value="salary">Sort: Salary</option>
              <option value="recent">Sort: Most Recent</option>
            </select>
          </div>

          {activeFiltersCount > 0 && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={clearAllFilters}
              style={{ color: 'var(--danger)' }}
            >
              <RefreshCwIcon size={14} />
              <span>Reset ({activeFiltersCount})</span>
            </button>
          )}
        </div>

        <div className="filter-grid">
          <div className="filter-select-group">
            <label htmlFor="cand-company-filter">
              <BuildingIcon size={13} /> Company Name
            </label>
            <select
              id="cand-company-filter"
              value={companyFilter}
              onChange={(e) => setCompanyFilter(e.target.value)}
            >
              <option value="all">All Companies ({availableCompanies.length})</option>
              {availableCompanies.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name} ({c.jobsCount})
                </option>
              ))}
            </select>
          </div>

          <div className="filter-select-group">
            <label htmlFor="cand-loc-filter">
              <MapPinIcon size={13} /> Location
            </label>
            <select
              id="cand-loc-filter"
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
            <label htmlFor="cand-skill-filter">
              <SparklesIcon size={13} /> Skill Requirement
            </label>
            <select
              id="cand-skill-filter"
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
            <label htmlFor="cand-exp-filter">Experience Level</label>
            <select
              id="cand-exp-filter"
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
            <label htmlFor="cand-type-filter">Employment Type</label>
            <select
              id="cand-type-filter"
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
            <label htmlFor="cand-overlap-filter">
              <FilterIcon size={13} /> Skill Overlap
            </label>
            <select
              id="cand-overlap-filter"
              value={minOverlapFilter}
              onChange={(e) => setMinOverlapFilter(e.target.value)}
            >
              <option value="all">All Active Jobs</option>
              <option value="50">High Overlap (50%+)</option>
              <option value="75">Strong Overlap (75%+)</option>
            </select>
          </div>
        </div>

        {availableCompanies.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '12px', paddingTop: '10px', borderTop: '1px solid var(--border)' }}>
            <span className="text-xs text-muted" style={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <BuildingIcon size={13} /> Companies:
            </span>
            <button
              type="button"
              onClick={() => setCompanyFilter('all')}
              className={`skill-tag-sm ${companyFilter === 'all' ? 'skill-tag-matched' : ''}`}
              style={{ cursor: 'pointer' }}
            >
              All ({availableCompanies.reduce((sum, c) => sum + (c.jobsCount || 0), 0)})
            </button>
            {availableCompanies.map((c) => {
              const isSelected = companyFilter.toLowerCase() === c.name.toLowerCase();
              return (
                <button
                  key={c.name}
                  type="button"
                  onClick={() => setCompanyFilter(isSelected ? 'all' : c.name)}
                  className={`skill-tag-sm ${isSelected ? 'skill-tag-matched' : ''}`}
                  style={{ cursor: 'pointer' }}
                >
                  {c.name} ({c.jobsCount})
                </button>
              );
            })}
          </div>
        )}
      </Card>

      {/* Jobs Grid */}
      {loading ? (
        <CardsSkeleton count={4} />
      ) : sortedJobs.length === 0 ? (
        <EmptyState
          icon={BriefcaseIcon}
          title="No Available Jobs Found"
          description={
            activeFiltersCount > 0
              ? 'No active jobs match your current search and filter combinations.'
              : 'No active jobs have been posted by recruiters yet. Check back soon!'
          }
          action={
            activeFiltersCount > 0 ? (
              <button type="button" className="btn btn-secondary" onClick={clearAllFilters}>
                Clear All Filters
              </button>
            ) : null
          }
        />
      ) : (
        <div className="jobs-grid">
          {sortedJobs.map((job) => {
            const isApplied = job.hasApplied || appliedJobIds.has(job.id.toString());
            const isApplying = applyingId === job.id;
            const logoUrl = resolveAssetUrl(job.companyLogo);

            return (
              <Card key={job.id} className="job-card">
                <div className="job-card-header">
                  <div className="job-company-brand">
                    <div className="company-logo-preview-box small">
                      {logoUrl ? (
                        <img src={logoUrl} alt={`${job.company} logo`} className="company-logo-img" />
                      ) : (
                        <span className="company-logo-monogram">
                          {job.company ? job.company.charAt(0).toUpperCase() : 'C'}
                        </span>
                      )}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <h3
                        className="job-title"
                        style={{ cursor: 'pointer' }}
                        onClick={() => setViewingJob(job)}
                      >
                        {job.title}
                      </h3>
                      <p className="job-company">{job.company}</p>
                    </div>
                  </div>

                  {job.matchScore !== undefined && (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
                      <div className="match-score-badge">
                        <SparklesIcon size={13} />
                        <span>{job.matchScore}% Match</span>
                      </div>
                      {job.skillMatchPercentage !== undefined && (
                        <span className="text-xs text-muted" style={{ fontWeight: 600 }}>
                          {job.skillMatchPercentage}% Skills
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="job-meta-row">
                  <span className="job-meta-item">
                    <MapPinIcon size={14} />
                    {job.location}
                  </span>
                  <span className="job-badge">{job.jobType}</span>
                  <span className="job-badge capitalize">
                    {job.experience || `${job.experienceLevel} level`}
                  </span>
                </div>

                <div className="job-salary">
                  <DollarSignIcon size={14} />
                  <span>{formatSalary(job)}</span>
                </div>

                {job.qualification && (
                  <p className="text-xs text-secondary" style={{ marginBottom: '8px' }}>
                    <strong>Qualification:</strong> {job.qualification}
                  </p>
                )}

                <p className="job-description-excerpt">{job.description}</p>

                <div className="job-skills-section">
                  <span className="job-skills-label">Required Skills:</span>
                  <div className="skills-cloud">
                    {(job.requiredSkills || []).map((skill) => {
                      const hasSkill = job.matchedSkills?.some(
                        (ms) => ms.toLowerCase() === skill.toLowerCase()
                      );
                      return (
                        <span
                          key={skill}
                          className={`skill-tag-sm ${hasSkill ? 'skill-tag-matched' : 'skill-tag-missing'}`}
                          title={hasSkill ? 'Matched in your resume' : 'Required skill'}
                        >
                          {hasSkill ? '✓ ' : ''}{skill}
                        </span>
                      );
                    })}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setViewingJob(job)}
                  >
                    <EyeIcon size={15} /> Details
                  </button>

                  {isApplied ? (
                    <button type="button" className="btn btn-applied btn-sm" disabled style={{ flex: 1 }}>
                      <CheckCircleIcon size={15} /> Applied
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={isApplying}
                      onClick={() => handleApply(job)}
                      style={{ flex: 1 }}
                    >
                      {isApplying && <ButtonSpinner />}
                      <span>{isApplying ? 'Submitting...' : 'Apply Now'}</span>
                    </button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Job Details Modal */}
      <Modal
        open={Boolean(viewingJob)}
        onClose={() => setViewingJob(null)}
        title={viewingJob?.title}
        subtitle={viewingJob ? `${viewingJob.company} • ${viewingJob.location}` : ''}
        size="lg"
        footer={
          viewingJob && (
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setViewingJob(null)}
              >
                Close
              </button>
              {viewingJob.hasApplied || appliedJobIds.has(viewingJob.id.toString()) ? (
                <button type="button" className="btn btn-applied" disabled>
                  <CheckCircleIcon size={16} /> Applied
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={applyingId === viewingJob.id}
                  onClick={() => handleApply(viewingJob)}
                >
                  {applyingId === viewingJob.id && <ButtonSpinner />}
                  <span>
                    {applyingId === viewingJob.id ? 'Submitting...' : 'Apply Now'}
                  </span>
                </button>
              )}
            </>
          )
        }
      >
        {viewingJob && (
          <div>
            {viewingJob.companyDescription && (
              <div style={{ marginBottom: '16px', padding: '12px 14px', borderRadius: '10px', background: 'var(--surface-subtle)', border: '1px solid var(--border)' }}>
                <span className="text-xs text-muted" style={{ fontWeight: 700, textTransform: 'uppercase' }}>
                  About {viewingJob.company}
                </span>
                <p className="text-sm text-secondary" style={{ marginTop: '4px', lineHeight: 1.5 }}>
                  {viewingJob.companyDescription}
                </p>
              </div>
            )}

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '16px', alignItems: 'center' }}>
              {viewingJob.matchScore !== undefined && (
                <div className="match-score-badge">
                  <SparklesIcon size={14} />
                  <span>{viewingJob.matchScore}% AI Resume Match</span>
                </div>
              )}
              <span className="job-badge capitalize">
                {viewingJob.experience || `${viewingJob.experienceLevel} level`}
              </span>
              <span className="job-badge capitalize">{viewingJob.jobType}</span>
              <span className="text-sm text-green" style={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <DollarSignIcon size={14} />
                {formatSalary(viewingJob)}
              </span>
            </div>

            {viewingJob.qualification && (
              <div style={{ marginBottom: '14px' }}>
                <h4 style={{ fontSize: '0.94rem', marginBottom: '4px' }}>Qualification</h4>
                <p className="text-sm text-secondary">{viewingJob.qualification}</p>
              </div>
            )}

            <div style={{ marginBottom: '16px' }}>
              <h4 style={{ fontSize: '0.96rem', marginBottom: '6px' }}>Job Description</h4>
              <p className="text-sm text-secondary" style={{ whiteSpace: 'pre-line', lineHeight: 1.55 }}>
                {viewingJob.description}
              </p>
            </div>

            {viewingJob.requirements && (
              <div style={{ marginBottom: '16px' }}>
                <h4 style={{ fontSize: '0.96rem', marginBottom: '6px' }}>Additional Requirements</h4>
                <p className="text-sm text-secondary" style={{ whiteSpace: 'pre-line', lineHeight: 1.55 }}>
                  {viewingJob.requirements}
                </p>
              </div>
            )}

            <div>
              <h4 style={{ fontSize: '0.94rem', marginBottom: '8px' }}>Required Skills</h4>
              <div className="skills-cloud">
                {(viewingJob.requiredSkills || []).map((sk) => {
                  const hasSkill = viewingJob.matchedSkills?.some(
                    (ms) => ms.toLowerCase() === sk.toLowerCase()
                  );
                  return (
                    <span
                      key={sk}
                      className={`skill-tag-sm ${hasSkill ? 'skill-tag-matched' : 'skill-tag-missing'}`}
                    >
                      {hasSkill ? '✓ ' : ''}{sk}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default RecommendedJobsSection;
