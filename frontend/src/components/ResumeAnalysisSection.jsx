import React, { useState, useEffect, useCallback } from 'react';
import { candidateAPI } from '../services/api';
import { SparklesIcon, CheckCircleIcon, AlertCircleIcon, ArrowRightIcon } from './Icons';
import { Card } from './ui/Card';
import { AnalysisSkeleton, EmptyState } from './ui/StateFeedback';

export const ResumeAnalysisSection = ({ onNavigateToJobs, onNavigateToUpload }) => {
  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchAnalysis = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await candidateAPI.getResumeAnalysis();
      if (res.analysis) {
        setAnalysis(res.analysis);
      }
    } catch (err) {
      setError(err.message);
      setAnalysis(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAnalysis();
  }, [fetchAnalysis]);

  const getScoreColor = (score) => {
    if (score >= 80) return 'score-green';
    if (score >= 60) return 'score-amber';
    return 'score-red';
  };

  if (loading) {
    return <AnalysisSkeleton />;
  }

  if (error || !analysis) {
    return (
      <div className="section-container">
        <EmptyState
          icon={SparklesIcon}
          title="No Resume Analysis Available"
          description="Upload your resume to generate a detailed ATS compatibility audit, skill extraction matrix, and personalized keyword recommendations."
          action={
            <button type="button" className="btn btn-primary" onClick={onNavigateToUpload}>
              Go to Resume Upload
            </button>
          }
        />
      </div>
    );
  }

  const breakdown = analysis.breakdown || {};
  const atsScore = analysis.atsScore || 0;

  return (
    <div className="section-container">
      <div className="section-header">
        <div>
          <h2>AI Resume & ATS Compatibility Analysis</h2>
          <p className="text-secondary">
            In-depth evaluation of your resume formatting, keyword density, and industry benchmark readiness.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={onNavigateToJobs}
        >
          Explore Matched Jobs <ArrowRightIcon size={16} />
        </button>
      </div>

      <div className="analysis-summary-grid">
        {/* Score Dial Card */}
        <Card className="score-gauge-card">
          <div className={`gauge-circle ${getScoreColor(atsScore)}`}>
            <span className="gauge-number">{atsScore}</span>
            <span className="gauge-denom">/ 100</span>
          </div>
          <h3>{atsScore >= 80 ? 'ATS Optimized' : atsScore >= 65 ? 'Good Alignment' : 'Needs Optimization'}</h3>
          <p className="text-secondary text-sm" style={{ marginTop: '6px' }}>
            {atsScore >= 80
              ? 'Your resume possesses strong keyword density and standard ATS structural formatting.'
              : 'A few adjustments to section headings and quantifiable achievements will boost your score.'}
          </p>
        </Card>

        {/* Category Breakdown */}
        <Card className="breakdown-card">
          <h3>ATS Category Breakdown</h3>
          <div className="breakdown-list">
            <div className="breakdown-item">
              <div className="breakdown-header">
                <span>Contact Info & Links</span>
                <span className="breakdown-pts">{breakdown.contactInfo?.score || 0} / {breakdown.contactInfo?.max || 20}</span>
              </div>
              <div className="progress-bar-bg">
                <div
                  className="progress-bar-fill fill-accent"
                  style={{ width: `${((breakdown.contactInfo?.score || 0) / (breakdown.contactInfo?.max || 20)) * 100}%` }}
                ></div>
              </div>
              <p className="text-xs text-muted" style={{ marginTop: '4px' }}>{breakdown.contactInfo?.feedback}</p>
            </div>

            <div className="breakdown-item">
              <div className="breakdown-header">
                <span>Keyword & Skills Density</span>
                <span className="breakdown-pts">{breakdown.skillsDensity?.score || 0} / {breakdown.skillsDensity?.max || 30}</span>
              </div>
              <div className="progress-bar-bg">
                <div
                  className="progress-bar-fill fill-green"
                  style={{ width: `${((breakdown.skillsDensity?.score || 0) / (breakdown.skillsDensity?.max || 30)) * 100}%` }}
                ></div>
              </div>
              <p className="text-xs text-muted" style={{ marginTop: '4px' }}>{breakdown.skillsDensity?.feedback}</p>
            </div>

            <div className="breakdown-item">
              <div className="breakdown-header">
                <span>Experience & Action Verbs</span>
                <span className="breakdown-pts">{breakdown.experienceAndImpact?.score || 0} / {breakdown.experienceAndImpact?.max || 25}</span>
              </div>
              <div className="progress-bar-bg">
                <div
                  className="progress-bar-fill fill-blue"
                  style={{ width: `${((breakdown.experienceAndImpact?.score || 0) / (breakdown.experienceAndImpact?.max || 25)) * 100}%` }}
                ></div>
              </div>
              <p className="text-xs text-muted" style={{ marginTop: '4px' }}>{breakdown.experienceAndImpact?.feedback}</p>
            </div>

            <div className="breakdown-item">
              <div className="breakdown-header">
                <span>Structure, Length & Readability</span>
                <span className="breakdown-pts">{breakdown.structureAndFormat?.score || 0} / {breakdown.structureAndFormat?.max || 25}</span>
              </div>
              <div className="progress-bar-bg">
                <div
                  className="progress-bar-fill fill-purple"
                  style={{ width: `${((breakdown.structureAndFormat?.score || 0) / (breakdown.structureAndFormat?.max || 25)) * 100}%` }}
                ></div>
              </div>
              <p className="text-xs text-muted" style={{ marginTop: '4px' }}>{breakdown.structureAndFormat?.feedback}</p>
            </div>
          </div>
        </Card>
      </div>

      {/* Skills Matrix */}
      <div className="skills-matrix-grid">
        <Card>
          <div className="matrix-title">
            <CheckCircleIcon size={20} className="text-green" />
            <h3>Identified Skills ({analysis.matchedSkills?.length || 0})</h3>
          </div>
          <p className="text-sm text-secondary" style={{ marginBottom: '12px' }}>
            Skills extracted directly from your resume that are sought after by employers:
          </p>
          {(analysis.matchedSkills || []).length === 0 ? (
            <p className="text-xs text-muted">No core skills detected yet.</p>
          ) : (
            <div className="skills-cloud">
              {(analysis.matchedSkills || []).map((skill) => (
                <span key={skill} className="skill-pill-green">
                  ✓ {skill}
                </span>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <div className="matrix-title">
            <AlertCircleIcon size={20} className="text-amber" />
            <h3>Recommended Skills to Target</h3>
          </div>
          <p className="text-sm text-secondary" style={{ marginBottom: '12px' }}>
            In-demand competencies that would increase your overall ATS profile match:
          </p>
          {(analysis.missingSkills || []).length === 0 ? (
            <p className="text-xs text-green">Great coverage — no critical skill gaps flagged.</p>
          ) : (
            <div className="skills-cloud">
              {(analysis.missingSkills || []).map((skill) => (
                <span key={skill} className="skill-pill-amber">
                  + {skill}
                </span>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Extracted Education & Experience */}
      {(analysis.education?.length > 0 || analysis.experience?.length > 0) && (
        <div className="skills-matrix-grid">
          <Card>
            <div className="matrix-title">
              <CheckCircleIcon size={20} className="text-accent" />
              <h3>Extracted Education</h3>
            </div>
            {analysis.education?.length > 0 ? (
              <div className="skills-cloud">
                {analysis.education.map((edu, idx) => (
                  <span key={idx} className="skill-pill">
                    {edu}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted">No degree qualifications detected.</p>
            )}
          </Card>

          <Card>
            <div className="matrix-title">
              <SparklesIcon size={20} className="text-accent" />
              <h3>Extracted Experience</h3>
            </div>
            {analysis.experience?.length > 0 ? (
              <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '0.84rem', color: 'var(--text)', lineHeight: 1.55 }}>
                {analysis.experience.slice(0, 6).map((exp, idx) => (
                  <li key={idx}>{exp}</li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted">No work experience lines detected.</p>
            )}
          </Card>
        </div>
      )}

      {/* AI Recommendations */}
      <Card>
        <div className="card-header-flex">
          <div className="matrix-title" style={{ marginBottom: 0 }}>
            <SparklesIcon size={20} className="text-accent" />
            <h3>Tailored Recommendations</h3>
          </div>
        </div>
        {(analysis.recommendations || []).length === 0 ? (
          <p className="text-sm text-secondary">Your resume passes all baseline ATS checks.</p>
        ) : (
          <div className="recommendations-list">
            {(analysis.recommendations || []).map((rec, index) => (
              <div key={index} className="recommendation-item">
                <div className="rec-index">{index + 1}</div>
                <div className="rec-text">{rec}</div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};

export default ResumeAnalysisSection;
