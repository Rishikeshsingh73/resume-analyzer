import React, { useState, useEffect, useCallback, useRef } from 'react';
import { recruiterAPI, resolveAssetUrl } from '../services/api';
import {
  BuildingIcon,
  SparklesIcon,
  MapPinIcon,
  UsersIcon,
  RefreshCwIcon,
  UploadCloudIcon,
  TrashIcon,
  PlusIcon,
  BriefcaseIcon,
  EyeIcon,
  FileTextIcon,
  CheckCircleIcon,
  XCircleIcon
} from './Icons';
import { Card } from './ui/Card';
import { AlertBanner, FormField, ButtonSpinner } from './ui/FormControls';
import { ProfileSkeleton, EmptyState } from './ui/StateFeedback';
import { Modal } from './ui/Modal';
import {
  validateRequiredText,
  validateUrl,
  validatePhone,
  hasErrors
} from '../utils/validation';

const DESC_MAX_LENGTH = 1000;

export const CompanyProfileSection = ({
  onProfileUpdated,
  onViewCompanyApplicants,
  onNavigateToJobs
}) => {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const logoInputRef = useRef(null);

  const [companies, setCompanies] = useState([]);
  const [ensureDefaultJobOnSave, setEnsureDefaultJobOnSave] = useState(true);

  // Add New Company Modal State
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addingCompany, setAddingCompany] = useState(false);
  const [addModalError, setAddModalError] = useState('');
  const [newCompany, setNewCompany] = useState({
    name: '',
    location: '',
    industry: 'Software & Technology',
    size: '50-200 employees (Mid-Size)',
    website: '',
    description: '',
    createDefaultJob: true,
    jobTitle: 'Software Engineer',
    jobLocation: '',
    skillsText: ''
  });

  // View Company & Applicants Modal State
  const [openedCompany, setOpenedCompany] = useState(null);
  const [companyApplicants, setCompanyApplicants] = useState([]);
  const [companyAppsLoading, setCompanyAppsLoading] = useState(false);
  const [updatingAppId, setUpdatingAppId] = useState(null);
  const [downloadingAppId, setDownloadingAppId] = useState(null);

  const [formData, setFormData] = useState({
    companyName: '',
    companyLogo: '',
    companyWebsite: '',
    companySize: '50-200 employees (Mid-Size)',
    industry: 'Software & Technology',
    location: '',
    companyDescription: '',
    name: '',
    phone: '',
    email: ''
  });

  const [completion, setCompletion] = useState('0%');
  const [fieldErrors, setFieldErrors] = useState({});
  const [touched, setTouched] = useState({});

  const fetchProfile = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setLoadError('');
    try {
      const [res, companiesRes] = await Promise.all([
        recruiterAPI.getProfile(),
        recruiterAPI.getCompanies().catch(() => ({ companies: [] }))
      ]);
      if (res.profile) {
        setFormData({
          companyName: res.profile.companyName || '',
          companyLogo: res.profile.companyLogo || '',
          companyWebsite: res.profile.companyWebsite || '',
          companySize: res.profile.companySize || '50-200 employees (Mid-Size)',
          industry: res.profile.industry || 'Software & Technology',
          location: res.profile.location || '',
          companyDescription: res.profile.companyDescription || res.profile.bio || '',
          name: res.profile.name || '',
          phone: res.profile.phone || '',
          email: res.profile.email || ''
        });
        setCompletion(res.profile.completion || '0%');
      }
      setCompanies(companiesRes.companies || []);
    } catch (err) {
      if (!silent) setLoadError(err.message || 'Failed to load company profile');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProfile(false);
    const handleFocus = () => fetchProfile(true);
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [fetchProfile]);

  const handleOpenCompany = async (comp) => {
    setOpenedCompany(comp);
    setCompanyAppsLoading(true);
    setCompanyApplicants([]);
    try {
      const res = await recruiterAPI.getCompanyApplicants(comp.id);
      setCompanyApplicants(res.applicants || []);
    } catch (err) {
      setError(err.message || `Failed to load applicants for ${comp.name}`);
    } finally {
      setCompanyAppsLoading(false);
    }
  };

  const handleCompanyApplicantStatus = async (applicationId, newStatus) => {
    setUpdatingAppId(applicationId);
    try {
      await recruiterAPI.updateApplicationStatus(applicationId, newStatus);
      setCompanyApplicants((prev) =>
        prev.map((a) => (a.id === applicationId ? { ...a, status: newStatus } : a))
      );
      setSuccess(`Candidate marked as ${newStatus}.`);
      fetchProfile(true);
    } catch (err) {
      setError(err.message || 'Failed to update applicant status');
    } finally {
      setUpdatingAppId(null);
      setTimeout(() => setSuccess(''), 3500);
    }
  };

  const handleDownloadCompanyApplicantResume = async (appId, fileName = 'resume.pdf') => {
    setDownloadingAppId(appId);
    try {
      const blob = await recruiterAPI.downloadApplicantResume(appId);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', fileName);
      link.setAttribute('target', '_blank');
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => window.URL.revokeObjectURL(url), 5000);
    } catch (err) {
      setError(err.message || 'Unable to download candidate resume');
    } finally {
      setDownloadingAppId(null);
    }
  };

  const handleCreateCompany = async (e) => {
    e.preventDefault();
    const trimmedName = newCompany.name.trim();
    if (trimmedName.length < 2) {
      setAddModalError('Company name must be at least 2 characters.');
      return;
    }
    setAddingCompany(true);
    setAddModalError('');
    try {
      const skillsArray = newCompany.skillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((name) => ({ name, isRequired: true }));

      await recruiterAPI.createCompany({
        name: trimmedName,
        location: newCompany.location.trim(),
        industry: newCompany.industry,
        size: newCompany.size,
        website: newCompany.website.trim(),
        description: newCompany.description.trim(),
        createDefaultJob: newCompany.createDefaultJob,
        jobTitle: newCompany.jobTitle.trim() || 'Software Engineer',
        jobLocation: newCompany.jobLocation.trim() || newCompany.location.trim() || 'India / Remote',
        skills: skillsArray
      });
      setAddModalOpen(false);
      setNewCompany({
        name: '',
        location: '',
        industry: 'Software & Technology',
        size: '50-200 employees (Mid-Size)',
        website: '',
        description: '',
        createDefaultJob: true,
        jobTitle: 'Software Engineer',
        jobLocation: '',
        skillsText: ''
      });
      setSuccess(`Company "${trimmedName}" added! Candidates can now find and apply to "${trimmedName}" in Explore Jobs.`);
      await fetchProfile(true);
    } catch (err) {
      setAddModalError(err.message || 'Failed to add company');
    } finally {
      setAddingCompany(false);
      setTimeout(() => setSuccess(''), 5000);
    }
  };

  const runValidation = (dataToCheck = formData) => ({
    companyName: validateRequiredText(dataToCheck.companyName, 'Company name', { min: 2, max: 120 }),
    companyWebsite: validateUrl(dataToCheck.companyWebsite, 'Website URL'),
    location:
      dataToCheck.location && dataToCheck.location.trim().length > 120
        ? 'Location must be 120 characters or fewer.'
        : '',
    companyDescription:
      dataToCheck.companyDescription && dataToCheck.companyDescription.length > DESC_MAX_LENGTH
        ? `Company description must be ${DESC_MAX_LENGTH} characters or fewer.`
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

  const handleLogoFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/svg+xml'];
    if (!validTypes.includes(file.type) && !/\.(png|jpe?g|webp|svg)$/i.test(file.name)) {
      setError('Please upload a valid image file (PNG, JPG, WEBP, or SVG) for your company logo.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Company logo image must be 5MB or smaller.');
      return;
    }

    setUploadingLogo(true);
    setError('');
    setSuccess('');
    try {
      const res = await recruiterAPI.uploadCompanyLogo(file);
      const uploadedUrl = res.logoUrl || res.company?.logo || '';
      setFormData((prev) => ({ ...prev, companyLogo: uploadedUrl }));
      setSuccess('Company logo uploaded successfully!');
      if (onProfileUpdated) {
        onProfileUpdated({ ...formData, companyLogo: uploadedUrl });
      }
    } catch (err) {
      setError(err.message || 'Failed to upload company logo');
    } finally {
      setUploadingLogo(false);
      if (logoInputRef.current) logoInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errs = runValidation(formData);
    setFieldErrors(errs);
    setTouched({
      companyName: true,
      companyWebsite: true,
      location: true,
      companyDescription: true,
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
        companyName: formData.companyName.trim(),
        companyLogo: formData.companyLogo.trim() || null,
        companyDescription: formData.companyDescription.trim(),
        companyWebsite: formData.companyWebsite.trim(),
        companySize: formData.companySize,
        industry: formData.industry,
        location: formData.location.trim(),
        bio: formData.companyDescription.trim(),
        name: formData.name.trim(),
        phone: formData.phone.trim(),
        ensureDefaultJob: ensureDefaultJobOnSave
      });
      setSuccess('Company profile saved to database successfully!');
      if (res.profile?.completion) {
        setCompletion(res.profile.completion);
      }
      if (onProfileUpdated) {
        onProfileUpdated(res.profile);
      }
      await fetchProfile(true);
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

  const resolvedLogoUrl = resolveAssetUrl(formData.companyLogo);

  return (
    <div className="section-container">
      <div className="section-header">
        <div>
          <h2>Company &amp; Employer Profile</h2>
          <p className="text-secondary">
            Add companies (like Map My India), manage company branding, and inspect candidates who applied to each company.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setAddModalError('');
              setAddModalOpen(true);
            }}
          >
            <PlusIcon size={16} />
            <span>Add New Company</span>
          </button>
          <div className="completion-badge-large">
            <BuildingIcon size={22} />
            <div>
              <span className="badge-title">Profile Strength</span>
              <span className="badge-value">{completion}</span>
            </div>
          </div>
        </div>
      </div>

      <AlertBanner type="success" message={success} onDismiss={() => setSuccess('')} />
      <AlertBanner type="error" message={error} onDismiss={() => setError('')} />

      {/* My Added Companies Directory */}
      <Card>
        <div className="card-header-flex">
          <div>
            <h3>My Companies ({companies.length})</h3>
            <p className="text-xs text-secondary">
              Every company added here is shared with Candidates in Explore Jobs. Click a company to see candidates who applied.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => fetchProfile(true)}>
              <RefreshCwIcon size={14} /> Refresh
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                setAddModalError('');
                setAddModalOpen(true);
              }}
            >
              <PlusIcon size={14} /> Add Company
            </button>
          </div>
        </div>

        {companies.length === 0 ? (
          <EmptyState
            icon={BuildingIcon}
            title="No Companies Added Yet"
            description="Add your first company (e.g. Map My India) so candidates can find it in Explore Jobs and apply."
            action={
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setAddModalOpen(true)}>
                <PlusIcon size={14} /> Add New Company
              </button>
            }
          />
        ) : (
          <div className="jobs-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))' }}>
            {companies.map((comp) => {
              const cLogoUrl = resolveAssetUrl(comp.logo);
              return (
                <div
                  key={comp.id}
                  style={{
                    padding: '16px',
                    borderRadius: '12px',
                    border: '1px solid var(--border)',
                    background: 'var(--surface-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px',
                    justifyContent: 'space-between'
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '8px' }}>
                      <div className="company-logo-preview-box small">
                        {cLogoUrl ? (
                          <img src={cLogoUrl} alt={comp.name} className="company-logo-img" />
                        ) : (
                          <span className="company-logo-monogram">
                            {comp.name ? comp.name.charAt(0).toUpperCase() : 'C'}
                          </span>
                        )}
                      </div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          <h4 style={{ fontSize: '1.02rem', fontWeight: 700, margin: 0 }}>{comp.name}</h4>
                          {comp.isPrimary && (
                            <span className="status-pill status-active" style={{ fontSize: '0.68rem', padding: '1px 7px' }}>
                              Primary
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted" style={{ marginTop: '2px' }}>
                          {comp.location || 'Location flexible'} {comp.industry ? `• ${comp.industry}` : ''}
                        </p>
                      </div>
                    </div>

                    {comp.description && (
                      <p className="text-xs text-secondary" style={{ lineHeight: 1.45, marginBottom: '8px' }}>
                        {comp.description.length > 110 ? `${comp.description.slice(0, 110)}...` : comp.description}
                      </p>
                    )}

                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <span className="job-badge">
                        <BriefcaseIcon size={12} /> {comp.activeJobsCount ?? comp.jobsCount ?? 0} Active Jobs
                      </span>
                      <span
                        className="job-badge"
                        style={{
                          background: comp.applicantsCount > 0 ? 'var(--accent-bg)' : undefined,
                          color: comp.applicantsCount > 0 ? 'var(--accent)' : undefined,
                          borderColor: comp.applicantsCount > 0 ? 'var(--accent-border)' : undefined,
                          fontWeight: comp.applicantsCount > 0 ? 700 : 500
                        }}
                      >
                        <UsersIcon size={12} /> {comp.applicantsCount || 0} Applied
                      </span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      style={{ flex: 1 }}
                      onClick={() => handleOpenCompany(comp)}
                    >
                      <EyeIcon size={14} />
                      <span>Open ({comp.applicantsCount || 0} Applicants)</span>
                    </button>
                    {onNavigateToJobs && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={onNavigateToJobs}
                      >
                        Post Job
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <div className="profile-layout-grid">
        <Card>
          <div className="card-header-flex">
            <h3>Company Details</h3>
            <span className="text-xs text-muted">Visible to candidates in Available Jobs</span>
          </div>

          <form onSubmit={handleSubmit} className="form-stack" noValidate>
            {/* Company Logo Upload */}
            <div className="form-group">
              <label className="form-label">Company Logo</label>
              <div className="company-logo-upload-row">
                <div className="company-logo-preview-box">
                  {resolvedLogoUrl ? (
                    <img src={resolvedLogoUrl} alt="Company Logo" className="company-logo-img" />
                  ) : (
                    <span className="company-logo-monogram">
                      {formData.companyName ? formData.companyName.charAt(0).toUpperCase() : 'C'}
                    </span>
                  )}
                </div>

                <div style={{ flex: 1, minWidth: '200px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      style={{ display: 'none' }}
                      onChange={handleLogoFileChange}
                    />
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={uploadingLogo}
                      onClick={() => logoInputRef.current?.click()}
                    >
                      {uploadingLogo ? <ButtonSpinner /> : <UploadCloudIcon size={15} />}
                      <span>{uploadingLogo ? 'Uploading...' : 'Upload Logo Image'}</span>
                    </button>
                    {formData.companyLogo && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ color: 'var(--danger)' }}
                        onClick={() => setFormData((prev) => ({ ...prev, companyLogo: '' }))}
                      >
                        <TrashIcon size={14} /> Remove
                      </button>
                    )}
                  </div>
                  <input
                    id="companyLogo"
                    name="companyLogo"
                    type="text"
                    placeholder="Or paste an image URL (https://...)"
                    value={formData.companyLogo}
                    onChange={handleChange}
                  />
                  <span className="field-hint">PNG, JPG, WEBP, or SVG up to 5MB</span>
                </div>
              </div>
            </div>

            <div className="form-grid-2">
              <FormField
                id="companyName"
                label="Company Name"
                required
                error={touched.companyName ? fieldErrors.companyName : ''}
              >
                <input
                  id="companyName"
                  name="companyName"
                  type="text"
                  className={touched.companyName && fieldErrors.companyName ? 'is-invalid' : ''}
                  placeholder="e.g. Acme Innovations"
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
                  placeholder="https://yourcompany.com"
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
                  <option value="Software & Technology">Software &amp; Technology</option>
                  <option value="Artificial Intelligence / ML">Artificial Intelligence / ML</option>
                  <option value="Financial Services & FinTech">Financial Services &amp; FinTech</option>
                  <option value="Healthcare & Life Sciences">Healthcare &amp; Life Sciences</option>
                  <option value="E-Commerce & Retail">E-Commerce &amp; Retail</option>
                  <option value="Consulting & Cloud Services">Consulting &amp; Cloud Services</option>
                  <option value="Other">Other</option>
                </select>
              </FormField>

              <FormField id="companySize" label="Company Size">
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
              id="companyDescription"
              label="Company Description"
              error={touched.companyDescription ? fieldErrors.companyDescription : ''}
              charCount={formData.companyDescription.length}
              maxLength={DESC_MAX_LENGTH}
            >
              <textarea
                id="companyDescription"
                name="companyDescription"
                rows={4}
                className={touched.companyDescription && fieldErrors.companyDescription ? 'is-invalid' : ''}
                placeholder="Describe your company, products, engineering culture, and mission..."
                value={formData.companyDescription}
                onChange={handleChange}
                onBlur={() => handleBlur('companyDescription')}
              />
            </FormField>

            <div style={{ margin: '6px 0', borderTop: '1px solid var(--border)' }} />

            <h4 style={{ fontSize: '0.98rem' }}>Recruiter Contact Information</h4>

            <div className="form-grid-2">
              <FormField
                id="recruiterName"
                label="Recruiter Name"
                required
                error={touched.name ? fieldErrors.name : ''}
              >
                <input
                  id="recruiterName"
                  name="name"
                  type="text"
                  className={touched.name && fieldErrors.name ? 'is-invalid' : ''}
                  placeholder="Your full name"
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

            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem', color: 'var(--text-secondary)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={ensureDefaultJobOnSave}
                onChange={(e) => setEnsureDefaultJobOnSave(e.target.checked)}
              />
              <span>Automatically create an active open role if this company has no jobs yet (so candidates can search &amp; apply)</span>
            </label>

            <button type="submit" className="btn btn-primary btn-block" disabled={saving}>
              {saving && <ButtonSpinner />}
              <span>{saving ? 'Saving Company Profile...' : 'Save Company Profile'}</span>
            </button>
          </form>
        </Card>

        {/* Live Preview Column */}
        <div>
          <Card style={{ background: 'linear-gradient(180deg, var(--surface) 0%, var(--surface-subtle) 100%)' }}>
            <div className="card-header-flex">
              <span className="welcome-badge" style={{ marginBottom: 0 }}>Candidate View Preview</span>
              <SparklesIcon size={16} className="text-accent" />
            </div>

            <div style={{ textAlign: 'center', padding: '16px 0 20px' }}>
              <div className="company-logo-preview-box large" style={{ margin: '0 auto 14px' }}>
                {resolvedLogoUrl ? (
                  <img src={resolvedLogoUrl} alt={formData.companyName || 'Company Logo'} className="company-logo-img" />
                ) : (
                  <span className="company-logo-monogram">
                    {formData.companyName ? formData.companyName.charAt(0).toUpperCase() : 'C'}
                  </span>
                )}
              </div>
              <h3 style={{ marginBottom: '4px', fontSize: '1.2rem' }}>
                {formData.companyName || 'Your Company Name'}
              </h3>
              <p className="text-sm text-secondary">{formData.industry || 'Industry'}</p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '0.85rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <MapPinIcon size={16} className="text-accent" />
                <span>{formData.location || 'Location Not Specified'}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <UsersIcon size={16} className="text-accent" />
                <span>{formData.companySize || 'Company size not set'}</span>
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
              <h5 style={{ marginBottom: '6px', fontSize: '0.85rem' }}>Company Description</h5>
              <p className="text-xs text-secondary" style={{ lineHeight: 1.55 }}>
                {formData.companyDescription || 'Add a company description to introduce your organization to candidates.'}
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
                <div className="text-xs text-muted">Hiring Manager</div>
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* Add New Company Modal */}
      <Modal
        open={addModalOpen}
        onClose={() => !addingCompany && setAddModalOpen(false)}
        title="Add New Company"
        subtitle="Add a company so candidates can discover it in Explore Jobs and apply with their resume"
        size="lg"
      >
        <AlertBanner
          type="error"
          message={addModalError}
          onDismiss={() => setAddModalError('')}
        />
        <form onSubmit={handleCreateCompany} className="form-stack" style={{ marginTop: addModalError ? '12px' : 0 }}>
          <div className="form-grid-2">
            <FormField id="new-comp-name" label="Company Name" required>
              <input
                id="new-comp-name"
                type="text"
                placeholder="e.g. Map My India"
                value={newCompany.name}
                onChange={(e) => setNewCompany((prev) => ({ ...prev, name: e.target.value }))}
                required
              />
            </FormField>

            <FormField id="new-comp-location" label="Location">
              <input
                id="new-comp-location"
                type="text"
                placeholder="e.g. New Delhi, India"
                value={newCompany.location}
                onChange={(e) => setNewCompany((prev) => ({ ...prev, location: e.target.value }))}
              />
            </FormField>
          </div>

          <div className="form-grid-2">
            <FormField id="new-comp-industry" label="Industry">
              <select
                id="new-comp-industry"
                value={newCompany.industry}
                onChange={(e) => setNewCompany((prev) => ({ ...prev, industry: e.target.value }))}
              >
                <option value="Software & Technology">Software &amp; Technology</option>
                <option value="Geospatial & Mapping / GIS">Geospatial &amp; Mapping / GIS</option>
                <option value="Artificial Intelligence / ML">Artificial Intelligence / ML</option>
                <option value="Financial Services & FinTech">Financial Services &amp; FinTech</option>
                <option value="E-Commerce & Retail">E-Commerce &amp; Retail</option>
                <option value="Consulting & Cloud Services">Consulting &amp; Cloud Services</option>
                <option value="Other">Other</option>
              </select>
            </FormField>

            <FormField id="new-comp-website" label="Website (optional)">
              <input
                id="new-comp-website"
                type="url"
                placeholder="https://www.mapmyindia.com"
                value={newCompany.website}
                onChange={(e) => setNewCompany((prev) => ({ ...prev, website: e.target.value }))}
              />
            </FormField>
          </div>

          <FormField id="new-comp-desc" label="Company Description (optional)">
            <textarea
              id="new-comp-desc"
              rows={3}
              placeholder="Brief overview of the company, products, and hiring focus..."
              value={newCompany.description}
              onChange={(e) => setNewCompany((prev) => ({ ...prev, description: e.target.value }))}
            />
          </FormField>

          <div style={{ padding: '14px', borderRadius: '10px', background: 'var(--surface-subtle)', border: '1px solid var(--border)' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600, fontSize: '0.88rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={newCompany.createDefaultJob}
                onChange={(e) => setNewCompany((prev) => ({ ...prev, createDefaultJob: e.target.checked }))}
              />
              <span>Publish an open position immediately for candidates in Explore Jobs</span>
            </label>

            {newCompany.createDefaultJob && (
              <div className="form-grid-2" style={{ marginTop: '12px' }}>
                <FormField id="new-comp-role" label="Initial Open Role Title">
                  <input
                    id="new-comp-role"
                    type="text"
                    placeholder="Software Engineer"
                    value={newCompany.jobTitle}
                    onChange={(e) => setNewCompany((prev) => ({ ...prev, jobTitle: e.target.value }))}
                  />
                </FormField>
                <FormField id="new-comp-skills" label="Required Skills (comma-separated, optional)">
                  <input
                    id="new-comp-skills"
                    type="text"
                    placeholder="e.g. React, Node.js, Python"
                    value={newCompany.skillsText}
                    onChange={(e) => setNewCompany((prev) => ({ ...prev, skillsText: e.target.value }))}
                  />
                </FormField>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <button type="button" className="btn btn-secondary" disabled={addingCompany} onClick={() => setAddModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={addingCompany}>
              {addingCompany && <ButtonSpinner />}
              <span>{addingCompany ? 'Adding Company...' : 'Add Company'}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Open Company & View Applied Candidates Modal */}
      <Modal
        open={Boolean(openedCompany)}
        onClose={() => setOpenedCompany(null)}
        title={openedCompany ? `${openedCompany.name} — Applied Candidates` : 'Company Applicants'}
        subtitle={openedCompany ? `${openedCompany.location || 'Location flexible'} • ${companyApplicants.length} candidate(s) applied` : ''}
        size="lg"
        footer={
          openedCompany && (
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setOpenedCompany(null)}>
                Close
              </button>
              {onViewCompanyApplicants && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    const comp = openedCompany;
                    setOpenedCompany(null);
                    onViewCompanyApplicants(comp);
                  }}
                >
                  <UsersIcon size={15} /> Open in Received Applications
                </button>
              )}
            </>
          )
        }
      >
        {openedCompany && (
          <div>
            {companyAppsLoading ? (
              <div style={{ padding: '32px 12px', textAlign: 'center' }}>
                <div className="spinner-large"></div>
                <p className="text-secondary text-sm">Loading candidates who applied to {openedCompany.name}...</p>
              </div>
            ) : companyApplicants.length === 0 ? (
              <EmptyState
                icon={UsersIcon}
                title={`No Candidates Applied to ${openedCompany.name} Yet`}
                description={`When a candidate uploads their resume and applies to ${openedCompany.name} from Explore Jobs, their profile, resume, and AI match score will appear right here.`}
              />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {companyApplicants.map((app) => (
                  <div
                    key={app.id}
                    style={{
                      padding: '14px',
                      borderRadius: '10px',
                      border: '1px solid var(--border)',
                      background: 'var(--surface-subtle)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                      <div>
                        <h4 style={{ margin: 0, fontSize: '1rem' }}>{app.candidateName}</h4>
                        <p className="text-xs text-muted">{app.candidateEmail} • {app.candidatePhone}</p>
                        <p className="text-xs text-secondary" style={{ marginTop: '3px' }}>
                          Applied for <strong>{app.jobTitle}</strong> at <strong className="text-accent">{app.company || openedCompany.name}</strong>
                        </p>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span className="match-badge badge-score-high">
                          <SparklesIcon size={12} /> {app.matchScore ?? 0}% Match
                        </span>
                        <span className={`status-pill status-${app.status === 'applied' || app.status === 'under_review' ? 'pending' : app.status}`}>
                          {app.statusLabel || app.status}
                        </span>
                      </div>
                    </div>

                    {(app.candidateSkills || []).length > 0 && (
                      <div className="skills-cloud">
                        {app.candidateSkills.slice(0, 8).map((sk, idx) => (
                          <span key={idx} className="skill-tag-sm skill-tag-matched">
                            {sk}
                          </span>
                        ))}
                      </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={downloadingAppId === app.id}
                        onClick={() => handleDownloadCompanyApplicantResume(app.id, app.resumeFileName)}
                      >
                        <FileTextIcon size={14} />
                        <span>{downloadingAppId === app.id ? 'Downloading...' : `Resume: ${app.resumeFileName || 'Download'}`}</span>
                      </button>

                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                          type="button"
                          className="btn btn-shortlist btn-sm"
                          disabled={updatingAppId === app.id || app.status === 'shortlisted'}
                          onClick={() => handleCompanyApplicantStatus(app.id, 'shortlisted')}
                        >
                          <CheckCircleIcon size={13} /> Shortlist
                        </button>
                        <button
                          type="button"
                          className="btn btn-reject btn-sm"
                          disabled={updatingAppId === app.id || app.status === 'rejected'}
                          onClick={() => handleCompanyApplicantStatus(app.id, 'rejected')}
                        >
                          <XCircleIcon size={13} /> Reject
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};

export default CompanyProfileSection;
