import React, { useState, useEffect, useCallback } from 'react';
import { candidateAPI } from '../services/api';
import { AwardIcon, PlusIcon, RefreshCwIcon } from './Icons';
import { Card } from './ui/Card';
import { AlertBanner, FormField, FieldError, ButtonSpinner } from './ui/FormControls';
import { ProfileSkeleton, EmptyState } from './ui/StateFeedback';
import {
  validateRequiredText,
  validatePhone,
  validateSkillInput,
  hasErrors
} from '../utils/validation';

const BIO_MAX_LENGTH = 600;

export const ProfileSection = ({ onProfileUpdated }) => {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState({ type: '', text: '' });

  // Form states
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [headline, setHeadline] = useState('');
  const [bio, setBio] = useState('');
  const [skills, setSkills] = useState([]);
  const [newSkill, setNewSkill] = useState('');

  // Validation states
  const [fieldErrors, setFieldErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [skillError, setSkillError] = useState('');

  const fetchProfile = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError('');
      const res = await candidateAPI.getProfile();
      if (res.profile) {
        setProfile(res.profile);
        setName(res.profile.name || '');
        setPhone(res.profile.phone || '');
        setHeadline(res.profile.headline || '');
        setBio(res.profile.bio || '');
        setSkills(res.profile.skills || []);
      }
    } catch (err) {
      setLoadError(err.message || 'Failed to load candidate profile.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  const runValidation = (overrides = {}) => {
    const vals = { name, phone, headline, bio, ...overrides };
    const errs = {
      name: validateRequiredText(vals.name, 'Full name', { min: 2, max: 80 }),
      phone: validatePhone(vals.phone),
      headline:
        vals.headline && vals.headline.trim().length > 140
          ? 'Headline must be 140 characters or fewer.'
          : '',
      bio:
        vals.bio && vals.bio.length > BIO_MAX_LENGTH
          ? `Bio must be ${BIO_MAX_LENGTH} characters or fewer.`
          : ''
    };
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

  const handleSave = async (e) => {
    e.preventDefault();
    const errs = runValidation();
    setFieldErrors(errs);
    setTouched({ name: true, phone: true, headline: true, bio: true });

    if (hasErrors(errs)) {
      setMsg({ type: 'error', text: 'Please fix the validation errors highlighted below.' });
      return;
    }

    setSaving(true);
    setMsg({ type: '', text: '' });
    try {
      const res = await candidateAPI.updateProfile({
        name: name.trim(),
        phone: phone.trim(),
        headline: headline.trim(),
        bio: bio.trim(),
        skills
      });
      setProfile(res.profile);
      setMsg({ type: 'success', text: 'Profile details saved successfully!' });
      if (onProfileUpdated) onProfileUpdated(res.profile);
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleAddSkill = (e) => {
    e.preventDefault();
    const err = validateSkillInput(newSkill, skills);
    if (err) {
      setSkillError(err);
      return;
    }
    setSkills([...skills, newSkill.trim()]);
    setNewSkill('');
    setSkillError('');
  };

  const handleRemoveSkill = (skillToRemove) => {
    setSkills(skills.filter((s) => s !== skillToRemove));
  };

  if (loading) {
    return <ProfileSkeleton />;
  }

  if (loadError && !profile) {
    return (
      <div className="section-container">
        <EmptyState
          icon={AwardIcon}
          title="Unable to Load Profile"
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
          <h2>Candidate Profile</h2>
          <p className="text-secondary">
            Manage your personal information, headline, and core technical skills.
          </p>
        </div>
        <div className="completion-badge-large">
          <AwardIcon size={22} />
          <div>
            <span className="badge-title">Completion</span>
            <span className="badge-value">{profile?.completion || '80%'}</span>
          </div>
        </div>
      </div>

      <AlertBanner
        type={msg.type || 'info'}
        message={msg.text}
        onDismiss={() => setMsg({ type: '', text: '' })}
      />

      <div className="profile-grid">
        <Card>
          <div className="card-header-flex">
            <h3>Personal Details</h3>
          </div>
          <form onSubmit={handleSave} className="form-stack" noValidate>
            <FormField
              id="prof-name"
              label="Full Name"
              required
              error={touched.name ? fieldErrors.name : ''}
            >
              <input
                id="prof-name"
                type="text"
                className={touched.name && fieldErrors.name ? 'is-invalid' : ''}
                value={name}
                onChange={(e) => handleFieldChange('name', e.target.value, setName)}
                onBlur={() => handleFieldBlur('name')}
                placeholder="e.g. Alex Sharma"
                aria-invalid={Boolean(touched.name && fieldErrors.name)}
              />
            </FormField>

            <FormField
              id="prof-email"
              label="Email Address"
              hint="Primary account identity (cannot be modified)"
            >
              <input
                id="prof-email"
                type="email"
                value={profile?.email || ''}
                disabled
                className="input-disabled"
                title="Email is locked to your account"
              />
            </FormField>

            <FormField
              id="prof-phone"
              label="Phone Number"
              hint="Include country code for recruiter outreach"
              error={touched.phone ? fieldErrors.phone : ''}
            >
              <input
                id="prof-phone"
                type="tel"
                className={touched.phone && fieldErrors.phone ? 'is-invalid' : ''}
                value={phone}
                onChange={(e) => handleFieldChange('phone', e.target.value, setPhone)}
                onBlur={() => handleFieldBlur('phone')}
                placeholder="+91 9876543210"
                aria-invalid={Boolean(touched.phone && fieldErrors.phone)}
              />
            </FormField>

            <FormField
              id="prof-headline"
              label="Professional Headline / Target Role"
              error={touched.headline ? fieldErrors.headline : ''}
              charCount={headline.length}
              maxLength={140}
            >
              <input
                id="prof-headline"
                type="text"
                className={touched.headline && fieldErrors.headline ? 'is-invalid' : ''}
                value={headline}
                onChange={(e) => handleFieldChange('headline', e.target.value, setHeadline)}
                onBlur={() => handleFieldBlur('headline')}
                placeholder="e.g. Senior Full Stack Developer & AI Engineer"
                aria-invalid={Boolean(touched.headline && fieldErrors.headline)}
              />
            </FormField>

            <FormField
              id="prof-bio"
              label="Professional Bio & Career Objective"
              error={touched.bio ? fieldErrors.bio : ''}
              charCount={bio.length}
              maxLength={BIO_MAX_LENGTH}
            >
              <textarea
                id="prof-bio"
                rows={4}
                className={touched.bio && fieldErrors.bio ? 'is-invalid' : ''}
                value={bio}
                onChange={(e) => handleFieldChange('bio', e.target.value, setBio)}
                onBlur={() => handleFieldBlur('bio')}
                placeholder="Brief summary of your expertise, achievements, and career interests..."
                aria-invalid={Boolean(touched.bio && fieldErrors.bio)}
              />
            </FormField>

            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving && <ButtonSpinner />}
              <span>{saving ? 'Saving Changes...' : 'Save Profile Changes'}</span>
            </button>
          </form>
        </Card>

        <Card>
          <div className="card-header-flex">
            <h3>Skills & Competencies</h3>
          </div>
          <p className="text-secondary text-sm">
            These skills are used by our AI engine to rank matching job recommendations.
          </p>

          <form onSubmit={handleAddSkill} noValidate>
            <div className="skill-input-row">
              <input
                type="text"
                className={skillError ? 'is-invalid' : ''}
                placeholder="e.g. Docker, GraphQL, PyTorch"
                value={newSkill}
                onChange={(e) => {
                  setNewSkill(e.target.value);
                  if (skillError) setSkillError('');
                }}
                aria-label="Add a technical skill"
                aria-invalid={Boolean(skillError)}
              />
              <button type="submit" className="btn btn-secondary">
                <PlusIcon size={15} />
                <span>Add</span>
              </button>
            </div>
            <FieldError error={skillError} />
          </form>

          <div className="skills-cloud" style={{ marginTop: '14px' }}>
            {skills.length === 0 ? (
              <EmptyState
                title="No Skills Added Yet"
                description="Add at least 5 technical skills above to unlock higher-accuracy job match scores."
                className="w-full"
              />
            ) : (
              skills.map((skill) => (
                <span key={skill} className="skill-pill">
                  {skill}
                  <button
                    type="button"
                    className="skill-remove-btn"
                    onClick={() => handleRemoveSkill(skill)}
                    aria-label={`Remove ${skill}`}
                    title={`Remove ${skill}`}
                  >
                    ×
                  </button>
                </span>
              ))
            )}
          </div>

          <div className="profile-tips-box">
            <h4>Profile Optimization Tips</h4>
            <ul>
              <li>Add at least 5 technical skills to unlock accurate job match scores.</li>
              <li>Upload an updated resume to automatically extract verified skills.</li>
              <li>Keep your contact phone number verified for recruiter outreach.</li>
            </ul>
          </div>
        </Card>
      </div>
    </div>
  );
};

export default ProfileSection;
