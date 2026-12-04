import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { candidateAPI } from '../services/api';
import {
  BriefcaseIcon,
  MapPinIcon,
  DollarSignIcon,
  CheckCircleIcon,
  SparklesIcon,
  SearchIcon,
  FilterIcon,
  EyeIcon,
  RefreshCwIcon
} from './Icons';
import { Card } from './ui/Card';
import { AlertBanner, ButtonSpinner } from './ui/FormControls';
import { CardsSkeleton, EmptyState } from './ui/StateFeedback';
import { Modal } from './ui/Modal';

export const RecommendedJobsSection = ({ onApplicationSuccess, onNavigateToUpload }) => {
  const [jobs, setJobs] = useState([]);
  const [candidateSkills, setCandidateSkills] = useState([]);
  const [skillSource, setSkillSource] = useState('none');
  const [appliedJobIds, setAppliedJobIds] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [applyingId, setApplyingId] = useState(null);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  // Filters State
  const [searchQuery, setSearchQuery] = useState('');
  const [locationFilter, setLocationFilter] = useState('all');
  const [skillFilter, setSkillFilter] = useState('all');
  const [experienceFilter, setExperienceFilter] = useState('all');
  const [jobTypeFilter, setJobTypeFilter] = useState('all');
  const [minOverlapFilter, setMinOverlapFilter] = useState('all');
  const [sortBy, setSortBy] = useState('skillOverlap');

  // Modal State
  const [viewingJob, setViewingJob] = useState(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const params = {};
      if (searchQuery.trim()) params.search = searchQuery.trim();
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
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  }, [searchQuery, locationFilter, skillFilter, experienceFilter, jobTypeFilter, minOverlapFilter]);

  useEffect(() => {
    loadData();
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
    if (locationFilter !== 'all') count++;
    if (skillFilter !== 'all') count++;
    if (experienceFilter !== 'all') count++;
    if (jobTypeFilter !== 'all') count++;
    if (minOverlapFilter !== 'all') count++;
    return count;
  }, [searchQuery, locationFilter, skillFilter, experienceFilter, jobTypeFilter, minOverlapFilter]);

  const clearAllFilters = () => {
    setSearchQuery('');
    setLocationFilter('all');
    setSkillFilter('all');
    setExperienceFilter('all');
    setJobTypeFilter('all');
    setMinOverlapFilter('all');
    setSortBy('skillOverlap');
  };

  const handleApply = async (job) => {
    setApplyingId(job.id);
    setFeedback({ type: '', text: '' });

    try {
      const res = await candidateAPI.applyForJob(job.id);
      setFeedback({
        type: 'success',
        text: `Application submitted successfully for ${job.title} at ${job.company}!`
      });
      setAppliedJobIds(new Set([...appliedJobIds, job.id.toString()]));

      if (onApplicationSuccess) {
        onApplicationSuccess(res.application);
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setApplyingId(null);
    }
  };

  const formatSalary = (min, max) => {
    if (!min && !max) return 'Competitive compensation';
    const formatter = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
    if (min && max) return `₹${formatter.format(min)} - ₹${formatter.format(max)} / yr`;
    if (min) return `From ₹${formatter.format(min)} / yr`;
    return `Up to ₹${formatter.format(max)} / yr`;
  };

  const sortedJobs = useMemo(() => {
    const list = [...jobs];
    if (sortBy === 'skillOverlap') {
      list.sort((a, b) => {
        const overlapDiff = (b.skillMatchPercentage || 0) - (a.skillMatchPercentage || 0);
        if (overlapDiff !== 0) return overlapDiff;
        const reqDiff = (b.requiredMatchedCount || 0) - (a.requiredMatchedCount || 0);
        if (reqDiff !== 0) return reqDiff;
        return (b.matchScore || 0) - (a.matchScore || 0);
      });
    } else if (sortBy === 'matchScore') {
      list.sort((a, b) => (b.matchScore || 0) - (a.matchScore || 0));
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
          <h2>AI-Matched Job Opportunities</h2>
          <p className="text-secondary">
            Positions automatically analyzed and ranked according to your resume&apos;s skills, qualifications, and experience.
          </p>
        </div>
        <span className="badge-count">{sortedJobs.length} Open Roles</span>
      </div>

      <AlertBanner
        type={feedback.type || 'info'}
        message={feedback.text}
        onDismiss={() => setFeedback({ type: '', text: '' })}
      />

      {/* Candidate Extracted Skills Banner */}
      <Card style={{ padding: '16px 20px', background: 'var(--surface-subtle)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ flex: 1, minWidth: '240px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <SparklesIcon size={16} className="text-accent" />
              <span style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--text-h)' }}>
                {candidateSkills.length > 0
                  ? `Matching jobs against ${candidateSkills.length} extracted ${skillSource === 'resume' ? 'resume' : 'profile'} skills`
                  : 'No extracted skills found yet'}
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
                Upload your resume to extract your skills and discover jobs with high skill overlap.
              </p>
            )}
          </div>
          {candidateSkills.length === 0 && onNavigateToUpload && (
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
              placeholder="Search by job title, company, required skill, or keyword..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search recommended jobs"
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
              <option value="skillOverlap">Sort: Highest Skill Overlap</option>
              <option value="matchScore">Sort: AI Match Score</option>
              <option value="salary">Sort: Compensation</option>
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
              <option value="all">All Matched Jobs</option>
              <option value="50">High Overlap (50%+)</option>
              <option value="75">Strong Overlap (75%+)</option>
            </select>
          </div>
        </div>

        {availableSkills.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span className="text-xs text-muted" style={{ fontWeight: 600 }}>
              Top Skills:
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

      {/* Jobs Grid */}
      {loading ? (
        <CardsSkeleton count={4} />
      ) : sortedJobs.length === 0 ? (
        <EmptyState
          icon={BriefcaseIcon}
          title="No Job Matches Found"
          description={
            activeFiltersCount > 0
              ? 'No openings match your active search and filter combinations. Try adjusting or resetting your filters.'
              : 'Make sure your resume is uploaded so our matching engine can calculate personalized recommendations.'
          }
          action={
            activeFiltersCount > 0 ? (
              <button type="button" className="btn btn-secondary" onClick={clearAllFilters}>
                Clear All Filters
              </button>
            ) : onNavigateToUpload ? (
              <button type="button" className="btn btn-primary" onClick={onNavigateToUpload}>
                Upload Resume
              </button>
            ) : null
          }
        />
      ) : (
        <div className="jobs-grid">
          {sortedJobs.map((job) => {
            const isApplied = appliedJobIds.has(job.id.toString());
            const isApplying = applyingId === job.id;

            return (
              <Card key={job.id} className="job-card">
                <div className="job-card-header">
                  <div>
                    <h3
                      className="job-title"
                      style={{ cursor: 'pointer' }}
                      onClick={() => setViewingJob(job)}
                    >
                      {job.title}
                    </h3>
                    <p className="job-company">{job.company}</p>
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
                  <span className="job-badge capitalize">{job.experienceLevel} level</span>
                </div>

                <div className="job-salary">
                  <DollarSignIcon size={14} />
                  <span>{formatSalary(job.salaryMin, job.salaryMax)}</span>
                </div>

                <p className="job-description-excerpt">{job.description}</p>

                {(job.matchReason || (job.recommendationReasons && job.recommendationReasons.length > 0)) && (
                  <div
                    style={{
                      background: 'var(--accent-bg)',
                      border: '1px solid var(--accent-border)',
                      borderRadius: '10px',
                      padding: '10px 12px',
                      marginBottom: '12px'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '4px' }}>
                      <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-h)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <CheckCircleIcon size={14} className="text-green" />
                        {job.matchReason || job.recommendationReasons[0]}
                      </span>
                      {job.overlapTier && job.overlapTier !== 'None' && (
                        <span className="status-pill status-shortlisted">
                          {job.overlapTier} Overlap
                        </span>
                      )}
                    </div>
                    {Array.isArray(job.recommendationReasons) && job.recommendationReasons.length > 1 && (
                      <p className="text-xs text-secondary">{job.recommendationReasons[1]}</p>
                    )}
                  </div>
                )}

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
                          title={hasSkill ? 'Matched in your resume' : 'Missing from your resume'}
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
                      <span>{isApplying ? 'Applying...' : '1-Click Quick Apply'}</span>
                    </button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Candidate Job Details Modal */}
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
              {appliedJobIds.has(viewingJob.id.toString()) ? (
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
                    {applyingId === viewingJob.id ? 'Submitting Application...' : '1-Click Quick Apply'}
                  </span>
                </button>
              )}
            </>
          )
        }
      >
        {viewingJob && (
          <div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '16px', alignItems: 'center' }}>
              {viewingJob.matchScore !== undefined && (
                <div className="match-score-badge">
                  <SparklesIcon size={14} />
                  <span>{viewingJob.matchScore}% Overall Match</span>
                </div>
              )}
              {viewingJob.skillMatchPercentage !== undefined && (
                <span className="status-pill status-shortlisted">
                  {viewingJob.skillMatchPercentage}% Skill Match
                </span>
              )}
              <span className="job-badge capitalize">{viewingJob.experienceLevel} level</span>
              <span className="job-badge capitalize">{viewingJob.jobType}</span>
              <span className="text-sm text-green" style={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <DollarSignIcon size={14} />
                {formatSalary(viewingJob.salaryMin, viewingJob.salaryMax)}
              </span>
            </div>

            {viewingJob.matchScore !== undefined && (
              <div
                style={{
                  background: 'var(--surface-subtle)',
                  border: '1px solid var(--border)',
                  borderRadius: '12px',
                  padding: '16px',
                  marginBottom: '18px'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
                  <h4 style={{ fontSize: '0.94rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <SparklesIcon size={16} className="text-accent" />
                    Explainable Match Breakdown
                  </h4>
                  {viewingJob.matchRating && (
                    <span className="text-xs text-accent" style={{ fontWeight: 700 }}>
                      {viewingJob.matchRating}
                    </span>
                  )}
                </div>

                {viewingJob.matchBreakdown?.summary && (
                  <p className="text-xs text-secondary" style={{ marginBottom: '12px', lineHeight: 1.5 }}>
                    {viewingJob.matchBreakdown.summary}
                  </p>
                )}

                {Array.isArray(viewingJob.recommendationReasons) && viewingJob.recommendationReasons.length > 0 && (
                  <div style={{ marginBottom: '12px', padding: '10px 12px', borderRadius: '8px', background: 'var(--accent-bg)', border: '1px solid var(--accent-border)' }}>
                    <span className="text-xs" style={{ fontWeight: 700, color: 'var(--text-h)', display: 'block', marginBottom: '4px' }}>
                      Why This Job Is Recommended:
                    </span>
                    <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '0.78rem', color: 'var(--text)', lineHeight: 1.5 }}>
                      {viewingJob.recommendationReasons.map((reason, idx) => (
                        <li key={idx}>{reason}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {Array.isArray(viewingJob.matchBreakdown?.components) && viewingJob.matchBreakdown.components.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '14px' }}>
                    {viewingJob.matchBreakdown.components.map((comp) => {
                      const pct = comp.maxScore > 0 ? Math.min(100, (comp.score / comp.maxScore) * 100) : 0;
                      return (
                        <div key={comp.key}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', fontWeight: 600, marginBottom: '4px' }}>
                            <span>{comp.label} ({comp.weightPercentage}% weight)</span>
                            <span>{comp.score} / {comp.maxScore} pts ({comp.rawPercentage}%)</span>
                          </div>
                          <div className="progress-bar-bg">
                            <div className="progress-bar-fill fill-accent" style={{ width: `${pct}%` }}></div>
                          </div>
                          <p className="text-xs text-muted" style={{ marginTop: '3px' }}>{comp.details}</p>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div>
                    <span className="text-xs text-green" style={{ fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                      ✓ Matched Skills ({viewingJob.matchedSkills?.length || 0}):
                    </span>
                    <div className="skills-cloud">
                      {(viewingJob.matchedSkills || []).length > 0 ? (
                        viewingJob.matchedSkills.map((sk) => (
                          <span key={sk} className="skill-tag-sm skill-tag-matched">
                            ✓ {sk}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-muted">No matched job skills found in resume.</span>
                      )}
                    </div>
                  </div>

                  {viewingJob.missingSkills && viewingJob.missingSkills.length > 0 && (
                    <div>
                      <span className="text-xs text-danger" style={{ fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                        Missing / Recommended Skills ({viewingJob.missingSkills.length}):
                      </span>
                      <div className="skills-cloud">
                        {viewingJob.missingSkills.map((sk) => (
                          <span key={sk} className="skill-tag-sm skill-tag-missing">
                            + {sk}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div style={{ marginBottom: '16px' }}>
              <h4 style={{ fontSize: '0.96rem', marginBottom: '6px' }}>Role Overview</h4>
              <p className="text-sm text-secondary" style={{ whiteSpace: 'pre-line', lineHeight: 1.55 }}>
                {viewingJob.description}
              </p>
            </div>

            {viewingJob.requirements && (
              <div>
                <h4 style={{ fontSize: '0.96rem', marginBottom: '6px' }}>Qualifications & Requirements</h4>
                <p className="text-sm text-secondary" style={{ whiteSpace: 'pre-line', lineHeight: 1.55 }}>
                  {viewingJob.requirements}
                </p>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};

export default RecommendedJobsSection;
