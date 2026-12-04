import React, { useState, useEffect, useRef, useCallback } from 'react';
import { candidateAPI } from '../services/api';
import { UploadCloudIcon, FileTextIcon, CheckCircleIcon } from './Icons';
import { Card } from './ui/Card';
import { AlertBanner } from './ui/FormControls';
import { EmptyState, Skeleton } from './ui/StateFeedback';
import { validateResumeFile } from '../utils/validation';

export const ResumeUploadSection = ({ onUploadSuccess }) => {
  const [activeResume, setActiveResume] = useState(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const [statusMsg, setStatusMsg] = useState({ type: '', text: '' });
  const [showExtractedText, setShowExtractedText] = useState(false);
  const fileInputRef = useRef(null);

  const fetchActiveResume = useCallback(async () => {
    try {
      setLoading(true);
      const res = await candidateAPI.getResume();
      if (res.resume) {
        setActiveResume(res.resume);
      }
    } catch {
      // 404 is expected when no resume has been uploaded yet
      setActiveResume(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchActiveResume();
  }, [fetchActiveResume]);

  const handleFile = async (file) => {
    if (!file) return;

    const validationError = validateResumeFile(file);
    if (validationError) {
      setStatusMsg({ type: 'error', text: validationError });
      return;
    }

    setUploading(true);
    setProgress(10);
    setStatusMsg({ type: '', text: '' });

    try {
      const res = await candidateAPI.uploadResume(file, (percent) => {
        setProgress(Math.max(15, percent));
      });

      setStatusMsg({
        type: 'success',
        text: `Resume "${file.name}" uploaded and parsed successfully! ATS score computed.`
      });

      await fetchActiveResume();

      if (onUploadSuccess) {
        onUploadSuccess(res);
      }
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message });
    } finally {
      setUploading(false);
      setProgress(0);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    if (!uploading && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    if (!uploading) setDragOver(true);
  };

  const handleDragLeave = () => {
    setDragOver(false);
  };

  const formatFileSize = (bytes) => {
    if (!bytes) return 'Unknown size';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="section-container">
      <div className="section-header">
        <div>
          <h2>Resume Upload & Text Extraction</h2>
          <p className="text-secondary">
            Upload your resume in PDF, DOCX, DOC, or TXT format for automatic skill extraction and AI-driven ATS evaluation.
          </p>
        </div>
      </div>

      <AlertBanner
        type={statusMsg.type || 'info'}
        message={statusMsg.text}
        onDismiss={() => setStatusMsg({ type: '', text: '' })}
      />

      <div className="upload-grid">
        {/* Upload Zone */}
        <div
          role="button"
          tabIndex={uploading ? -1 : 0}
          aria-label="Upload resume file"
          className={`card dropzone-card ${dragOver ? 'drag-over' : ''} ${statusMsg.type === 'error' ? 'has-error' : ''}`}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onClick={() => !uploading && fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if (!uploading && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
        >
          <input
            type="file"
            ref={fileInputRef}
            style={{ display: 'none' }}
            accept=".pdf,.docx,.doc,.txt"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                handleFile(e.target.files[0]);
              }
            }}
          />

          <div className="dropzone-content">
            <div className="upload-icon-circle">
              <UploadCloudIcon size={32} />
            </div>
            <h3>{uploading ? 'Processing Resume...' : 'Drop your resume here, or click to browse'}</h3>
            <p className="text-secondary text-sm">
              Supports PDF, DOCX, DOC, and TXT files up to 10MB
            </p>

            {uploading && (
              <div className="upload-progress-container">
                <div className="progress-bar-bg">
                  <div className="progress-bar-fill" style={{ width: `${progress}%` }}></div>
                </div>
                <span className="progress-text">{progress}% Uploading & Parsing...</span>
              </div>
            )}

            {!uploading && (
              <button type="button" className="btn btn-primary" style={{ marginTop: '6px' }}>
                Select Resume File
              </button>
            )}
          </div>
        </div>

        {/* Active Resume Card */}
        <Card>
          <div className="card-header-flex">
            <h3>Active Resume</h3>
            {activeResume && (
              <span className="status-pill status-active">
                <CheckCircleIcon size={13} /> Ready for Applications
              </span>
            )}
          </div>

          {loading ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }} aria-busy="true">
              <Skeleton style={{ height: '68px', width: '100%' }} />
              <Skeleton className="skeleton-line-sm" style={{ width: '40%' }} />
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <Skeleton className="skeleton-pill" />
                <Skeleton className="skeleton-pill" />
                <Skeleton className="skeleton-pill" />
              </div>
            </div>
          ) : activeResume ? (
            <div>
              <div className="file-meta-box">
                <FileTextIcon size={30} className="text-accent" />
                <div>
                  <h4 className="file-name">{activeResume.fileName}</h4>
                  <p className="file-sub">
                    {formatFileSize(activeResume.fileSize)} • Uploaded{' '}
                    {new Date(activeResume.uploadedAt).toLocaleDateString(undefined, {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric'
                    })}
                  </p>
                </div>
              </div>

              {activeResume.skills && activeResume.skills.length > 0 && (
                <div className="extracted-skills-group">
                  <span className="group-label">Extracted Skills ({activeResume.skills.length}):</span>
                  <div className="skills-cloud">
                    {activeResume.skills.map((s) => (
                      <span key={s} className="skill-pill-sm">
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {activeResume.contactInfo && (
                <div className="contact-preview-box">
                  <span className="group-label">Detected Contact Info:</span>
                  <p className="text-sm">
                    {activeResume.contactInfo.email && `${activeResume.contactInfo.email} `}
                    {activeResume.contactInfo.phone && `• ${activeResume.contactInfo.phone}`}
                  </p>
                </div>
              )}

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowExtractedText(!showExtractedText)}
              >
                {showExtractedText ? 'Hide Extracted Text' : 'View Extracted Text'}
              </button>

              {showExtractedText && (
                <div className="extracted-text-box">
                  <pre>{activeResume.extractedText || 'No text extracted.'}</pre>
                </div>
              )}
            </div>
          ) : (
            <EmptyState
              icon={FileTextIcon}
              title="No Resume Uploaded Yet"
              description="Upload your resume on the left to calculate your ATS score, extract skills, and unlock 1-click applications."
            />
          )}
        </Card>
      </div>
    </div>
  );
};

export default ResumeUploadSection;
