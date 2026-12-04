import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { SparklesIcon, BriefcaseIcon, UserIcon } from './Icons';
import { AlertBanner, FormField, ButtonSpinner } from './ui/FormControls';
import {
  validateEmail,
  validatePassword,
  validateRequiredText,
  validatePhone,
  hasErrors
} from '../utils/validation';

export const AuthModal = () => {
  const { login, register, loginAsDemoCandidate, loginAsDemoRecruiter, authError } = useAuth();
  const [selectedRole, setSelectedRole] = useState('recruiter');
  const [isRegister, setIsRegister] = useState(false);
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState('');

  // Form states
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [companyName, setCompanyName] = useState('');

  // Field validation states
  const [fieldErrors, setFieldErrors] = useState({});
  const [touched, setTouched] = useState({});

  const runValidation = (overrides = {}) => {
    const vals = { name, email, password, phone, companyName, ...overrides };
    const errs = {
      email: validateEmail(vals.email),
      password: validatePassword(vals.password, { isRegister })
    };

    if (isRegister) {
      errs.name = validateRequiredText(vals.name, 'Full name', { min: 2, max: 80 });
      errs.phone = validatePhone(vals.phone);
      if (selectedRole === 'recruiter') {
        errs.companyName = validateRequiredText(vals.companyName, 'Company name', { min: 2, max: 100 });
      }
    }

    return errs;
  };

  const handleFieldBlur = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    setFieldErrors(runValidation());
  };

  const handleFieldChange = (field, value, setter) => {
    setter(value);
    if (touched[field]) {
      setFieldErrors(runValidation({ [field]: value }));
    }
  };

  const handleModeSwitch = (nextRegister) => {
    setIsRegister(nextRegister);
    setLocalError('');
    setFieldErrors({});
    setTouched({});
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errs = runValidation();
    setFieldErrors(errs);
    setTouched({ name: true, email: true, password: true, phone: true, companyName: true });

    if (hasErrors(errs)) {
      setLocalError('Please correct the highlighted fields before continuing.');
      return;
    }

    setLoading(true);
    setLocalError('');

    try {
      if (isRegister) {
        await register({
          name: name.trim(),
          email: email.trim(),
          password,
          phone: phone.trim(),
          role: selectedRole,
          companyName: selectedRole === 'recruiter' ? companyName.trim() : undefined
        });
      } else {
        await login(email.trim(), password);
      }
    } catch (err) {
      setLocalError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDemoCandidate = async () => {
    setLoading(true);
    setLocalError('');
    try {
      await loginAsDemoCandidate();
    } catch (err) {
      setLocalError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDemoRecruiter = async () => {
    setLoading(true);
    setLocalError('');
    try {
      await loginAsDemoRecruiter();
    } catch (err) {
      setLocalError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const activeError = localError || authError;

  return (
    <div className="auth-wrapper">
      <div className="card auth-card">
        <div className="auth-header">
          <div className="brand-icon mx-auto">
            <SparklesIcon size={24} />
          </div>
          <h2>
            {isRegister
              ? `Create ${selectedRole === 'recruiter' ? 'Recruiter' : 'Candidate'} Account`
              : selectedRole === 'recruiter'
              ? 'Recruiter & Hiring Portal'
              : 'Candidate Career Portal'}
          </h2>
          <p className="text-secondary text-sm">
            {selectedRole === 'recruiter'
              ? 'Manage job postings, screen candidates, review AI match scores, and shortlist talent.'
              : 'Upload your resume, get ATS scores, and discover personalized matching jobs.'}
          </p>

          {/* Role selector tabs */}
          <div
            className="role-switch-pills"
            style={{ marginTop: '16px', width: '100%', justifyContent: 'center' }}
            role="tablist"
            aria-label="Account role"
          >
            <button
              type="button"
              role="tab"
              aria-selected={selectedRole === 'recruiter'}
              className={`role-pill-btn ${selectedRole === 'recruiter' ? 'active' : ''}`}
              style={{ flex: 1 }}
              onClick={() => {
                setSelectedRole('recruiter');
                setFieldErrors({});
              }}
            >
              <BriefcaseIcon size={15} />
              <span>Recruiter</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={selectedRole === 'candidate'}
              className={`role-pill-btn ${selectedRole === 'candidate' ? 'active' : ''}`}
              style={{ flex: 1 }}
              onClick={() => {
                setSelectedRole('candidate');
                setFieldErrors({});
              }}
            >
              <UserIcon size={15} />
              <span>Candidate</span>
            </button>
          </div>
        </div>

        {/* 1-Click Demo Buttons */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {selectedRole === 'recruiter' ? (
            <button
              type="button"
              className="btn btn-demo"
              onClick={handleDemoRecruiter}
              disabled={loading}
            >
              {loading ? <ButtonSpinner /> : <SparklesIcon size={17} />}
              <span>1-Click Demo Recruiter Login (TechCorp)</span>
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-demo"
              onClick={handleDemoCandidate}
              disabled={loading}
            >
              {loading ? <ButtonSpinner /> : <SparklesIcon size={17} />}
              <span>1-Click Demo Candidate Login (Alex Sharma)</span>
            </button>
          )}
        </div>

        <div className="auth-divider">
          <span>or continue with email</span>
        </div>

        <AlertBanner
          type="error"
          message={activeError}
          onDismiss={() => setLocalError('')}
          className="mb-3"
        />

        <form onSubmit={handleSubmit} className="form-stack" style={{ marginTop: activeError ? '14px' : 0 }} noValidate>
          {isRegister && (
            <FormField
              id="auth-name"
              label="Full Name"
              required
              error={touched.name ? fieldErrors.name : ''}
            >
              <input
                id="auth-name"
                type="text"
                className={touched.name && fieldErrors.name ? 'is-invalid' : ''}
                placeholder={selectedRole === 'recruiter' ? 'e.g. Sarah Jenkins' : 'e.g. Alex Sharma'}
                value={name}
                onChange={(e) => handleFieldChange('name', e.target.value, setName)}
                onBlur={() => handleFieldBlur('name')}
                aria-invalid={Boolean(touched.name && fieldErrors.name)}
                aria-describedby={touched.name && fieldErrors.name ? 'auth-name-error' : undefined}
              />
            </FormField>
          )}

          {isRegister && selectedRole === 'recruiter' && (
            <FormField
              id="auth-company"
              label="Company Name"
              required
              error={touched.companyName ? fieldErrors.companyName : ''}
            >
              <input
                id="auth-company"
                type="text"
                className={touched.companyName && fieldErrors.companyName ? 'is-invalid' : ''}
                placeholder="e.g. TechCorp Solutions"
                value={companyName}
                onChange={(e) => handleFieldChange('companyName', e.target.value, setCompanyName)}
                onBlur={() => handleFieldBlur('companyName')}
                aria-invalid={Boolean(touched.companyName && fieldErrors.companyName)}
                aria-describedby={touched.companyName && fieldErrors.companyName ? 'auth-company-error' : undefined}
              />
            </FormField>
          )}

          <FormField
            id="auth-email"
            label="Email Address"
            required
            error={touched.email ? fieldErrors.email : ''}
          >
            <input
              id="auth-email"
              type="email"
              className={touched.email && fieldErrors.email ? 'is-invalid' : ''}
              placeholder={
                selectedRole === 'recruiter' ? 'recruiter@techcorp.com' : 'candidate@example.com'
              }
              value={email}
              onChange={(e) => handleFieldChange('email', e.target.value, setEmail)}
              onBlur={() => handleFieldBlur('email')}
              aria-invalid={Boolean(touched.email && fieldErrors.email)}
              aria-describedby={touched.email && fieldErrors.email ? 'auth-email-error' : undefined}
            />
          </FormField>

          <FormField
            id="auth-password"
            label="Password"
            required
            error={touched.password ? fieldErrors.password : ''}
            hint={isRegister ? 'Minimum 6 characters required' : ''}
          >
            <input
              id="auth-password"
              type="password"
              className={touched.password && fieldErrors.password ? 'is-invalid' : ''}
              placeholder="••••••••"
              value={password}
              onChange={(e) => handleFieldChange('password', e.target.value, setPassword)}
              onBlur={() => handleFieldBlur('password')}
              aria-invalid={Boolean(touched.password && fieldErrors.password)}
              aria-describedby={touched.password && fieldErrors.password ? 'auth-password-error' : undefined}
            />
          </FormField>

          {isRegister && (
            <FormField
              id="auth-phone"
              label="Phone Number"
              hint="Optional — used for recruiter outreach"
              error={touched.phone ? fieldErrors.phone : ''}
            >
              <input
                id="auth-phone"
                type="tel"
                className={touched.phone && fieldErrors.phone ? 'is-invalid' : ''}
                placeholder="+1 555-0199"
                value={phone}
                onChange={(e) => handleFieldChange('phone', e.target.value, setPhone)}
                onBlur={() => handleFieldBlur('phone')}
                aria-invalid={Boolean(touched.phone && fieldErrors.phone)}
                aria-describedby={touched.phone && fieldErrors.phone ? 'auth-phone-error' : undefined}
              />
            </FormField>
          )}

          <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
            {loading && <ButtonSpinner />}
            <span>{loading ? 'Authenticating...' : isRegister ? 'Create Account & Enter' : 'Sign In'}</span>
          </button>
        </form>

        <div className="auth-footer">
          {isRegister ? (
            <p className="text-sm text-secondary">
              Already have an account?{' '}
              <button
                type="button"
                className="btn btn-link"
                onClick={() => handleModeSwitch(false)}
              >
                Sign In
              </button>
            </p>
          ) : (
            <p className="text-sm text-secondary">
              Don&apos;t have an account yet?{' '}
              <button
                type="button"
                className="btn btn-link"
                onClick={() => handleModeSwitch(true)}
              >
                Create Account
              </button>
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

export default AuthModal;
