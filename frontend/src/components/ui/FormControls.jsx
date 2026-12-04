import React from 'react';
import { AlertCircleIcon, CheckCircleIcon, InfoIcon, XIcon } from '../Icons';

export const ButtonSpinner = () => <span className="btn-spinner" aria-hidden="true" />;

export const AlertBanner = ({ type = 'info', message, onDismiss, className = '' }) => {
  if (!message) return null;

  const variantClass =
    type === 'success'
      ? 'alert-success'
      : type === 'error'
      ? 'alert-error'
      : type === 'warning'
      ? 'alert-warning'
      : 'alert-info';

  const Icon =
    type === 'success'
      ? CheckCircleIcon
      : type === 'error' || type === 'warning'
      ? AlertCircleIcon
      : InfoIcon;

  return (
    <div
      className={`alert-banner ${variantClass} ${className}`}
      role={type === 'error' ? 'alert' : 'status'}
      aria-live="polite"
    >
      <Icon size={18} />
      <span style={{ flex: 1 }}>{message}</span>
      {onDismiss && (
        <button
          type="button"
          className="alert-close-btn"
          onClick={onDismiss}
          aria-label="Dismiss message"
        >
          <XIcon size={16} />
        </button>
      )}
    </div>
  );
};

export const FieldError = ({ id, error }) => {
  if (!error) return null;
  return (
    <span id={id} className="field-error" role="alert">
      <AlertCircleIcon size={13} />
      <span>{error}</span>
    </span>
  );
};

export const FormField = ({
  id,
  label,
  required = false,
  error = '',
  hint = '',
  charCount,
  maxLength,
  children
}) => {
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className="form-group">
      {label && (
        <label className="form-label" htmlFor={id}>
          <span>
            {label}
            {required && <span className="required-star" aria-hidden="true">*</span>}
          </span>
        </label>
      )}

      {children}

      {(error || hint || typeof charCount === 'number') && (
        <div className="field-meta-row">
          {error ? (
            <FieldError id={errorId} error={error} />
          ) : hint ? (
            <span className="field-hint">{hint}</span>
          ) : (
            <span />
          )}

          {typeof charCount === 'number' && maxLength && (
            <span className={`char-counter ${charCount > maxLength ? 'over-limit' : ''}`}>
              {charCount}/{maxLength}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
