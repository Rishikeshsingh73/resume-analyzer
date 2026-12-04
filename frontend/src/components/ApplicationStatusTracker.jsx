import React, { useState, useEffect, useCallback } from 'react';
import { candidateAPI } from '../services/api';
import { CheckCircleIcon, XCircleIcon, RefreshCwIcon } from './Icons';
import { Modal } from './ui/Modal';
import { AlertBanner } from './ui/FormControls';

export const ApplicationStatusTracker = ({ applicationId, onClose }) => {
  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchStatus = useCallback(async () => {
    if (!applicationId) return;
    try {
      setLoading(true);
      setError(null);
      const res = await candidateAPI.getApplicationStatus(applicationId);
      if (res.application) {
        setDetails(res.application);
      }
    } catch (err) {
      setError(err.message || 'Unable to load application timeline.');
    } finally {
      setLoading(false);
    }
  }, [applicationId]);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  const canonicalStatus = details?.currentStatus === 'hired' ? 'selected' : details?.currentStatus || 'applied';
  const displayLabel =
    details?.statusLabel ||
    (canonicalStatus === 'selected'
      ? 'Selected'
      : canonicalStatus.charAt(0).toUpperCase() + canonicalStatus.slice(1).replace('_', ' '));

  return (
    <Modal
      open={Boolean(applicationId)}
      onClose={onClose}
      subtitle={details?.company || 'Application Status'}
      title={details?.jobTitle || 'Application Progress'}
      footer={
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          Close Status Tracker
        </button>
      }
    >
      {loading ? (
        <div style={{ padding: '40px 16px', textAlign: 'center' }}>
          <div className="spinner"></div>
          <p className="text-secondary text-sm">Loading application timeline...</p>
        </div>
      ) : error || !details ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <AlertBanner type="error" message={`Failed to load application status: ${error}`} />
          <div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={fetchStatus}>
              <RefreshCwIcon size={14} /> Retry
            </button>
          </div>
        </div>
      ) : (
        <div>
          <div className="app-summary-bar">
            <div>
              <span className="app-summary-label">Match Score</span>
              <span className="app-summary-value text-accent">{details.matchScore}%</span>
            </div>
            <div>
              <span className="app-summary-label">Submitted On</span>
              <span className="app-summary-value">
                {new Date(details.appliedAt).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric'
                })}
              </span>
            </div>
            <div>
              <span className="app-summary-label">Current Status</span>
              <span className={`status-pill status-${canonicalStatus}`}>
                {displayLabel}
              </span>
            </div>
          </div>

          <h4 className="tracker-heading">Application Progression (Applied • Shortlisted • Rejected / Selected)</h4>
          <div className="stepper-container">
            {details.stages.map((stage, idx) => {
              const isCurrent =
                stage.key === canonicalStatus ||
                (stage.key === 'selected' && (canonicalStatus === 'selected' || canonicalStatus === 'hired')) ||
                (stage.key === 'rejected' && canonicalStatus === 'rejected');

              return (
                <div
                  key={stage.key}
                  className={`stepper-step ${stage.isComplete ? 'step-completed' : ''} ${isCurrent ? 'step-current' : ''}`}
                >
                  <div className="step-indicator">
                    <div
                      className="step-circle"
                      style={
                        stage.isComplete && stage.key === 'rejected'
                          ? { background: 'var(--danger-bg)', color: 'var(--danger)', borderColor: 'var(--danger)' }
                          : stage.isComplete && stage.key === 'selected'
                          ? { background: 'var(--accent-bg)', color: 'var(--accent)', borderColor: 'var(--accent)' }
                          : {}
                      }
                    >
                      {stage.isComplete ? (
                        stage.key === 'rejected' ? (
                          <XCircleIcon size={16} />
                        ) : (
                          <CheckCircleIcon size={16} />
                        )
                      ) : (
                        <span>{idx + 1}</span>
                      )}
                    </div>
                    {idx < details.stages.length - 1 && <div className="step-line"></div>}
                  </div>

                  <div className="step-details">
                    <h5 className="step-title">{stage.label}</h5>
                    <p className="step-desc">{stage.description}</p>
                    {stage.date && (
                      <span className="step-date">
                        Updated {new Date(stage.date).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="recruiter-notes-card">
            <h4>Hiring Team Feedback</h4>
            <p className="recruiter-notes-text">
              {details.recruiterNotes || 'No notes left by recruiter yet. Evaluation is in progress.'}
            </p>
          </div>
        </div>
      )}
    </Modal>
  );
};

export default ApplicationStatusTracker;
