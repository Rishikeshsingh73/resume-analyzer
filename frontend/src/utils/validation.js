/**
 * Shared client-side form and input validators returning user-friendly validation messages.
 */

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_REGEX = /^[+]?[\d\s().-]{7,20}$/;

export function validateEmail(value) {
  const trimmed = (value || '').trim();
  if (!trimmed) return 'Email address is required.';
  if (!EMAIL_REGEX.test(trimmed)) return 'Please enter a valid email address (e.g. name@company.com).';
  return '';
}

export function validatePassword(value, { isRegister = false } = {}) {
  const pwd = value || '';
  if (!pwd) return 'Password is required.';
  if (isRegister && pwd.length < 6) {
    return 'Password must be at least 6 characters long.';
  }
  return '';
}

export function validateRequiredText(value, label, { min = 2, max = 200 } = {}) {
  const trimmed = (value || '').trim();
  if (!trimmed) return `${label} is required.`;
  if (trimmed.length < min) return `${label} must be at least ${min} characters.`;
  if (trimmed.length > max) return `${label} must be ${max} characters or fewer.`;
  return '';
}

export function validatePhone(value) {
  const trimmed = (value || '').trim();
  if (!trimmed) return '';
  if (!PHONE_REGEX.test(trimmed)) {
    return 'Please enter a valid phone number (7–20 digits, optional +, spaces, or dashes).';
  }
  return '';
}

export function validateUrl(value, label = 'Website URL') {
  const trimmed = (value || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return `${label} must start with http:// or https://.`;
    }
    return '';
  } catch {
    return `Please enter a valid ${label.toLowerCase()} (e.g. https://company.com).`;
  }
}

export function validateSalaryRange(minVal, maxVal) {
  const errors = { salaryMin: '', salaryMax: '' };
  const hasMin = minVal !== '' && minVal !== null && minVal !== undefined;
  const hasMax = maxVal !== '' && maxVal !== null && maxVal !== undefined;

  const minNum = Number(minVal);
  const maxNum = Number(maxVal);

  if (hasMin && (Number.isNaN(minNum) || minNum < 0)) {
    errors.salaryMin = 'Minimum salary must be a positive number.';
  }
  if (hasMax && (Number.isNaN(maxNum) || maxNum < 0)) {
    errors.salaryMax = 'Maximum salary must be a positive number.';
  }
  if (!errors.salaryMin && !errors.salaryMax && hasMin && hasMax && minNum > maxNum) {
    errors.salaryMax = 'Maximum salary must be greater than or equal to minimum salary.';
  }
  return errors;
}

export function validateSkillInput(skill, existingSkills = []) {
  const trimmed = (skill || '').trim();
  if (!trimmed) return 'Please enter a skill name before adding.';
  if (trimmed.length < 2) return 'Skill name must be at least 2 characters.';
  if (trimmed.length > 40) return 'Skill name must be 40 characters or fewer.';
  const exists = existingSkills.some((item) => {
    const name = typeof item === 'string' ? item : item?.name || '';
    return name.toLowerCase() === trimmed.toLowerCase();
  });
  if (exists) return `"${trimmed}" is already in your skills list.`;
  return '';
}

export function validateResumeFile(file) {
  if (!file) return 'Please select a file to upload.';
  if (file.size === 0) return 'The selected file is empty (0 bytes). Please choose a valid resume.';
  if (file.size > 10 * 1024 * 1024) {
    return 'File size exceeds the 10MB limit. Please upload a smaller file.';
  }
  const validExtensions = ['.pdf', '.docx', '.doc', '.txt'];
  const lowerName = file.name.toLowerCase();
  if (!validExtensions.some((ext) => lowerName.endsWith(ext))) {
    return 'Unsupported file format. Please upload a PDF, DOCX, DOC, or TXT file.';
  }
  return '';
}

export function hasErrors(errorsObj) {
  return Object.values(errorsObj).some((msg) => Boolean(msg));
}
