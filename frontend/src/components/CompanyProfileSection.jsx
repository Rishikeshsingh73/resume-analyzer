import React, { useState, useEffect, useCallback } from 'react';
import { recruiterAPI } from '../services/api';
import {
  BuildingIcon,
  SparklesIcon,
  MapPinIcon,
  UsersIcon,
  RefreshCwIcon
} from './Icons';
import { Card } from './ui/Card';
import { AlertBanner, FormField, ButtonSpinner } from './ui/FormControls';
import { ProfileSkeleton, EmptyState } from './ui/StateFeedback';
import {
  validateRequiredText,
  validateUrl,
  validatePhone,
  hasErrors
} from '../utils/validation';

const BIO_MAX_LENGTH = 800;

export const CompanyProfileSection = ({ onProfileUpdated }) => {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [formData, setFormData] = useState({
    companyName: '',
    companyWebsite: '',
    companySize: '50-200 employees (Mid-Size)',
    industry: 'Software & Technology',
    location: '',
    bio: '',
    name: '',
    phone: '',
    email: ''
  });

  const [completion, setCompletion] = useState('75%');
  const [fieldErrors, setFieldErrors] = useState({});
  const [touched, setTouched] = useState({});

  const fetchProfile = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await recruiterAPI.getProfile();
      if (res.profile) {
        setFormData({
          companyName: res.profile.companyName || '',
          companyWebsite: res.profile.companyWebsite || '',
          companySize: res.profile.companySize || '50-200 employees (Mid-Size)',
          industry: res.profile.industry || 'Software & Technology',
          location: res.profile.location || '',
          bio: res.profile.bio || '',
          name: res.profile.name || '',
          phone: res.profile.phone || '',
          email: res.profile.email || ''
        });
        setCompletion(res.profile.completion || '80%');
      }
    } catch (err) {
      setLoadError(err.message || 'Failed to load company profile');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  const runValidation = (dataToCheck = formData) => ({
    companyName: validateRequiredText(dataToCheck.companyName, 'Company name', { min: 2, max: 120 }),
    companyWebsite: validateUrl(dataToCheck.companyWebsite, 'Website URL'),
    location:
      dataToCheck.location && dataToCheck.location.trim().length > 120
        ? 'Location must be 120 characters or fewer.'
        : '',
    bio:
      dataToCheck.bio && dataToCheck.bio.length > BIO_MAX_LENGTH
        ? `Company bio must be ${BIO_MAX_LENGTH} characters or fewer.`
        : '',
    name: validateRequiredText(dataToCheck.name, 'Hiring manager name', { min: 2, max: 80 }),
    phone: validatePhone(dataToCheck.phone)
  });

  const handleChange = (e) => {
    const { name, value } = e.target;
    const updated = { ...formData, [name]: value };
    setFormData(updated);
    if (touched[name]) {
      setFieldErrors(runValidation(updated));
    }
  };

  const handleBlur = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    setFieldErrors(runValidation(formData));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errs = runValidation(formData);
    setFieldErrors(errs);
    setTouched({
      companyName: true,
      companyWebsite: true,
      location: true,
      bio: true,
      name: true,
      phone: true
    });

    if (hasErrors(errs)) {
      setError('Please fix the highlighted validation errors before saving.');
      return;
    }

    setSaving(true);
    setError('');
    setSuccess('');

    try {
      const res = await recruiterAPI.updateProfile({
        ...formData,
        companyName: formData.companyName.trim(),
        companyWebsite: formData.companyWebsite.trim(),
        location: formData.location.trim(),
        bio: formData.bio.trim(),
        name: formData.name.trim(),
        phone: formData.phone.trim()
      });
      setSuccess('Company profile and employer branding updated successfully!');
      if (res.profile?.completion) {
        setCompletion(res.profile.completion);
      }
      if (onProfileUpdated) {
        onProfileUpdated(res.profile);
      }
    } catch (err) {
      setError(err.message || 'Failed to update company profile');
    } finally {
      setSaving(false);
      setTimeout(() => setSuccess(''), 4000);
    }
  };

  if (loading) {
    return <ProfileSkeleton />;
  }

  if (loadError && !formData.email) {
    return (
      <div className="section-container">
        <EmptyState
          icon={BuildingIcon}
          title="Unable to Load Company Profile"
          description={loadError}
          action={
            <button type="button" className="btn btn-primary" onClick={fetchProfile}>
              <RefreshCwIcon size={16} /> Retry
            </button>
          }
        />
      </div>
    );
  }

  return (
    <div className="section-container">
      <div className="section-header">
        <div>
          <h2>Company & Employer Profile</h2>
          <p className="text-secondary">
            Manage your organization&apos;s identity, recruiter contacts, and public employer profile.
          </p>
        </div>
        <div className="completion-badge-large">
          <BuildingIcon size={22} />
          <div>
            <span className="badge-title">Profile Strength</span>
            <span className="badge-value">{completion}</span>
          </div>
        </div>
      </div>

      <AlertBanner type="success" message={success} onDismiss={() => setSuccess('')} />
      <AlertBanner type="error" message={error} onDismiss={() => setError('')} />

      <div className="profile-layout-grid">
        {/* Form Column */}
        <Card>
          <div className="card-header-flex">
            <h3>Organization Details</h3>
            <span className="text-xs text-muted">Visible to applicants in job listings</span>
          </div>

          <form onSubmit={handleSubmit} className="form-stack" noValidate>
            <div className="form-grid-2">
              <FormField
                id="companyName"
                label="Company / Organization Name"
                required
                error={touched.companyName ? fieldErrors.companyName : ''}
              >
                <input
                  id="companyName"
                  name="companyName"
                  type="text"
                  className={touched.companyName && fieldErrors.companyName ? 'is-invalid' : ''}
                  placeholder="e.g. TechCorp Solutions"
                  value={formData.companyName}
                  onChange={handleChange}
                  onBlur={() => handleBlur('companyName')}
                  aria-invalid={Boolean(touched.companyName && fieldErrors.companyName)}
                />
              </FormField>

              <FormField
                id="companyWebsite"
                label="Official Website URL"
                error={touched.companyWebsite ? fieldErrors.companyWebsite : ''}
              >
                <input
                  id="companyWebsite"
                  name="companyWebsite"
                  type="url"
                  className={touched.companyWebsite && fieldErrors.companyWebsite ? 'is-invalid' : ''}
                  placeholder="https://techcorp.example.com"
                  value={formData.companyWebsite}
                  onChange={handleChange}
                  onBlur={() => handleBlur('companyWebsite')}
                  aria-invalid={Boolean(touched.companyWebsite && fieldErrors.companyWebsite)}
                />
              </FormField>
            </div>

            <div className="form-grid-2">
              <FormField id="industry" label="Industry / Domain">
                <select
                  id="industry"
                  name="industry"
                  value={formData.industry}
                  onChange={handleChange}
                >
                  <option value="Software & Technology">Software & Technology</option>
                  <option value="Artificial Intelligence / ML">Artificial Intelligence / ML</option>
                  <option value="Financial Services & FinTech">Financial Services & FinTech</option>
                  <option value="Healthcare & Life Sciences">Healthcare & Life Sciences</option>
                  <option value="E-Commerce & Retail">E-Commerce & Retail</option>
                  <option value="Consulting & Cloud Services">Consulting & Cloud Services</option>
                  <option value="Other">Other</option>
                </select>
              </FormField>

              <FormField id="companySize" label="Company Headcount">
                <select
                  id="companySize"
                  name="companySize"
                  value={formData.companySize}
                  onChange={handleChange}
                >
                  <option value="1-10 employees (Seed Startup)">1-10 employees (Seed Startup)</option>
                  <option value="11-50 employees (Early Stage)">11-50 employees (Early Stage)</option>
                  <option value="50-200 employees (Mid-Size)">50-200 employees (Mid-Size)</option>
                  <option value="200-1000 employees (Growth)">200-1000 employees (Growth)</option>
                  <option value="1000+ employees (Enterprise)">1000+ employees (Enterprise)</option>
                </select>
              </FormField>
            </div>

            <FormField
              id="location"
              label="Headquarters Location"
              error={touched.location ? fieldErrors.location : ''}
            >
              <input
                id="location"
                name="location"
                type="text"
                className={touched.location && fieldErrors.location ? 'is-invalid' : ''}
                placeholder="e.g. Bengaluru, India or San Francisco, CA"
                value={formData.location}
                onChange={handleChange}
                onBlur={() => handleBlur('location')}
              />
            </FormField>

            <FormField
              id="bio"
              label="About Company / Culture & Mission"
              error={touched.bio ? fieldErrors.bio : ''}
              charCount={formData.bio.length}
              maxLength={BIO_MAX_LENGTH}
            >
              <textarea
                id="bio"
                name="bio"
                rows={4}
                className={touched.bio && fieldErrors.bio ? 'is-invalid' : ''}
                placeholder="Describe your company culture, technology stack, mission, and why engineers love working with your team..."
                value={formData.bio}
                onChange={handleChange}
                onBlur={() => handleBlur('bio')}
              />
            </FormField>

            <div style={{ margin: '6px 0', borderTop: '1px solid var(--border)' }} />

            <h4 style={{ fontSize: '0.98rem' }}>Hiring Lead / Recruiter Information</h4>

            <div className="form-grid-2">
              <FormField
                id="recruiterName"
                label="Hiring Manager Name"
                required
                error={touched.name ? fieldErrors.name : ''}
              >
                <input
                  id="recruiterName"
                  name="name"
                  type="text"
                  className={touched.name && fieldErrors.name ? 'is-invalid' : ''}
                  placeholder="e.g. Sarah Jenkins"
                  value={formData.name}
                  onChange={handleChange}
                  onBlur={() => handleBlur('name')}
                />
              </FormField>

              <FormField
                id="recruiterPhone"
                label="Contact Phone"
                error={touched.phone ? fieldErrors.phone : ''}
              >
                <input
                  id="recruiterPhone"
                  name="phone"
                  type="tel"
                  className={touched.phone && fieldErrors.phone ? 'is-invalid' : ''}
                  placeholder="+1 555-0199"
                  value={formData.phone}
                  onChange={handleChange}
                  onBlur={() => handleBlur('phone')}
                />
              </FormField>
            </div>

            <FormField
              id="recruiterEmail"
              label="Work Email Address (Account ID)"
              hint="Account identity email cannot be changed"
            >
              <input
                id="recruiterEmail"
                name="email"
                type="email"
                value={formData.email}
                disabled
                className="input-disabled"
              />
            </FormField>

            <button type="submit" className="btn btn-primary btn-block" disabled={saving}>
              {saving && <ButtonSpinner />}
              <span>{saving ? 'Saving Company Profile...' : 'Save Profile Changes'}</span>
            </button>
          </form>
        </Card>

        {/* Live Preview Column */}
        <div>
          <Card style={{ background: 'linear-gradient(180deg, var(--surface) 0%, var(--surface-subtle) 100%)' }}>
            <div className="card-header-flex">
              <span className="welcome-badge" style={{ marginBottom: 0 }}>Applicant View Preview</span>
              <SparklesIcon size={16} className="text-accent" />
            </div>

            <div style={{ textAlign: 'center', padding: '16px 0 20px' }}>
              <div
                style={{
                  width: '64px',
                  height: '64px',
                  borderRadius: '16px',
                  background: 'linear-gradient(135deg, #4f46e5, #0891b2)',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 14px',
                  fontSize: '1.6rem',
                  fontWeight: 'bold',
                  boxShadow: '0 8px 16px rgba(79, 70, 229, 0.25)'
                }}
              >
                {formData.companyName ? formData.companyName.charAt(0).toUpperCase() : 'T'}
              </div>
              <h3 style={{ marginBottom: '4px', fontSize: '1.2rem' }}>
                {formData.companyName || 'Your Company Name'}
              </h3>
              <p className="text-sm text-secondary">{formData.industry || 'Technology & Software'}</p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '0.85rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <MapPinIcon size={16} className="text-accent" />
                <span>{formData.location || 'Location Not Specified'}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <UsersIcon size={16} className="text-accent" />
                <span>{formData.companySize || '50-200 employees'}</span>
              </div>
              {formData.companyWebsite && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <BuildingIcon size={16} className="text-accent" />
                  <a
                    href={formData.companyWebsite}
                    target="_blank"
                    rel="noreferrer"
                    className="text-accent text-truncate"
                    style={{ textDecoration: 'none' }}
                  >
                    {formData.companyWebsite.replace(/^https?:\/\//, '')}
                  </a>
                </div>
              )}
            </div>

            <div style={{ marginTop: '16px', paddingTop: '16px', borderTop: '1px solid var(--border)' }}>
              <h5 style={{ marginBottom: '6px', fontSize: '0.85rem' }}>Company Overview</h5>
              <p className="text-xs text-secondary" style={{ lineHeight: 1.55 }}>
                {formData.bio || 'Add a company mission or culture statement to attract top-tier candidates.'}
              </p>
            </div>

            <div style={{ marginTop: '16px', paddingTop: '14px', borderTop: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div className="avatar-circle recruiter-avatar" style={{ width: '32px', height: '32px', fontSize: '0.8rem' }}>
                {formData.name ? formData.name.charAt(0).toUpperCase() : 'R'}
              </div>
              <div>
                <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-h)' }}>
                  {formData.name || 'Recruiter'}
                </div>
                <div className="text-xs text-muted">Talent Acquisition Lead</div>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default CompanyProfileSection;
