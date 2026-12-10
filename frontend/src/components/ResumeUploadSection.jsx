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
        text: `Resume "${file.name}" uploaded and analyzed! Skills, education, and experience extracted.`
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

  const handleDownloadOwnResume = async () => {
    if (!activeResume) return;
    try {
      const blob = await candidateAPI.downloadResume(activeResume.id);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', activeResume.fileName || 'resume.pdf');
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => window.URL.revokeObjectURL(url), 5000);
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message || 'Failed to download resume' });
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
          <h2>Resume Upload &amp; AI Extraction</h2>
          <p className="text-secondary">
            Upload your PDF or DOCX resume to extract your skills, education, and experience and match with available jobs.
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
            <h3>{uploading ? 'Analyzing Resume with AI...' : 'Drop your PDF or DOCX resume here'}</h3>
            <p className="text-secondary text-sm">
              Supports PDF and DOCX files up to 10MB
            </p>

            {uploading && (
              <div className="upload-progress-container">
                <div className="progress-bar-bg">
                  <div className="progress-bar-fill" style={{ width: `${progress}%` }}></div>
                </div>
                <span className="progress-text">{progress}% Uploading &amp; Extracting...</span>
              </div>
            )}

            {!uploading && (
              <button type="button" className="btn btn-primary" style={{ marginTop: '6px' }}>
                Select PDF / DOCX File
              </button>
            )}
          </div>
        </div>

        {/* Active Resume Card */}
        <Card>
          <div className="card-header-flex">
            <h3>Active Resume &amp; Extracted Profile</h3>
            {activeResume && (
              <span className="status-pill status-active">
                <CheckCircleIcon size={13} /> Ready to Apply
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
              <div className="file-meta-box" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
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
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleDownloadOwnResume}>
                  Download
                </button>
              </div>

              {/* Extracted Skills */}
              <div className="extracted-skills-group">
                <span className="group-label">
                  Extracted Skills ({activeResume.skills?.length || 0}):
                </span>
                {activeResume.skills && activeResume.skills.length > 0 ? (
                  <div className="skills-cloud">
                    {activeResume.skills.map((s) => (
                      <span key={s} className="skill-pill-sm skill-tag-matched">
                        {s}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted">No skills detected.</p>
                )}
              </div>

              {/* Extracted Education */}
              <div className="extracted-skills-group">
                <span className="group-label">Extracted Education:</span>
                {activeResume.education && activeResume.education.length > 0 ? (
                  <div className="skills-cloud">
                    {activeResume.education.map((edu, idx) => (
                      <span key={idx} className="skill-pill-sm">
                        {edu}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted">No formal degree tags detected.</p>
                )}
              </div>

              {/* Extracted Experience */}
              <div className="extracted-skills-group">
                <span className="group-label">Extracted Experience:</span>
                {activeResume.experience && activeResume.experience.length > 0 ? (
                  <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '0.82rem', color: 'var(--text)', lineHeight: 1.5 }}>
                    {activeResume.experience.slice(0, 5).map((exp, idx) => (
                      <li key={idx}>{exp}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-muted">No work experience entries detected.</p>
                )}
              </div>

              {activeResume.contactInfo && (activeResume.contactInfo.email || activeResume.contactInfo.phone) && (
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
              description="Upload your PDF or DOCX resume on the left to extract your skills, education, and experience and unlock Apply Now."
            />
          )}
        </Card>
      </div>
    </div>
  );
};

export default ResumeUploadSection;
