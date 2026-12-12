import axios from 'axios';

const rawApiUrl = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').trim().replace(/\/+$/, '');
const API_BASE_URL = rawApiUrl.endsWith('/api') ? rawApiUrl : `${rawApiUrl}/api`;
export const API_ORIGIN = API_BASE_URL.replace(/\/api$/, '');

export const resolveAssetUrl = (assetPath) => {
  if (!assetPath) return null;
  if (/^(https?:\/\/|data:|blob:)/i.test(assetPath)) return assetPath;
  const normalized = assetPath.startsWith('/') ? assetPath : `/${assetPath}`;
  return `${API_ORIGIN}${normalized}`;
};

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json'
  }
});

// Request interceptor to attach JWT token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers['Authorization'] = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor for unified error message extraction
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const message =
      error.response?.data?.message ||
      error.message ||
      'An unexpected error occurred. Please try again.';
    const wrapped = new Error(message);
    wrapped.status = error.response?.status;
    wrapped.code = error.response?.data?.code;
    wrapped.retryAfterSeconds = error.response?.data?.retryAfterSeconds;
    return Promise.reject(wrapped);
  }
);

export const authAPI = {
  login: async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    return res.data;
  },
  sendRegistrationOtp: async (userData) => {
    const res = await api.post('/auth/register/send-otp', userData);
    return res.data;
  },
  resendRegistrationOtp: async (email) => {
    const res = await api.post('/auth/register/resend-otp', { email });
    return res.data;
  },
  verifyRegistrationOtp: async (email, otp) => {
    const res = await api.post('/auth/register/verify-otp', { email, otp });
    return res.data;
  },
  register: async (userData) => {
    const res = await api.post('/auth/register', userData);
    return res.data;
  },
  getMe: async () => {
    const res = await api.get('/auth/me');
    return res.data;
  }
};

export const candidateAPI = {
  getDashboard: async () => {
    const res = await api.get('/candidate/dashboard');
    return res.data;
  },
  getProfile: async () => {
    const res = await api.get('/candidate/profile');
    return res.data;
  },
  updateProfile: async (profileData) => {
    const res = await api.put('/candidate/profile', profileData);
    return res.data;
  },
  uploadResume: async (file, onProgress) => {
    const formData = new FormData();
    formData.append('resume', file);
    const res = await api.post('/candidate/resume/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      },
      onUploadProgress: (progressEvent) => {
        if (onProgress && progressEvent.total) {
          const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          onProgress(percent);
        }
      }
    });
    return res.data;
  },
  getResume: async () => {
    const res = await api.get('/candidate/resume');
    return res.data;
  },
  downloadResume: async (resumeId) => {
    const endpoint = resumeId ? `/candidate/resume/${resumeId}/download` : '/candidate/resume/download';
    const res = await api.get(endpoint, { responseType: 'blob' });
    return res.data;
  },
  getResumeAnalysis: async () => {
    const res = await api.get('/candidate/resume/analysis');
    return res.data;
  },
  getRecommendedJobs: async (params = {}) => {
    const res = await api.get('/candidate/jobs/recommended', { params });
    return res.data;
  },
  applyForJob: async (jobId) => {
    const res = await api.post(`/candidate/jobs/${jobId}/apply`, {});
    return res.data;
  },
  getApplications: async () => {
    const res = await api.get('/candidate/applications');
    return res.data;
  },
  getApplicationStatus: async (applicationId) => {
    const res = await api.get(`/candidate/applications/${applicationId}/status`);
    return res.data;
  },
  compareWithJob: async (jobId, payload = {}) => {
    const res = await api.post(`/candidate/jobs/${jobId}/compare`, payload);
    return res.data;
  }
};

export const recruiterAPI = {
  getDashboard: async () => {
    const res = await api.get('/recruiter/dashboard');
    return res.data;
  },
  getProfile: async () => {
    const res = await api.get('/recruiter/profile');
    return res.data;
  },
  updateProfile: async (profileData) => {
    const res = await api.put('/recruiter/profile', profileData);
    return res.data;
  },
  uploadCompanyLogo: async (file) => {
    const formData = new FormData();
    formData.append('logo', file);
    const res = await api.post('/recruiter/company/logo', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    });
    return res.data;
  },
  getCompanies: async () => {
    const res = await api.get('/recruiter/companies');
    return res.data;
  },
  createCompany: async (companyData) => {
    const res = await api.post('/recruiter/companies', companyData);
    return res.data;
  },
  updateCompany: async (companyId, companyData) => {
    const res = await api.put(`/recruiter/companies/${companyId}`, companyData);
    return res.data;
  },
  deleteCompany: async (companyId) => {
    const res = await api.delete(`/recruiter/companies/${companyId}`);
    return res.data;
  },
  getCompanyApplicants: async (companyId, params = {}) => {
    const res = await api.get(`/recruiter/companies/${companyId}/applicants`, { params });
    return res.data;
  },
  getJobs: async (params = {}) => {
    const res = await api.get('/recruiter/jobs', { params });
    return res.data;
  },
  getJobById: async (jobId) => {
    const res = await api.get(`/recruiter/jobs/${jobId}`);
    return res.data;
  },
  createJob: async (jobData) => {
    const res = await api.post('/recruiter/jobs', jobData);
    return res.data;
  },
  updateJob: async (jobId, jobData) => {
    const res = await api.put(`/recruiter/jobs/${jobId}`, jobData);
    return res.data;
  },
  deleteJob: async (jobId) => {
    const res = await api.delete(`/recruiter/jobs/${jobId}`);
    return res.data;
  },
  getApplicants: async (params = {}) => {
    const res = await api.get('/recruiter/applicants', { params });
    return res.data;
  },
  getJobApplicants: async (jobId) => {
    const res = await api.get(`/recruiter/jobs/${jobId}/applicants`);
    return res.data;
  },
  getApplicationDetail: async (applicationId) => {
    const res = await api.get(`/recruiter/applicants/${applicationId}`);
    return res.data;
  },
  downloadApplicantResume: async (applicationId) => {
    const res = await api.get(`/recruiter/applications/${applicationId}/resume`, {
      responseType: 'blob'
    });
    return res.data;
  },
  updateApplicationStatus: async (applicationId, status, notes) => {
    const res = await api.put(`/recruiter/applications/${applicationId}/status`, {
      status,
      notes
    });
    return res.data;
  }
};

export const jobAPI = {
  getJobs: async (params = {}) => {
    const res = await api.get('/jobs', { params });
    return res.data;
  },
  getFilters: async () => {
    const res = await api.get('/jobs/filters');
    return res.data;
  },
  getJobById: async (jobId) => {
    const res = await api.get(`/jobs/${jobId}`);
    return res.data;
  },
  createJob: async (jobData) => {
    const res = await api.post('/jobs', jobData);
    return res.data;
  },
  updateJob: async (jobId, jobData) => {
    const res = await api.put(`/jobs/${jobId}`, jobData);
    return res.data;
  },
  deleteJob: async (jobId) => {
    const res = await api.delete(`/jobs/${jobId}`);
    return res.data;
  },
  applyForJob: async (jobId) => {
    const res = await api.post(`/jobs/${jobId}/apply`, {});
    return res.data;
  },
  compareSkills: async (payload = {}, jobId = null) => {
    const endpoint = jobId ? `/jobs/${jobId}/compare` : '/jobs/compare-skills';
    const res = await api.post(endpoint, payload);
    return res.data;
  }
};

export default api;
