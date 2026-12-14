import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { SparklesIcon, BriefcaseIcon, UserIcon, CheckCircleIcon, RefreshCwIcon } from './Icons';
import { AlertBanner, FormField, ButtonSpinner } from './ui/FormControls';
import {
  validateEmail,
  validatePassword,
  validateRequiredText,
  validatePhone,
  hasErrors
} from '../utils/validation';

const OTP_LENGTH = 6;

export const AuthModal = () => {
  const {
    login,
    sendRegistrationOtp,
    resendRegistrationOtp,
    verifyRegistrationOtp,
    authError
  } = useAuth();

  const [selectedRole, setSelectedRole] = useState('recruiter');
  const [isRegister, setIsRegister] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [localError, setLocalError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  // OTP Step states
  const [otpStep, setOtpStep] = useState(false);
  const [pendingEmail, setPendingEmail] = useState('');
  const [pendingRole, setPendingRole] = useState('recruiter');
  const [otpDigits, setOtpDigits] = useState(Array(OTP_LENGTH).fill(''));
  const [resendCooldown, setResendCooldown] = useState(0);
  const [otpExpiryMinutes, setOtpExpiryMinutes] = useState(10);
  const otpInputRefs = useRef([]);

  // Form states
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [companyName, setCompanyName] = useState('');

  // Field validation states
  const [fieldErrors, setFieldErrors] = useState({});
  const [touched, setTouched] = useState({});

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  useEffect(() => {
    if (otpStep && otpInputRefs.current[0]) {
      otpInputRefs.current[0].focus();
    }
  }, [otpStep]);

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

  const resetOtpFlow = () => {
    setOtpStep(false);
    setPendingEmail('');
    setOtpDigits(Array(OTP_LENGTH).fill(''));
    setResendCooldown(0);
    setStatusMessage('');
    setLocalError('');
  };

  const handleModeSwitch = (nextRegister) => {
    setIsRegister(nextRegister);
    resetOtpFlow();
    setFieldErrors({});
    setTouched({});
  };

  const handleOtpDigitChange = (index, rawValue) => {
    const cleaned = rawValue.replace(/\D/g, '');
    if (!cleaned) {
      const next = [...otpDigits];
      next[index] = '';
      setOtpDigits(next);
      return;
    }

    // Handle multi-digit paste or mobile autofill
    if (cleaned.length > 1) {
      const next = Array(OTP_LENGTH).fill('');
      const chars = cleaned.slice(0, OTP_LENGTH).split('');
      chars.forEach((ch, idx) => {
        next[idx] = ch;
      });
      setOtpDigits(next);
      const focusIdx = Math.min(chars.length, OTP_LENGTH - 1);
      otpInputRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...otpDigits];
    next[index] = cleaned;
    setOtpDigits(next);
    if (index < OTP_LENGTH - 1) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (e) => {
    const pasted = (e.clipboardData?.getData('text') || '').replace(/\D/g, '');
    if (!pasted) return;
    e.preventDefault();
    const next = Array(OTP_LENGTH).fill('');
    pasted
      .slice(0, OTP_LENGTH)
      .split('')
      .forEach((ch, idx) => {
        next[idx] = ch;
      });
    setOtpDigits(next);
    const focusIdx = Math.min(pasted.length, OTP_LENGTH) - 1;
    if (focusIdx >= 0) {
      otpInputRefs.current[focusIdx]?.focus();
    }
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
    setStatusMessage('');

    try {
      if (isRegister) {
        const res = await sendRegistrationOtp({
          name: name.trim(),
          email: email.trim(),
          password,
          phone: phone.trim(),
          role: selectedRole,
          companyName: selectedRole === 'recruiter' ? companyName.trim() : undefined
        });
        setPendingEmail(res.email || email.trim().toLowerCase());
        setPendingRole(selectedRole);
        setOtpDigits(Array(OTP_LENGTH).fill(''));
        setOtpExpiryMinutes(res.expiresInMinutes || 10);
        setResendCooldown(res.resendCooldownSeconds || 30);
        setStatusMessage(
          res.message || `6-digit OTP sent to ${email.trim()}. Check your Gmail inbox to verify.`
        );
        setOtpStep(true);
      } else {
        await login(email.trim(), password);
      }
    } catch (err) {
      if (err.code === 'OTP_COOLDOWN' && err.retryAfterSeconds) {
        setPendingEmail(email.trim().toLowerCase());
        setPendingRole(selectedRole);
        setResendCooldown(err.retryAfterSeconds);
        setOtpStep(true);
      }
      setLocalError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    const otpCode = otpDigits.join('');
    if (otpCode.length !== OTP_LENGTH) {
      setLocalError('Please enter all 6 digits of the verification OTP sent to your Gmail.');
      return;
    }

    setLoading(true);
    setLocalError('');
    setStatusMessage('');

    try {
      await verifyRegistrationOtp(pendingEmail, otpCode);
    } catch (err) {
      setLocalError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || resending) return;
    setResending(true);
    setLocalError('');
    setStatusMessage('');

    try {
      const res = await resendRegistrationOtp(pendingEmail);
      setOtpDigits(Array(OTP_LENGTH).fill(''));
      setOtpExpiryMinutes(res.expiresInMinutes || 10);
      setResendCooldown(res.resendCooldownSeconds || 30);
      setStatusMessage(res.message || `A new 6-digit OTP has been sent to ${pendingEmail}.`);
      otpInputRefs.current[0]?.focus();
    } catch (err) {
      if (err.retryAfterSeconds) {
        setResendCooldown(err.retryAfterSeconds);
      }
      setLocalError(err.message);
    } finally {
      setResending(false);
    }
  };

  const activeError = localError || authError;
  const activeRoleLabel = (otpStep ? pendingRole : selectedRole) === 'recruiter' ? 'Recruiter' : 'Candidate';

  return (
    <div className="auth-wrapper">
      <video
        className="auth-bg-video"
        autoPlay
        loop
        muted
        playsInline
        preload="auto"
        aria-hidden="true"
        tabIndex={-1}
      >
        <source src="/videos/interview-bg.mp4" type="video/mp4" />
        <source src="https://assets.mixkit.co/videos/46022/46022-720.mp4" type="video/mp4" />
      </video>
      <div className="auth-bg-overlay" aria-hidden="true" />
      <div className="card auth-card">
        <div className="auth-header">
          <div className="brand-icon mx-auto">
            <SparklesIcon size={24} />
          </div>
          <h2>
            {otpStep
              ? `Verify Gmail for ${activeRoleLabel} Account`
              : isRegister
              ? `Create ${selectedRole === 'recruiter' ? 'Recruiter' : 'Candidate'} Account`
              : selectedRole === 'recruiter'
              ? 'Recruiter & Hiring Portal'
              : 'Candidate Career Portal'}
          </h2>
          <p className="text-secondary text-sm">
            {otpStep
              ? `Enter the 6-digit OTP sent to ${pendingEmail} to activate your ${activeRoleLabel.toLowerCase()} account.`
              : selectedRole === 'recruiter'
              ? 'Manage job postings, screen candidates, review AI match scores, and shortlist talent.'
              : 'Upload your resume, get ATS scores, and discover personalized matching jobs.'}
          </p>

          {/* Role selector tabs (hidden during OTP verification to keep pending role consistent) */}
          {!otpStep && (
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
          )}
        </div>

        <AlertBanner
          type="success"
          message={statusMessage}
          onDismiss={() => setStatusMessage('')}
          className="mb-3"
        />

        <AlertBanner
          type="error"
          message={activeError}
          onDismiss={() => setLocalError('')}
          className="mb-3"
        />

        {otpStep ? (
          <form onSubmit={handleVerifyOtp} className="form-stack" noValidate>
            <div className="otp-summary-pill">
              <CheckCircleIcon size={16} />
              <span>
                {activeRoleLabel} Portal • <strong>{pendingEmail}</strong>
              </span>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="otp-digit-0">
                <span>
                  Enter 6-Digit Gmail OTP <span className="required-star" aria-hidden="true">*</span>
                </span>
              </label>
              <div className="otp-input-grid" onPaste={handleOtpPaste}>
                {otpDigits.map((digit, index) => (
                  <input
                    key={index}
                    id={`otp-digit-${index}`}
                    ref={(el) => {
                      otpInputRefs.current[index] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    autoComplete={index === 0 ? 'one-time-code' : 'off'}
                    maxLength={OTP_LENGTH}
                    value={digit}
                    onChange={(e) => handleOtpDigitChange(index, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(index, e)}
                    className="otp-digit-input"
                    aria-label={`OTP digit ${index + 1}`}
                  />
                ))}
              </div>
              <div className="field-meta-row">
                <span className="field-hint">
                  OTP expires in {otpExpiryMinutes} minutes. Check Spam/Promotions if not in Inbox.
                </span>
              </div>
            </div>

            <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
              {loading && <ButtonSpinner />}
              <span>{loading ? 'Verifying OTP...' : 'Verify OTP & Create Account'}</span>
            </button>

            <div className="otp-actions-row">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleResendOtp}
                disabled={resendCooldown > 0 || resending}
              >
                <RefreshCwIcon size={14} />
                <span>
                  {resending
                    ? 'Sending...'
                    : resendCooldown > 0
                    ? `Resend OTP (${resendCooldown}s)`
                    : 'Resend OTP'}
                </span>
              </button>
              <button
                type="button"
                className="btn btn-link btn-sm"
                onClick={resetOtpFlow}
                disabled={loading}
              >
                Edit Details / Change Email
              </button>
            </div>
          </form>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="form-stack"
            style={{ marginTop: activeError || statusMessage ? '14px' : 0 }}
            noValidate
          >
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
              label={isRegister ? 'Gmail / Email Address' : 'Email Address'}
              required
              error={touched.email ? fieldErrors.email : ''}
              hint={isRegister ? 'A 6-digit OTP will be sent to verify this email' : ''}
            >
              <input
                id="auth-email"
                type="email"
                className={touched.email && fieldErrors.email ? 'is-invalid' : ''}
                placeholder={
                  selectedRole === 'recruiter' ? 'recruiter@gmail.com' : 'candidate@gmail.com'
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
              <span>
                {loading
                  ? isRegister
                    ? 'Sending OTP...'
                    : 'Authenticating...'
                  : isRegister
                  ? 'Send Verification OTP'
                  : 'Sign In'}
              </span>
            </button>
          </form>
        )}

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
