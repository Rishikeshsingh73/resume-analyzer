const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const User = require('../models/User');
const Company = require('../models/Company');
const Job = require('../models/Job');
const Application = require('../models/Application');
const Resume = require('../models/Resume');
const localStore = require('../utils/localStore');
const { UPLOAD_DIR } = require('../middleware/uploadMiddleware');
const { matchResumeWithJob } = require('../utils/atsAnalyzer');

const isMongoConnected = () => mongoose.connection.readyState === 1;

const formatStatusLabel = (st) => {
  if (!st) return 'Pending';
  const s = String(st).toLowerCase();
  if (s === 'pending') return 'Pending';
  if (s === 'shortlisted') return 'Shortlisted';
  if (s === 'rejected') return 'Rejected';
  if (s === 'hired' || s === 'selected') return 'Selected';
  if (s === 'applied') return 'Applied';
  return s.charAt(0).toUpperCase() + s.slice(1).replace('_', ' ');
};

const calculateCompanyProfileCompletion = (profile, company) => {
  let score = 0;
  if (profile?.name) score += 15;
  if (profile?.email) score += 15;
  if (company?.name || profile?.companyName) score += 25;
  if (company?.logo) score += 15;
  if (company?.description || profile?.bio) score += 15;
  if (company?.location || profile?.location) score += 10;
  if (company?.website || profile?.companyWebsite) score += 5;
  return `${Math.min(100, score)}%`;
};

const ensureMongoCompanyIndexCompatible = async () => {
  try {
    if (isMongoConnected()) {
      await Company.collection.dropIndex('recruiterId_1');
    }
  } catch (err) {
    // Ignore if index does not exist
  }
};

const getRecruiterCompanies = async (recruiterId) => {
  if (isMongoConnected()) {
    let companies = await Company.find({ recruiterId }).sort({ isPrimary: -1, createdAt: 1 });
    if (companies.length === 0) {
      const user = await User.findById(recruiterId).select('-password');
      if (user && user.companyName) {
        const company = await Company.create({
          recruiterId,
          isPrimary: true,
          name: user.companyName,
          description: user.bio || '',
          website: user.companyWebsite || '',
          size: user.companySize || '',
          industry: user.industry || '',
          location: user.location || ''
        });
        user.companyId = company._id;
        await user.save();
        companies = [company];
      }
    }
    return companies;
  }

  let companies = localStore
    .findAll('companies', (c) => String(c.recruiterId) === String(recruiterId))
    .sort((a, b) => (b.isPrimary ? 1 : 0) - (a.isPrimary ? 1 : 0) || new Date(a.createdAt || 0) - new Date(b.createdAt || 0));

  if (companies.length === 0) {
    const user = localStore.findOne('users', (u) => localStore.getId(u) === String(recruiterId));
    if (user && user.companyName) {
      const generatedId = new mongoose.Types.ObjectId().toString();
      const created = localStore.insertOne('companies', {
        _id: generatedId,
        id: generatedId,
        recruiterId: String(recruiterId),
        isPrimary: true,
        name: user.companyName,
        logo: null,
        description: user.bio || '',
        website: user.companyWebsite || '',
        size: user.companySize || '',
        industry: user.industry || '',
        location: user.location || ''
      });
      localStore.updateOne('users', (u) => localStore.getId(u) === String(recruiterId), {
        companyId: generatedId
      });
      companies = [created];
    }
  }
  return companies;
};

const getOrFindRecruiterCompany = async (recruiterId) => {
  const companies = await getRecruiterCompanies(recruiterId);
  if (companies.length === 0) return null;
  if (isMongoConnected()) {
    const user = await User.findById(recruiterId).select('companyId');
    if (user?.companyId) {
      const linked = companies.find((c) => c._id.toString() === user.companyId.toString());
      if (linked) return linked;
    }
  } else {
    const user = localStore.findOne('users', (u) => localStore.getId(u) === String(recruiterId));
    if (user?.companyId) {
      const linked = companies.find((c) => localStore.getId(c) === String(user.companyId));
      if (linked) return linked;
    }
  }
  return companies.find((c) => c.isPrimary) || companies[0];
};

const createDefaultJobForCompany = async ({
  recruiterId,
  companyDoc,
  jobTitle,
  jobLocation,
  jobType = 'full-time',
  experienceLevel = 'entry',
  experience = '0-3 years',
  qualification = 'B.Tech / B.E. / Any Graduate',
  jobDescription,
  requirements = '',
  skills = [],
  salaryMin = null,
  salaryMax = null
}) => {
  const companyId = (companyDoc._id || companyDoc.id).toString();
  const companyName = companyDoc.name;
  const resolvedTitle = (jobTitle && String(jobTitle).trim()) || 'Software Engineer';
  const resolvedLocation = (jobLocation && String(jobLocation).trim()) || (companyDoc.location && String(companyDoc.location).trim()) || 'India / Remote';
  const resolvedDesc =
    (jobDescription && String(jobDescription).trim()) ||
    (companyDoc.description && String(companyDoc.description).trim()) ||
    `Open opportunity at ${companyName}. Upload your resume and apply directly to share your profile with the ${companyName} hiring team.`;

  const formattedSkills = (Array.isArray(skills) ? skills : []).map((s) => {
    if (typeof s === 'string') {
      return { name: s.trim(), isRequired: true, importanceWeight: 1.0 };
    }
    return {
      name: s.name ? String(s.name).trim() : 'Skill',
      isRequired: s.isRequired !== false,
      importanceWeight: s.importanceWeight || 1.0
    };
  }).filter((s) => s.name);

  if (isMongoConnected()) {
    return await Job.create({
      recruiterId,
      companyId,
      title: resolvedTitle,
      company: companyName,
      location: resolvedLocation,
      jobType,
      experienceLevel,
      experience: String(experience || '').trim(),
      qualification: String(qualification || '').trim(),
      description: resolvedDesc,
      requirements: String(requirements || '').trim(),
      salary: '',
      salaryMin: salaryMin ? Number(salaryMin) : null,
      salaryMax: salaryMax ? Number(salaryMax) : null,
      status: 'active',
      skills: formattedSkills
    });
  }

  const generatedId = new mongoose.Types.ObjectId().toString();
  return localStore.insertOne('jobs', {
    _id: generatedId,
    id: generatedId,
    recruiterId: String(recruiterId),
    companyId,
    title: resolvedTitle,
    company: companyName,
    location: resolvedLocation,
    jobType,
    experienceLevel,
    experience: String(experience || '').trim(),
    qualification: String(qualification || '').trim(),
    description: resolvedDesc,
    requirements: String(requirements || '').trim(),
    salary: '',
    salaryMin: salaryMin ? Number(salaryMin) : null,
    salaryMax: salaryMax ? Number(salaryMax) : null,
    status: 'active',
    skills: formattedSkills
  });
};

const checkJobOwnership = (job, recruiterId, role) => {
  if (role === 'admin') return true;
  const ownerId = job.recruiterId?._id ? job.recruiterId._id.toString() : String(job.recruiterId || '');
  return ownerId === String(recruiterId);
};

const checkApplicationOwnership = async (application, recruiterId, role) => {
  if (role === 'admin') return true;
  if (application.recruiterId) {
    const appRecId = application.recruiterId?._id
      ? application.recruiterId._id.toString()
      : String(application.recruiterId);
    if (appRecId === String(recruiterId)) return true;
  }
  const jobId = application.jobId?._id ? application.jobId._id.toString() : String(application.jobId || '');
  let job = application.jobId && application.jobId.recruiterId ? application.jobId : null;
  if (!job && jobId) {
    if (isMongoConnected() && mongoose.Types.ObjectId.isValid(jobId)) {
      job = await Job.findById(jobId);
    } else {
      job = localStore.findOne('jobs', (j) => localStore.getId(j) === jobId);
    }
  }
  if (!job) return false;
  return checkJobOwnership(job, recruiterId, role);
};

/**
 * @desc Get Recruiter Dashboard Overview and Metrics
 * @route GET /api/recruiter/dashboard
 */
const getDashboardOverview = async (req, res) => {
  try {
    const recruiterId = req.user._id ? req.user._id.toString() : req.user.id;
    let recruiterUser = req.user;
    let company = null;
    let jobs = [];
    let applications = [];

    if (isMongoConnected()) {
      const dbUser = await User.findById(recruiterId).select('-password');
      if (dbUser) recruiterUser = dbUser;

      company = await getOrFindRecruiterCompany(recruiterId);
      jobs = await Job.find({ recruiterId }).sort({ createdAt: -1 });
      const jobIds = jobs.map((j) => j._id);

      applications = await Application.find({
        $or: [{ recruiterId }, ...(jobIds.length ? [{ jobId: { $in: jobIds } }] : [])]
      })
        .populate('jobId')
        .populate('candidateId', 'name email phone bio headline')
        .populate('resumeId', 'fileName fileType parsedData')
        .sort({ createdAt: -1 });
    } else {
      recruiterUser = localStore.findOne('users', (u) => localStore.getId(u) === recruiterId) || req.user;
      company = await getOrFindRecruiterCompany(recruiterId);

      jobs = localStore
        .findAll('jobs', (j) => String(j.recruiterId) === recruiterId)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

      const allJobIds = new Set(jobs.map((j) => localStore.getId(j)));
      applications = localStore
        .findAll(
          'applications',
          (app) => String(app.recruiterId || '') === recruiterId || allJobIds.has(String(app.jobId || ''))
        )
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    }

    const activeJobs = jobs.filter((j) => j.status === 'active');
    const totalApplicants = applications.length;
    const pendingCandidates = applications.filter((app) =>
      ['pending', 'applied', 'under_review'].includes(app.status)
    ).length;
    const shortlistedCandidates = applications.filter((app) => app.status === 'shortlisted').length;
    const selectedCandidates = applications.filter(
      (app) => app.status === 'selected' || app.status === 'hired'
    ).length;
    const rejectedCandidates = applications.filter((app) => app.status === 'rejected').length;

    const avgMatchScore =
      totalApplicants > 0
        ? Math.round(
            applications.reduce((acc, app) => acc + (app.matchScore || 0), 0) / totalApplicants
          )
        : 0;

    const companiesList = await getRecruiterCompanies(recruiterId);
    const companyMapById = new Map(
      companiesList.map((c) => [(c._id || c.id).toString(), c])
    );

    const usersList = isMongoConnected() ? [] : localStore.findAll('users');
    const recentApplicants = applications.slice(0, 6).map((app) => {
      let candidateName = 'Candidate';
      let candidateEmail = '';
      let jobTitle = 'Open Position';
      let jobObj = null;

      if (isMongoConnected()) {
        candidateName = app.candidateId?.name || 'Applicant';
        candidateEmail = app.candidateId?.email || '';
        jobObj = app.jobId || null;
        jobTitle = jobObj?.title || 'Open Position';
      } else {
        const candidateProfile =
          usersList.find((u) => localStore.getId(u) === String(app.candidateId)) || {};
        candidateName = candidateProfile.name || 'Applicant';
        candidateEmail = candidateProfile.email || '';
        jobObj = jobs.find((j) => localStore.getId(j) === String(app.jobId)) || null;
        jobTitle = jobObj?.title || 'Open Position';
      }

      const appCompanyId = app.companyId?._id
        ? app.companyId._id.toString()
        : (app.companyId ? String(app.companyId) : (jobObj?.companyId ? String(jobObj.companyId) : ''));
      const resolvedComp = appCompanyId ? companyMapById.get(appCompanyId) : null;
      const appCompanyName = resolvedComp?.name || jobObj?.company || company?.name || recruiterUser.companyName || '';

      return {
        id: (app._id || app.id).toString(),
        candidateName,
        candidateEmail,
        jobTitle,
        company: appCompanyName,
        companyId: appCompanyId || null,
        jobId: app.jobId?._id ? app.jobId._id.toString() : String(app.jobId),
        matchScore: app.matchScore ?? 0,
        status: app.status || 'pending',
        statusLabel: formatStatusLabel(app.status || 'pending'),
        appliedAt: app.createdAt
      };
    });

    const resolvedCompanyName = company?.name || recruiterUser.companyName || '';
    const companiesSummary = companiesList.map((c) => {
      const cid = (c._id || c.id).toString();
      const compJobs = jobs.filter((j) => {
        const jCid = j.companyId?._id ? j.companyId._id.toString() : String(j.companyId || '');
        if (jCid) return jCid === cid;
        return (j.company || '').toLowerCase() === (c.name || '').toLowerCase();
      });
      const compJobIds = new Set(compJobs.map((j) => (j._id || j.id).toString()));
      const compAppsCount = applications.filter((app) => {
        const aCid = app.companyId?._id ? app.companyId._id.toString() : String(app.companyId || '');
        const aJid = app.jobId?._id ? app.jobId._id.toString() : String(app.jobId || '');
        return aCid === cid || compJobIds.has(aJid);
      }).length;
      return {
        id: cid,
        name: c.name,
        logo: c.logo || null,
        location: c.location || '',
        industry: c.industry || '',
        isPrimary: Boolean(c.isPrimary),
        jobsCount: compJobs.length,
        activeJobsCount: compJobs.filter((j) => (j.status || 'active') === 'active').length,
        applicantsCount: compAppsCount
      };
    });

    return res.status(200).json({
      status: 'success',
      recruiter: {
        id: recruiterId,
        name: recruiterUser.name,
        email: recruiterUser.email,
        role: recruiterUser.role,
        companyId: company ? (company._id || company.id).toString() : null,
        companyName: resolvedCompanyName,
        companyLogo: company?.logo || null,
        companyDescription: company?.description || recruiterUser.bio || '',
        companyWebsite: company?.website || recruiterUser.companyWebsite || '',
        industry: company?.industry || recruiterUser.industry || '',
        location: company?.location || recruiterUser.location || '',
        profileCompletion: calculateCompanyProfileCompletion(recruiterUser, company)
      },
      companies: companiesSummary,
      metrics: {
        totalJobs: jobs.length,
        activeJobs: activeJobs.length,
        totalApplicants,
        pendingCandidates,
        shortlistedCandidates,
        selectedCandidates,
        rejectedCandidates,
        averageMatchScore: avgMatchScore
      },
      recentApplicants,
      recentJobs: jobs.slice(0, 5).map((j) => {
        const jid = (j._id || j.id).toString();
        const jCid = j.companyId?._id ? j.companyId._id.toString() : String(j.companyId || '');
        const jComp = jCid ? companyMapById.get(jCid) : null;
        return {
          id: jid,
          title: j.title,
          company: jComp?.name || j.company || resolvedCompanyName,
          companyId: jCid || null,
          location: j.location,
          jobType: j.jobType,
          status: j.status,
          applicantsCount: applications.filter(
            (app) => (app.jobId?._id ? app.jobId._id.toString() : String(app.jobId)) === jid
          ).length,
          createdAt: j.createdAt
        };
      })
    });
  } catch (error) {
    console.error('Recruiter Dashboard Overview Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to retrieve recruiter dashboard overview',
      error: error.message
    });
  }
};

/**
 * @desc Get Recruiter and Company Profile
 * @route GET /api/recruiter/profile
 */
const getProfile = async (req, res) => {
  try {
    const recruiterId = req.user._id ? req.user._id.toString() : req.user.id;
    let profile = req.user;
    let company = null;

    if (isMongoConnected()) {
      const dbUser = await User.findById(recruiterId).select('-password');
      if (dbUser) profile = dbUser;
      company = await getOrFindRecruiterCompany(recruiterId);
    } else {
      profile = localStore.findOne('users', (u) => localStore.getId(u) === recruiterId) || req.user;
      company = await getOrFindRecruiterCompany(recruiterId);
    }

    const companyDescription = company?.description || profile.bio || '';

    return res.status(200).json({
      status: 'success',
      profile: {
        id: recruiterId,
        companyId: company ? (company._id || company.id).toString() : null,
        name: profile.name || '',
        email: profile.email || '',
        role: profile.role,
        phone: profile.phone || '',
        companyName: company?.name || profile.companyName || '',
        companyLogo: company?.logo || null,
        companyDescription,
        bio: companyDescription,
        companyWebsite: company?.website || profile.companyWebsite || '',
        companySize: company?.size || profile.companySize || '',
        industry: company?.industry || profile.industry || '',
        location: company?.location || profile.location || '',
        profileImage: profile.profileImage || null,
        completion: calculateCompanyProfileCompletion(profile, company)
      }
    });
  } catch (error) {
    console.error('Get Recruiter Profile Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to retrieve company profile',
      error: error.message
    });
  }
};

/**
 * @desc Update Recruiter and Company Profile (creates or updates Company record)
 * @route PUT /api/recruiter/profile
 */
const updateProfile = async (req, res) => {
  try {
    const recruiterId = req.user._id ? req.user._id.toString() : req.user.id;
    const {
      name,
      phone,
      companyName,
      companyLogo,
      logo,
      companyDescription,
      description,
      companyWebsite,
      companySize,
      industry,
      location,
      bio,
      ensureDefaultJob
    } = req.body;

    const resolvedDescription =
      companyDescription !== undefined
        ? String(companyDescription).trim()
        : description !== undefined
        ? String(description).trim()
        : bio !== undefined
        ? String(bio).trim()
        : undefined;

    const uploadedLogoUrl = req.file ? `/uploads/logos/${req.file.filename}` : undefined;
    const resolvedLogo =
      uploadedLogoUrl !== undefined
        ? uploadedLogoUrl
        : companyLogo !== undefined
        ? (companyLogo ? String(companyLogo).trim() : null)
        : logo !== undefined
        ? (logo ? String(logo).trim() : null)
        : undefined;

    const userUpdates = {};
    if (name !== undefined) userUpdates.name = String(name).trim();
    if (phone !== undefined) userUpdates.phone = String(phone).trim();
    if (companyName !== undefined) userUpdates.companyName = String(companyName).trim();
    if (companyWebsite !== undefined) userUpdates.companyWebsite = String(companyWebsite).trim();
    if (companySize !== undefined) userUpdates.companySize = String(companySize).trim();
    if (industry !== undefined) userUpdates.industry = String(industry).trim();
    if (location !== undefined) userUpdates.location = String(location).trim();
    if (resolvedDescription !== undefined) userUpdates.bio = resolvedDescription;

    const companyUpdates = {};
    if (companyName !== undefined) companyUpdates.name = String(companyName).trim();
    if (resolvedLogo !== undefined) companyUpdates.logo = resolvedLogo;
    if (resolvedDescription !== undefined) companyUpdates.description = resolvedDescription;
    if (companyWebsite !== undefined) companyUpdates.website = String(companyWebsite).trim();
    if (companySize !== undefined) companyUpdates.size = String(companySize).trim();
    if (industry !== undefined) companyUpdates.industry = String(industry).trim();
    if (location !== undefined) companyUpdates.location = String(location).trim();

    let updatedProfile;
    let updatedCompany;

    if (isMongoConnected()) {
      const existingCompany = await getOrFindRecruiterCompany(recruiterId);
      const effectiveCompanyName =
        companyUpdates.name || existingCompany?.name || req.user.companyName || '';

      if (effectiveCompanyName) {
        if (existingCompany) {
          updatedCompany = await Company.findByIdAndUpdate(
            existingCompany._id,
            {
              $set: {
                ...companyUpdates,
                name: effectiveCompanyName,
                recruiterId
              }
            },
            { new: true, runValidators: true }
          );
        } else {
          updatedCompany = await Company.create({
            ...companyUpdates,
            isPrimary: true,
            name: effectiveCompanyName,
            recruiterId
          });
        }
        userUpdates.companyId = updatedCompany._id;
      }

      updatedProfile = await User.findByIdAndUpdate(
        recruiterId,
        { $set: userUpdates },
        { new: true, runValidators: true }
      ).select('-password');

      if (updatedCompany && companyUpdates.name) {
        await Job.updateMany(
          {
            recruiterId,
            $or: [{ companyId: updatedCompany._id }, { companyId: null }]
          },
          { $set: { company: updatedCompany.name, companyId: updatedCompany._id } }
        );
      }

      if (updatedCompany && ensureDefaultJob === true) {
        const existingJobsCount = await Job.countDocuments({
          recruiterId,
          $or: [{ companyId: updatedCompany._id }, { company: updatedCompany.name }]
        });
        if (existingJobsCount === 0) {
          await createDefaultJobForCompany({ recruiterId, companyDoc: updatedCompany });
        }
      }
    } else {
      const existingUser =
        localStore.findOne('users', (u) => localStore.getId(u) === recruiterId) || req.user;
      const existingCompany = await getOrFindRecruiterCompany(recruiterId);
      const effectiveCompanyName =
        companyUpdates.name || existingCompany?.name || existingUser.companyName || '';

      if (effectiveCompanyName) {
        if (existingCompany) {
          const targetCid = localStore.getId(existingCompany);
          updatedCompany = localStore.updateOne(
            'companies',
            (c) => localStore.getId(c) === targetCid,
            { ...companyUpdates, name: effectiveCompanyName }
          );
        } else {
          const generatedCompanyId = new mongoose.Types.ObjectId().toString();
          updatedCompany = localStore.insertOne('companies', {
            _id: generatedCompanyId,
            id: generatedCompanyId,
            recruiterId,
            isPrimary: true,
            name: effectiveCompanyName,
            logo: companyUpdates.logo ?? null,
            description: companyUpdates.description ?? '',
            website: companyUpdates.website ?? '',
            size: companyUpdates.size ?? '',
            industry: companyUpdates.industry ?? '',
            location: companyUpdates.location ?? ''
          });
        }
        userUpdates.companyId = localStore.getId(updatedCompany);
      }

      updatedProfile = localStore.updateOne(
        'users',
        (u) => localStore.getId(u) === recruiterId,
        userUpdates
      );
      if (!updatedProfile) {
        updatedProfile = localStore.insertOne('users', {
          ...existingUser,
          ...userUpdates,
          _id: recruiterId,
          id: recruiterId
        });
      }

      if (updatedCompany && companyUpdates.name) {
        const targetCid = localStore.getId(updatedCompany);
        localStore.updateMany(
          'jobs',
          (j) => String(j.recruiterId) === recruiterId && (!j.companyId || String(j.companyId) === targetCid),
          { company: updatedCompany.name, companyId: targetCid }
        );
      }

      if (updatedCompany && ensureDefaultJob === true) {
        const targetCid = localStore.getId(updatedCompany);
        const existingJobs = localStore.findAll(
          'jobs',
          (j) =>
            String(j.recruiterId) === recruiterId &&
            (String(j.companyId || '') === targetCid || (j.company || '').toLowerCase() === updatedCompany.name.toLowerCase())
        );
        if (existingJobs.length === 0) {
          await createDefaultJobForCompany({ recruiterId, companyDoc: updatedCompany });
        }
      }
    }

    const finalDesc = updatedCompany?.description || updatedProfile.bio || '';

    return res.status(200).json({
      status: 'success',
      message: 'Company profile updated successfully',
      profile: {
        id: recruiterId,
        companyId: updatedCompany ? (updatedCompany._id || updatedCompany.id).toString() : null,
        name: updatedProfile.name,
        email: updatedProfile.email,
        role: updatedProfile.role,
        phone: updatedProfile.phone || '',
        companyName: updatedCompany?.name || updatedProfile.companyName || '',
        companyLogo: updatedCompany?.logo || null,
        companyDescription: finalDesc,
        bio: finalDesc,
        companyWebsite: updatedCompany?.website || updatedProfile.companyWebsite || '',
        companySize: updatedCompany?.size || updatedProfile.companySize || '',
        industry: updatedCompany?.industry || updatedProfile.industry || '',
        location: updatedCompany?.location || updatedProfile.location || '',
        completion: calculateCompanyProfileCompletion(updatedProfile, updatedCompany)
      }
    });
  } catch (error) {
    console.error('Update Recruiter Profile Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to update company profile',
      error: error.message
    });
  }
};

/**
 * @desc Upload company logo image
 * @route POST /api/recruiter/company/logo
 */
const uploadCompanyLogo = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        status: 'fail',
        message: 'No logo file uploaded. Please attach an image under field "logo".'
      });
    }

    const recruiterId = req.user._id ? req.user._id.toString() : req.user.id;
    const logoUrl = `/uploads/logos/${req.file.filename}`;
    const logoContentBase64 =
      req.file.path && fs.existsSync(req.file.path)
        ? fs.readFileSync(req.file.path).toString('base64')
        : null;
    const logoMimeType = req.file.mimetype || 'image/png';

    let company = null;
    if (isMongoConnected()) {
      const user = await User.findById(recruiterId);
      const fallbackName = user?.companyName || req.body?.companyName || 'My Company';
      company = await Company.findOneAndUpdate(
        { recruiterId },
        {
          $set: {
            logo: logoUrl,
            logoContentBase64,
            logoMimeType,
            recruiterId
          },
          $setOnInsert: { name: fallbackName }
        },
        { new: true, upsert: true }
      );
      if (user && !user.companyId) {
        user.companyId = company._id;
        await user.save();
      }
    } else {
      const existing = localStore.findOne('companies', (c) => String(c.recruiterId) === recruiterId);
      if (existing) {
        company = localStore.updateOne(
          'companies',
          (c) => String(c.recruiterId) === recruiterId,
          { logo: logoUrl }
        );
      } else {
        const user = localStore.findOne('users', (u) => localStore.getId(u) === recruiterId);
        const generatedCompanyId = new mongoose.Types.ObjectId().toString();
        company = localStore.insertOne('companies', {
          _id: generatedCompanyId,
          id: generatedCompanyId,
          recruiterId,
          name: user?.companyName || req.body?.companyName || 'My Company',
          logo: logoUrl,
          description: user?.bio || '',
          website: '',
          size: '',
          industry: '',
          location: ''
        });
        localStore.updateOne('users', (u) => localStore.getId(u) === recruiterId, {
          companyId: generatedCompanyId
        });
      }
    }

    return res.status(200).json({
      status: 'success',
      message: 'Company logo uploaded successfully',
      logoUrl,
      company: {
        id: (company._id || company.id).toString(),
        name: company.name,
        logo: company.logo
      }
    });
  } catch (error) {
    console.error('Upload Company Logo Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to upload company logo',
      error: error.message
    });
  }
};

/**
 * @desc Get all jobs posted by the recruiter
 * @route GET /api/recruiter/jobs
 */
const getJobs = async (req, res) => {
  try {
    const recruiterId = req.user._id ? req.user._id.toString() : req.user.id;
    const {
      search,
      q,
      location,
      skill,
      experienceLevel,
      experience,
      jobType,
      status,
      companyId,
      company: companyFilterParam
    } = req.query;

    const searchTerm = (search || q || '').trim().toLowerCase();
    const locFilter = (location || '').trim().toLowerCase();
    const expFilter = (experienceLevel || experience || '').trim().toLowerCase();
    const typeFilter = (jobType || '').trim().toLowerCase();
    const statusFilter = (status || 'all').trim().toLowerCase();
    const skillFilter = (skill || '').trim().toLowerCase();
    const companyFilter = (companyFilterParam || '').trim().toLowerCase();

    const companiesList = await getRecruiterCompanies(recruiterId);
    const companyById = new Map(companiesList.map((c) => [(c._id || c.id).toString(), c]));
    const primaryCompany = await getOrFindRecruiterCompany(recruiterId);
    let jobs = [];
    let applications = [];

    if (isMongoConnected()) {
      const query = { recruiterId };

      if (companyId && companyId !== 'all') {
        query.companyId = companyId;
      }
      if (companyFilter && companyFilter !== 'all') {
        query.company = { $regex: companyFilter, $options: 'i' };
      }
      if (statusFilter && statusFilter !== 'all') {
        query.status = statusFilter;
      }
      if (locFilter && locFilter !== 'all') {
        query.location = { $regex: locFilter, $options: 'i' };
      }
      if (expFilter && expFilter !== 'all') {
        query.experienceLevel = expFilter;
      }
      if (typeFilter && typeFilter !== 'all') {
        query.jobType = typeFilter;
      }
      if (skillFilter) {
        query['skills.name'] = { $regex: skillFilter, $options: 'i' };
      }
      if (searchTerm) {
        query.$or = [
          { title: { $regex: searchTerm, $options: 'i' } },
          { company: { $regex: searchTerm, $options: 'i' } },
          { description: { $regex: searchTerm, $options: 'i' } }
        ];
      }

      jobs = await Job.find(query).sort({ createdAt: -1 });
      const jobIds = jobs.map((j) => j._id);
      applications = await Application.find({ jobId: { $in: jobIds } });
    } else {
      const allRecruiterJobs = localStore
        .findAll('jobs', (j) => String(j.recruiterId) === recruiterId)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

      jobs = allRecruiterJobs.filter((job) => {
        if (companyId && companyId !== 'all' && String(job.companyId || '') !== String(companyId)) {
          return false;
        }
        if (companyFilter && companyFilter !== 'all' && !(job.company || '').toLowerCase().includes(companyFilter)) {
          return false;
        }
        if (statusFilter !== 'all' && (job.status || 'active').toLowerCase() !== statusFilter) {
          return false;
        }
        if (locFilter && locFilter !== 'all' && !(job.location || '').toLowerCase().includes(locFilter)) {
          return false;
        }
        if (expFilter && expFilter !== 'all' && (job.experienceLevel || '').toLowerCase() !== expFilter) {
          return false;
        }
        if (typeFilter && typeFilter !== 'all' && (job.jobType || '').toLowerCase() !== typeFilter) {
          return false;
        }
        if (skillFilter) {
          const hasSkill = (job.skills || []).some((s) => {
            const name = typeof s === 'string' ? s : s.name;
            return (name || '').toLowerCase().includes(skillFilter);
          });
          if (!hasSkill) return false;
        }
        if (searchTerm) {
          const matchTitle = (job.title || '').toLowerCase().includes(searchTerm);
          const matchCompany = (job.company || '').toLowerCase().includes(searchTerm);
          const matchDesc = (job.description || '').toLowerCase().includes(searchTerm);
          if (!matchTitle && !matchCompany && !matchDesc) return false;
        }
        return true;
      });

      applications = localStore.findAll('applications');
    }

    const formattedJobs = jobs.map((job) => {
      const jobIdStr = (job._id || job.id).toString();
      const jobApps = applications.filter(
        (app) => (app.jobId?._id ? app.jobId._id.toString() : String(app.jobId || '')) === jobIdStr
      );

      const shortlisted = jobApps.filter(
        (a) => a.status === 'shortlisted' || a.status === 'hired'
      ).length;

      const skillsFormatted = (job.skills || []).map((s) => {
        if (typeof s === 'string') return { name: s, isRequired: true };
        return { name: s.name, isRequired: s.isRequired !== false };
      });

      const jCid = job.companyId ? String(job.companyId._id || job.companyId) : '';
      const jobComp = (jCid && companyById.get(jCid)) || primaryCompany;

      return {
        id: jobIdStr,
        recruiterId: String(job.recruiterId),
        companyId: jobComp ? (jobComp._id || jobComp.id).toString() : (jCid || null),
        companyLogo: jobComp?.logo || null,
        title: job.title,
        company: jobComp?.name || job.company,
        location: job.location,
        jobType: job.jobType || 'full-time',
        experienceLevel: job.experienceLevel || 'mid',
        experience: job.experience || '',
        qualification: job.qualification || '',
        description: job.description,
        requirements: job.requirements || '',
        salary: job.salary || '',
        salaryMin: job.salaryMin || null,
        salaryMax: job.salaryMax || null,
        status: job.status || 'active',
        skills: skillsFormatted,
        applicantsCount: jobApps.length,
        shortlistedCount: shortlisted,
        createdAt: job.createdAt
      };
    });

    return res.status(200).json({
      status: 'success',
      totalJobs: formattedJobs.length,
      jobs: formattedJobs
    });
  } catch (error) {
    console.error('Get Recruiter Jobs Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to retrieve jobs',
      error: error.message
    });
  }
};

/**
 * @desc Get single job details with ownership verification
 * @route GET /api/recruiter/jobs/:id
 */
const getJobById = async (req, res) => {
  try {
    const { id } = req.params;
    const recruiterId = req.user._id ? req.user._id.toString() : req.user.id;
    let job = null;
    let jobApps = [];

    if (isMongoConnected()) {
      if (mongoose.Types.ObjectId.isValid(id)) {
        job = await Job.findById(id);
      }
      if (job) {
        jobApps = await Application.find({ jobId: job._id });
      }
    } else {
      job = localStore.findOne('jobs', (j) => localStore.getId(j) === String(id));
      if (job) {
        jobApps = localStore.findAll('applications', (app) => String(app.jobId) === String(id));
      }
    }

    if (!job) {
      return res.status(404).json({
        status: 'fail',
        message: 'Job posting not found'
      });
    }

    if (!checkJobOwnership(job, recruiterId, req.user.role)) {
      return res.status(403).json({
        status: 'fail',
        message: 'Forbidden: You are not authorized to access this job posting'
      });
    }

    const company = await getOrFindRecruiterCompany(recruiterId);
    const skillsFormatted = (job.skills || []).map((s) =>
      typeof s === 'string' ? { name: s, isRequired: true } : s
    );

    return res.status(200).json({
      status: 'success',
      job: {
        id: (job._id || job.id).toString(),
        recruiterId: String(job.recruiterId),
        companyId: company ? (company._id || company.id).toString() : (job.companyId ? String(job.companyId) : null),
        title: job.title,
        company: company?.name || job.company,
        location: job.location,
        jobType: job.jobType,
        experienceLevel: job.experienceLevel,
        experience: job.experience || '',
        qualification: job.qualification || '',
        description: job.description,
        requirements: job.requirements || '',
        salary: job.salary || '',
        salaryMin: job.salaryMin,
        salaryMax: job.salaryMax,
        status: job.status,
        skills: skillsFormatted,
        applicantsCount: jobApps.length,
        createdAt: job.createdAt
      }
    });
  } catch (error) {
    console.error('Get Job By Id Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to fetch job details',
      error: error.message
    });
  }
};

/**
 * @desc Create a new job posting linked to recruiter and company
 * @route POST /api/recruiter/jobs
 */
const createJob = async (req, res) => {
  try {
    const recruiterId = req.user._id ? req.user._id.toString() : req.user.id;
    const {
      title,
      company,
      companyId: requestedCompanyId,
      location,
      jobType = 'full-time',
      experienceLevel = 'entry',
      experience = '',
      qualification = '',
      description,
      requirements = '',
      salary = '',
      salaryMin,
      salaryMax,
      status = 'active',
      skills = []
    } = req.body;

    if (!title || !description || !location) {
      return res.status(400).json({
        status: 'fail',
        message: 'Title, description, and location are required'
      });
    }

    const recruiterCompanies = await getRecruiterCompanies(recruiterId);
    let companyDoc = null;

    if (requestedCompanyId) {
      companyDoc = recruiterCompanies.find(
        (c) => (c._id || c.id).toString() === String(requestedCompanyId)
      );
      if (!companyDoc && req.user.role !== 'admin') {
        return res.status(403).json({
          status: 'fail',
          message: 'Forbidden: Selected company does not belong to your recruiter account'
        });
      }
    }

    const trimmedRequestedCompany = company ? String(company).trim() : '';
    if (!companyDoc && trimmedRequestedCompany) {
      companyDoc = recruiterCompanies.find(
        (c) => (c.name || '').trim().toLowerCase() === trimmedRequestedCompany.toLowerCase()
      );
      if (!companyDoc) {
        const isFirstCompany = recruiterCompanies.length === 0;
        if (isMongoConnected()) {
          await ensureMongoCompanyIndexCompatible();
          companyDoc = await Company.create({
            recruiterId,
            isPrimary: isFirstCompany,
            name: trimmedRequestedCompany,
            location: String(location || '').trim()
          });
          if (isFirstCompany) {
            await User.findByIdAndUpdate(recruiterId, {
              companyName: trimmedRequestedCompany,
              companyId: companyDoc._id
            });
          }
        } else {
          const generatedCompanyId = new mongoose.Types.ObjectId().toString();
          companyDoc = localStore.insertOne('companies', {
            _id: generatedCompanyId,
            id: generatedCompanyId,
            recruiterId,
            isPrimary: isFirstCompany,
            name: trimmedRequestedCompany,
            logo: null,
            description: '',
            website: '',
            size: '',
            industry: '',
            location: String(location || '').trim()
          });
          if (isFirstCompany) {
            localStore.updateOne('users', (u) => localStore.getId(u) === recruiterId, {
              companyName: trimmedRequestedCompany,
              companyId: generatedCompanyId
            });
          }
        }
      }
    }

    if (!companyDoc) {
      companyDoc = await getOrFindRecruiterCompany(recruiterId);
    }

    const companyName = companyDoc?.name || trimmedRequestedCompany || req.user.companyName || '';

    if (!companyName) {
      return res.status(400).json({
        status: 'fail',
        message: 'Please set up your Company Profile (company name) before posting a job.'
      });
    }

    const companyId = (companyDoc._id || companyDoc.id).toString();

    const formattedSkills = (Array.isArray(skills) ? skills : []).map((s) => {
      if (typeof s === 'string') {
        return { name: s.trim(), isRequired: true, importanceWeight: 1.0 };
      }
      return {
        name: s.name ? s.name.trim() : 'Skill',
        isRequired: s.isRequired !== false,
        importanceWeight: s.importanceWeight || 1.0
      };
    });

    const combinedRequirements = [qualification, requirements]
      .map((v) => String(v || '').trim())
      .filter(Boolean)
      .join(' | ');

    let savedJob;

    if (isMongoConnected()) {
      savedJob = await Job.create({
        recruiterId,
        companyId,
        title: title.trim(),
        company: companyName,
        location: location.trim(),
        jobType,
        experienceLevel,
        experience: String(experience || '').trim(),
        qualification: String(qualification || '').trim(),
        description: description.trim(),
        requirements: combinedRequirements || String(requirements || '').trim(),
        salary: String(salary || '').trim(),
        salaryMin: salaryMin ? Number(salaryMin) : null,
        salaryMax: salaryMax ? Number(salaryMax) : null,
        status,
        skills: formattedSkills
      });
    } else {
      const generatedId = new mongoose.Types.ObjectId().toString();
      savedJob = localStore.insertOne('jobs', {
        _id: generatedId,
        id: generatedId,
        recruiterId,
        companyId,
        title: title.trim(),
        company: companyName,
        location: location.trim(),
        jobType,
        experienceLevel,
        experience: String(experience || '').trim(),
        qualification: String(qualification || '').trim(),
        description: description.trim(),
        requirements: combinedRequirements || String(requirements || '').trim(),
        salary: String(salary || '').trim(),
        salaryMin: salaryMin ? Number(salaryMin) : null,
        salaryMax: salaryMax ? Number(salaryMax) : null,
        status,
        skills: formattedSkills
      });
    }

    return res.status(201).json({
      status: 'success',
      message: 'Job posting created successfully',
      job: {
        id: (savedJob._id || savedJob.id).toString(),
        recruiterId,
        companyId,
        title: savedJob.title,
        company: savedJob.company,
        companyLogo: companyDoc.logo || null,
        location: savedJob.location,
        jobType: savedJob.jobType,
        experienceLevel: savedJob.experienceLevel,
        experience: savedJob.experience || '',
        qualification: savedJob.qualification || '',
        description: savedJob.description,
        requirements: savedJob.requirements,
        salary: savedJob.salary || '',
        salaryMin: savedJob.salaryMin,
        salaryMax: savedJob.salaryMax,
        status: savedJob.status,
        skills: savedJob.skills,
        applicantsCount: 0,
        createdAt: savedJob.createdAt
      }
    });
  } catch (error) {
    console.error('Create Job Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to create job posting',
      error: error.message
    });
  }
};

/**
 * @desc Update an existing job posting (with ownership verification)
 * @route PUT /api/recruiter/jobs/:id
 */
const updateJob = async (req, res) => {
  try {
    const { id } = req.params;
    const recruiterId = req.user._id ? req.user._id.toString() : req.user.id;
    const updates = { ...req.body };

    delete updates.recruiterId;
    delete updates._id;
    delete updates.id;

    if (updates.skills && Array.isArray(updates.skills)) {
      updates.skills = updates.skills.map((s) => {
        if (typeof s === 'string') {
          return { name: s.trim(), isRequired: true, importanceWeight: 1.0 };
        }
        return {
          name: s.name ? s.name.trim() : 'Skill',
          isRequired: s.isRequired !== false,
          importanceWeight: s.importanceWeight || 1.0
        };
      });
    }
    if (updates.salaryMin !== undefined) {
      updates.salaryMin = updates.salaryMin ? Number(updates.salaryMin) : null;
    }
    if (updates.salaryMax !== undefined) {
      updates.salaryMax = updates.salaryMax ? Number(updates.salaryMax) : null;
    }

    let existingJob = null;
    let updatedJob = null;

    if (isMongoConnected()) {
      if (mongoose.Types.ObjectId.isValid(id)) {
        existingJob = await Job.findById(id);
      }
      if (!existingJob) {
        return res.status(404).json({ status: 'fail', message: 'Job posting not found' });
      }
      if (!checkJobOwnership(existingJob, recruiterId, req.user.role)) {
        return res.status(403).json({
          status: 'fail',
          message: 'Forbidden: You are not authorized to edit this job posting'
        });
      }
      updatedJob = await Job.findByIdAndUpdate(
        id,
        { $set: updates },
        { new: true, runValidators: true }
      );
    } else {
      existingJob = localStore.findOne('jobs', (j) => localStore.getId(j) === String(id));
      if (!existingJob) {
        return res.status(404).json({ status: 'fail', message: 'Job posting not found' });
      }
      if (!checkJobOwnership(existingJob, recruiterId, req.user.role)) {
        return res.status(403).json({
          status: 'fail',
          message: 'Forbidden: You are not authorized to edit this job posting'
        });
      }
      updatedJob = localStore.updateOne('jobs', (j) => localStore.getId(j) === String(id), updates);
    }

    return res.status(200).json({
      status: 'success',
      message: 'Job posting updated successfully',
      job: {
        id: (updatedJob._id || updatedJob.id).toString(),
        recruiterId: String(updatedJob.recruiterId),
        companyId: updatedJob.companyId ? String(updatedJob.companyId) : null,
        title: updatedJob.title,
        company: updatedJob.company,
        location: updatedJob.location,
        jobType: updatedJob.jobType,
        experienceLevel: updatedJob.experienceLevel,
        experience: updatedJob.experience || '',
        qualification: updatedJob.qualification || '',
        description: updatedJob.description,
        requirements: updatedJob.requirements,
        salary: updatedJob.salary || '',
        salaryMin: updatedJob.salaryMin,
        salaryMax: updatedJob.salaryMax,
        status: updatedJob.status,
        skills: updatedJob.skills,
        createdAt: updatedJob.createdAt
      }
    });
  } catch (error) {
    console.error('Update Job Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to update job posting',
      error: error.message
    });
  }
};

/**
 * @desc Delete a job posting and its associated applications (with ownership verification)
 * @route DELETE /api/recruiter/jobs/:id
 */
const deleteJob = async (req, res) => {
  try {
    const { id } = req.params;
    const recruiterId = req.user._id ? req.user._id.toString() : req.user.id;

    if (isMongoConnected()) {
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(404).json({ status: 'fail', message: 'Job posting not found' });
      }
      const existingJob = await Job.findById(id);
      if (!existingJob) {
        return res.status(404).json({ status: 'fail', message: 'Job posting not found' });
      }
      if (!checkJobOwnership(existingJob, recruiterId, req.user.role)) {
        return res.status(403).json({
          status: 'fail',
          message: 'Forbidden: You are not authorized to delete this job posting'
        });
      }
      await Job.findByIdAndDelete(id);
      await Application.deleteMany({ jobId: id });
    } else {
      const existingJob = localStore.findOne('jobs', (j) => localStore.getId(j) === String(id));
      if (!existingJob) {
        return res.status(404).json({ status: 'fail', message: 'Job posting not found' });
      }
      if (!checkJobOwnership(existingJob, recruiterId, req.user.role)) {
        return res.status(403).json({
          status: 'fail',
          message: 'Forbidden: You are not authorized to delete this job posting'
        });
      }
      localStore.deleteOne('jobs', (j) => localStore.getId(j) === String(id));
      localStore.deleteMany('applications', (app) => String(app.jobId) === String(id));
    }

    return res.status(200).json({
      status: 'success',
      message: 'Job posting and associated applications removed successfully'
    });
  } catch (error) {
    console.error('Delete Job Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to delete job posting',
      error: error.message
    });
  }
};

/**
 * @desc Get all applicants for recruiter's own jobs ("Received Applications")
 * @route GET /api/recruiter/applicants
 */
const getApplicants = async (req, res, overrides = {}) => {
  try {
    const recruiterId = req.user._id ? req.user._id.toString() : req.user.id;
    const safeOverrides =
      overrides && typeof overrides === 'object' && typeof overrides !== 'function'
        ? overrides
        : {};
    const queryParams = { ...(req.query || {}), ...safeOverrides };
    const { jobId, companyId, company: companyFilterParam, status, search } = queryParams;

    const recruiterCompanies = await getRecruiterCompanies(recruiterId);
    const companyById = new Map(recruiterCompanies.map((c) => [(c._id || c.id).toString(), c]));

    let targetCompanyDoc = null;
    if (companyId && companyId !== 'all') {
      if (isMongoConnected()) {
        if (!mongoose.Types.ObjectId.isValid(companyId)) {
          return res.status(404).json({ status: 'fail', message: 'Company not found' });
        }
        targetCompanyDoc = await Company.findById(companyId);
      } else {
        targetCompanyDoc = localStore.findOne('companies', (c) => localStore.getId(c) === String(companyId));
      }
      if (!targetCompanyDoc) {
        return res.status(404).json({ status: 'fail', message: 'Company not found' });
      }
      const compOwner = targetCompanyDoc.recruiterId?._id
        ? targetCompanyDoc.recruiterId._id.toString()
        : String(targetCompanyDoc.recruiterId || '');
      if (req.user.role !== 'admin' && compOwner !== recruiterId) {
        return res.status(403).json({
          status: 'fail',
          message: 'Forbidden: You can only view applications for your own companies'
        });
      }
    }

    let jobs = [];
    let applications = [];

    if (isMongoConnected()) {
      jobs = await Job.find({ recruiterId });
      const ownedJobIds = new Set(jobs.map((j) => j._id.toString()));

      if (jobId) {
        if (!mongoose.Types.ObjectId.isValid(jobId)) {
          return res.status(404).json({ status: 'fail', message: 'Job posting not found' });
        }
        const targetJob = await Job.findById(jobId);
        if (!targetJob) {
          return res.status(404).json({ status: 'fail', message: 'Job posting not found' });
        }
        if (req.user.role !== 'admin' && !ownedJobIds.has(jobId.toString())) {
          return res.status(403).json({
            status: 'fail',
            message: 'Forbidden: You can only view applications for your own jobs'
          });
        }
      }

      const query = jobId
        ? { jobId, ...(req.user.role !== 'admin' ? { recruiterId } : {}) }
        : {
            $or: [
              { recruiterId },
              ...(jobs.length ? [{ jobId: { $in: jobs.map((j) => j._id) } }] : [])
            ]
          };

      if (status && status !== 'all') {
        const lower = status.toLowerCase();
        if (lower === 'pending') {
          query.status = { $in: ['pending', 'applied', 'under_review'] };
        } else if (lower === 'selected') {
          query.status = { $in: ['selected', 'hired'] };
        } else {
          query.status = lower;
        }
      }

      applications = await Application.find(query)
        .populate('jobId')
        .populate('candidateId', 'name email phone headline bio')
        .populate('resumeId', 'fileName fileType parsedData extractedText')
        .sort({ createdAt: -1 });
    } else {
      jobs = localStore.findAll('jobs', (j) => String(j.recruiterId) === recruiterId);
      const ownedJobIds = new Set(jobs.map((j) => localStore.getId(j)));

      if (jobId) {
        const targetJob = localStore.findOne('jobs', (j) => localStore.getId(j) === String(jobId));
        if (!targetJob) {
          return res.status(404).json({ status: 'fail', message: 'Job posting not found' });
        }
        if (req.user.role !== 'admin' && !ownedJobIds.has(String(jobId))) {
          return res.status(403).json({
            status: 'fail',
            message: 'Forbidden: You can only view applications for your own jobs'
          });
        }
      }

      applications = localStore
        .findAll(
          'applications',
          (app) => String(app.recruiterId || '') === recruiterId || ownedJobIds.has(String(app.jobId || ''))
        )
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

      if (jobId) {
        applications = applications.filter((app) => String(app.jobId) === String(jobId));
      }

      if (status && status !== 'all') {
        const lower = status.toLowerCase();
        applications = applications.filter((app) => {
          if (lower === 'pending') {
            return ['pending', 'applied', 'under_review'].includes(app.status);
          }
          if (lower === 'selected') {
            return app.status === 'selected' || app.status === 'hired';
          }
          return app.status === lower;
        });
      }
    }

    const localUsers = isMongoConnected() ? [] : localStore.findAll('users');
    const localResumes = isMongoConnected() ? [] : localStore.findAll('resumes');

    let formattedApplicants = applications.map((app) => {
      let candidate = {};
      let job = {};
      let resume = {};

      if (isMongoConnected()) {
        candidate = app.candidateId || {};
        job = app.jobId || {};
        resume = app.resumeId || {};
      } else {
        candidate = localUsers.find((u) => localStore.getId(u) === String(app.candidateId)) || {};
        job = jobs.find((j) => localStore.getId(j) === String(app.jobId)) || {};
        resume = localResumes.find((r) => localStore.getId(r) === String(app.resumeId)) || {};
      }

      const appId = (app._id || app.id).toString();
      const resolvedCompanyId = app.companyId?._id
        ? app.companyId._id.toString()
        : (app.companyId ? String(app.companyId) : (job.companyId ? String(job.companyId._id || job.companyId) : ''));
      const compDoc = resolvedCompanyId ? companyById.get(resolvedCompanyId) : null;
      const resolvedCompanyName = compDoc?.name || job.company || '';

      const candidateSkills = Array.isArray(resume.parsedData?.skills)
        ? resume.parsedData.skills
        : (candidate.skills || []);
      const candidateEducation = Array.isArray(resume.parsedData?.education)
        ? resume.parsedData.education
        : [];
      const candidateExperience = Array.isArray(resume.parsedData?.experience)
        ? resume.parsedData.experience
        : resume.parsedData?.experience
        ? [String(resume.parsedData.experience)]
        : [];

      const matchAnalysis = matchResumeWithJob(candidateSkills, job, {
        extractedText: resume.extractedText || '',
        experience: resume.parsedData?.experience ?? null
      });
      const matchScore = app.matchScore ?? matchAnalysis.matchScore;
      const skillMatchPercentage = app.skillMatchPercentage ?? matchAnalysis.skillMatchPercentage;
      const matchBreakdown = app.matchBreakdown || matchAnalysis.matchBreakdown;

      return {
        id: appId,
        applicationId: appId,
        jobId: (job._id || job.id || app.jobId).toString(),
        jobTitle: job.title || 'Open Position',
        companyId: resolvedCompanyId || null,
        company: resolvedCompanyName,
        companyLogo: compDoc?.logo || null,
        candidateId: (candidate._id || candidate.id || app.candidateId).toString(),
        candidateName: candidate.name || 'Candidate',
        candidateEmail: candidate.email || '',
        candidatePhone: candidate.phone || 'N/A',
        candidateHeadline: candidate.headline || '',
        resumeId: resume._id || resume.id || app.resumeId || null,
        resumeFileName: resume.fileName || 'resume.pdf',
        resumeDownloadUrl: `/api/recruiter/applications/${appId}/resume`,
        candidateSkills,
        resumeSkills: candidateSkills,
        candidateEducation,
        candidateExperience,
        matchScore,
        matchRating: matchBreakdown?.rating || matchAnalysis.matchRating,
        skillMatchPercentage,
        matchedSkills: (app.matchedSkills && app.matchedSkills.length > 0) ? app.matchedSkills : matchAnalysis.matchedSkills,
        missingSkills: (app.missingSkills && app.missingSkills.length > 0) ? app.missingSkills : matchAnalysis.missingSkills,
        matchBreakdown,
        status: app.status || 'pending',
        statusLabel: formatStatusLabel(app.status || 'pending'),
        recruiterNotes: app.recruiterNotes || '',
        appliedAt: app.createdAt
      };
    });

    if (targetCompanyDoc) {
      const targetCid = (targetCompanyDoc._id || targetCompanyDoc.id).toString();
      const targetNameLower = (targetCompanyDoc.name || '').trim().toLowerCase();
      formattedApplicants = formattedApplicants.filter(
        (a) =>
          String(a.companyId || '') === targetCid ||
          (targetNameLower && (a.company || '').trim().toLowerCase() === targetNameLower)
      );
    }

    if (companyFilterParam && companyFilterParam !== 'all') {
      const cf = companyFilterParam.trim().toLowerCase();
      formattedApplicants = formattedApplicants.filter(
        (a) => (a.company || '').toLowerCase().includes(cf)
      );
    }

    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      formattedApplicants = formattedApplicants.filter(
        (a) =>
          a.candidateName.toLowerCase().includes(q) ||
          a.candidateEmail.toLowerCase().includes(q) ||
          a.jobTitle.toLowerCase().includes(q) ||
          a.company.toLowerCase().includes(q) ||
          a.candidateSkills.some((s) => s.toLowerCase().includes(q)) ||
          a.matchedSkills.some((s) => s.toLowerCase().includes(q))
      );
    }

    formattedApplicants.sort((a, b) => b.matchScore - a.matchScore);

    return res.status(200).json({
      status: 'success',
      totalApplicants: formattedApplicants.length,
      applicants: formattedApplicants
    });
  } catch (error) {
    console.error('Get Applicants Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to retrieve applicants',
      error: error.message
    });
  }
};

/**
 * @desc Get applicants for a specific job
 * @route GET /api/recruiter/jobs/:jobId/applicants
 */
const getJobApplicants = async (req, res) => {
  return getApplicants(req, res, { jobId: req.params.jobId });
};

/**
 * @desc Get detailed applicant profile and resume information (with ownership verification)
 * @route GET /api/recruiter/applicants/:applicationId
 */
const getApplicationDetail = async (req, res) => {
  try {
    const { applicationId } = req.params;
    const recruiterId = req.user._id ? req.user._id.toString() : req.user.id;
    let application = null;
    let candidate = null;
    let job = null;
    let resume = null;

    if (isMongoConnected()) {
      if (mongoose.Types.ObjectId.isValid(applicationId)) {
        application = await Application.findById(applicationId)
          .populate('jobId')
          .populate('candidateId', '-password')
          .populate('resumeId');
      }
      if (application) {
        candidate = application.candidateId;
        job = application.jobId;
        resume = application.resumeId;
      }
    } else {
      application = localStore.findOne(
        'applications',
        (a) => localStore.getId(a) === String(applicationId)
      );
      if (application) {
        candidate = localStore.findOne('users', (u) => localStore.getId(u) === String(application.candidateId)) || {};
        job = localStore.findOne('jobs', (j) => localStore.getId(j) === String(application.jobId)) || {};
        resume = localStore.findOne('resumes', (r) => localStore.getId(r) === String(application.resumeId)) || {};
      }
    }

    if (!application) {
      return res.status(404).json({
        status: 'fail',
        message: 'Application record not found'
      });
    }

    const authorized = await checkApplicationOwnership(application, recruiterId, req.user.role);
    if (!authorized) {
      return res.status(403).json({
        status: 'fail',
        message: 'Forbidden: You are not authorized to view this application'
      });
    }

    const candidateSkills = Array.isArray(resume?.parsedData?.skills)
      ? resume.parsedData.skills
      : (candidate?.skills || []);
    const candidateEducation = Array.isArray(resume?.parsedData?.education)
      ? resume.parsedData.education
      : [];
    const candidateExperience = Array.isArray(resume?.parsedData?.experience)
      ? resume.parsedData.experience
      : resume?.parsedData?.experience
      ? [String(resume.parsedData.experience)]
      : [];

    const matchAnalysis = matchResumeWithJob(candidateSkills, job || {}, {
      extractedText: resume?.extractedText || '',
      experience: resume?.parsedData?.experience ?? null
    });
    const matchBreakdown = application.matchBreakdown || matchAnalysis.matchBreakdown;
    const appId = (application._id || application.id).toString();

    return res.status(200).json({
      status: 'success',
      application: {
        id: appId,
        status: application.status || 'pending',
        statusLabel: formatStatusLabel(application.status || 'pending'),
        recruiterNotes: application.recruiterNotes || '',
        matchScore: application.matchScore ?? matchAnalysis.matchScore,
        matchRating: matchBreakdown?.rating || matchAnalysis.matchRating,
        skillMatchPercentage: application.skillMatchPercentage ?? matchAnalysis.skillMatchPercentage,
        matchedSkills: (application.matchedSkills && application.matchedSkills.length > 0)
          ? application.matchedSkills
          : matchAnalysis.matchedSkills,
        missingSkills: (application.missingSkills && application.missingSkills.length > 0)
          ? application.missingSkills
          : matchAnalysis.missingSkills,
        matchBreakdown,
        recommendations: matchAnalysis.recommendations,
        appliedAt: application.createdAt,
        job: {
          id: (job?._id || job?.id || '').toString(),
          title: job?.title || 'Job Title',
          company: job?.company || '',
          location: job?.location || '',
          requiredSkills: (job?.skills || []).map((s) => (typeof s === 'string' ? s : s.name))
        },
        candidate: {
          id: (candidate?._id || candidate?.id || '').toString(),
          name: candidate?.name || 'Applicant',
          email: candidate?.email || '',
          phone: candidate?.phone || '',
          bio: candidate?.bio || '',
          headline: candidate?.headline || ''
        },
        resume: {
          id: resume?._id || resume?.id || application.resumeId || null,
          fileName: resume?.fileName || 'resume.pdf',
          fileType: resume?.fileType || 'application/pdf',
          downloadUrl: `/api/recruiter/applications/${appId}/resume`,
          skills: candidateSkills,
          education: candidateEducation,
          experience: candidateExperience
        }
      }
    });
  } catch (error) {
    console.error('Get Application Detail Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to retrieve application details',
      error: error.message
    });
  }
};

/**
 * @desc Securely download/view an applicant's resume (restricted to the job's recruiter)
 * @route GET /api/recruiter/applications/:applicationId/resume
 */
const downloadApplicantResume = async (req, res) => {
  try {
    const { applicationId } = req.params;
    const recruiterId = req.user._id ? req.user._id.toString() : req.user.id;

    let application = null;
    let resume = null;

    if (isMongoConnected()) {
      if (!mongoose.Types.ObjectId.isValid(applicationId)) {
        return res.status(404).json({ status: 'fail', message: 'Application not found' });
      }
      application = await Application.findById(applicationId)
        .populate('jobId')
        .populate('resumeId');
      if (application) resume = application.resumeId;
    } else {
      application = localStore.findOne(
        'applications',
        (a) => localStore.getId(a) === String(applicationId)
      );
      if (application) {
        resume = localStore.findOne('resumes', (r) => localStore.getId(r) === String(application.resumeId));
      }
    }

    if (!application) {
      return res.status(404).json({ status: 'fail', message: 'Application not found' });
    }

    const authorized = await checkApplicationOwnership(application, recruiterId, req.user.role);
    if (!authorized) {
      return res.status(403).json({
        status: 'fail',
        message: 'Forbidden: You are not authorized to access this applicant resume'
      });
    }

    if (!resume) {
      return res.status(404).json({ status: 'fail', message: 'Resume file not found' });
    }

    const resolvedPath = resume.filePath ? path.resolve(resume.filePath) : '';
    const hasDiskFile = Boolean(resolvedPath && resolvedPath.startsWith(UPLOAD_DIR) && fs.existsSync(resolvedPath));

    res.setHeader('Content-Type', resume.fileType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(resume.fileName || 'resume.pdf')}"`);

    if (hasDiskFile) {
      return res.sendFile(resolvedPath);
    }

    let fallbackBase64 = resume.fileContentBase64 || null;
    if (!fallbackBase64 && isMongoConnected() && resume._id) {
      const fullDoc = await Resume.findById(resume._id).select('+fileContentBase64');
      fallbackBase64 = fullDoc?.fileContentBase64 || null;
    }

    if (fallbackBase64) {
      return res.send(Buffer.from(fallbackBase64, 'base64'));
    }

    return res.status(404).json({ status: 'fail', message: 'Resume file not found on server' });
  } catch (error) {
    console.error('Download Applicant Resume Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to retrieve applicant resume',
      error: error.message
    });
  }
};

/**
 * @desc Shortlist or reject a candidate (strictly verified against job's recruiter)
 * @route PUT /api/recruiter/applications/:applicationId/status
 * @route PATCH /api/recruiter/applications/:applicationId/status
 */
const updateApplicationStatus = async (req, res) => {
  try {
    const { applicationId } = req.params;
    const recruiterId = req.user._id ? req.user._id.toString() : req.user.id;
    const { status, notes } = req.body;

    const validStatuses = ['pending', 'shortlisted', 'rejected', 'applied', 'under_review', 'selected', 'hired'];
    const lowerStatus = (status || '').toLowerCase();
    if (!status || !validStatuses.includes(lowerStatus)) {
      return res.status(400).json({
        status: 'fail',
        message: `Invalid status. Must be one of: [${validStatuses.join(', ')}]`
      });
    }

    const normalizedStatus = lowerStatus;
    let existingApp = null;
    let updatedApp = null;

    if (isMongoConnected()) {
      if (!mongoose.Types.ObjectId.isValid(applicationId)) {
        return res.status(404).json({ status: 'fail', message: 'Application record not found' });
      }
      existingApp = await Application.findById(applicationId).populate('jobId');
      if (!existingApp) {
        return res.status(404).json({ status: 'fail', message: 'Application record not found' });
      }

      const authorized = await checkApplicationOwnership(existingApp, recruiterId, req.user.role);
      if (!authorized) {
        return res.status(403).json({
          status: 'fail',
          message: 'Forbidden: Only the job recruiter can shortlist or reject this application'
        });
      }

      const updateData = { status: normalizedStatus };
      if (notes !== undefined) updateData.recruiterNotes = notes;

      updatedApp = await Application.findByIdAndUpdate(
        applicationId,
        { $set: updateData },
        { new: true }
      )
        .populate('candidateId', 'name email')
        .populate('jobId', 'title company');
    } else {
      existingApp = localStore.findOne(
        'applications',
        (a) => localStore.getId(a) === String(applicationId)
      );
      if (!existingApp) {
        return res.status(404).json({
          status: 'fail',
          message: 'Application record not found'
        });
      }

      const authorized = await checkApplicationOwnership(existingApp, recruiterId, req.user.role);
      if (!authorized) {
        return res.status(403).json({
          status: 'fail',
          message: 'Forbidden: Only the job recruiter can shortlist or reject this application'
        });
      }

      updatedApp = localStore.updateOne(
        'applications',
        (a) => localStore.getId(a) === String(applicationId),
        {
          status: normalizedStatus,
          ...(notes !== undefined ? { recruiterNotes: notes } : {})
        }
      );
    }

    return res.status(200).json({
      status: 'success',
      message: `Candidate status updated to '${formatStatusLabel(updatedApp.status)}' successfully`,
      application: {
        id: (updatedApp._id || updatedApp.id).toString(),
        status: updatedApp.status,
        statusLabel: formatStatusLabel(updatedApp.status),
        recruiterNotes: updatedApp.recruiterNotes,
        updatedAt: updatedApp.updatedAt || new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Update Application Status Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to update candidate application status',
      error: error.message
    });
  }
};

/**
 * @desc List all companies managed by the recruiter with job & applicant counts
 * @route GET /api/recruiter/companies
 */
const getCompanies = async (req, res) => {
  try {
    const recruiterId = req.user._id ? req.user._id.toString() : req.user.id;
    const companies = await getRecruiterCompanies(recruiterId);

    let jobs = [];
    let applications = [];

    if (isMongoConnected()) {
      jobs = await Job.find({ recruiterId });
      const jobIds = jobs.map((j) => j._id);
      applications = await Application.find({
        $or: [{ recruiterId }, ...(jobIds.length ? [{ jobId: { $in: jobIds } }] : [])]
      });
    } else {
      jobs = localStore.findAll('jobs', (j) => String(j.recruiterId) === recruiterId);
      const ownedJobIds = new Set(jobs.map((j) => localStore.getId(j)));
      applications = localStore.findAll(
        'applications',
        (a) => String(a.recruiterId || '') === recruiterId || ownedJobIds.has(String(a.jobId || ''))
      );
    }

    const formatted = companies.map((c) => {
      const cid = (c._id || c.id).toString();
      const compJobs = jobs.filter((j) => {
        const jCid = j.companyId?._id ? j.companyId._id.toString() : String(j.companyId || '');
        if (jCid) return jCid === cid;
        return (j.company || '').trim().toLowerCase() === (c.name || '').trim().toLowerCase();
      });
      const compJobIds = new Set(compJobs.map((j) => (j._id || j.id).toString()));
      const compApps = applications.filter((a) => {
        const aCid = a.companyId?._id ? a.companyId._id.toString() : String(a.companyId || '');
        const aJid = a.jobId?._id ? a.jobId._id.toString() : String(a.jobId || '');
        return aCid === cid || compJobIds.has(aJid);
      });

      return {
        id: cid,
        recruiterId: String(c.recruiterId),
        name: c.name,
        logo: c.logo || null,
        description: c.description || '',
        website: c.website || '',
        size: c.size || '',
        industry: c.industry || '',
        location: c.location || '',
        isPrimary: Boolean(c.isPrimary),
        jobsCount: compJobs.length,
        activeJobsCount: compJobs.filter((j) => (j.status || 'active') === 'active').length,
        applicantsCount: compApps.length,
        pendingCount: compApps.filter((a) => ['pending', 'applied', 'under_review'].includes(a.status)).length,
        shortlistedCount: compApps.filter((a) => a.status === 'shortlisted').length,
        createdAt: c.createdAt
      };
    });

    return res.status(200).json({
      status: 'success',
      totalCompanies: formatted.length,
      companies: formatted
    });
  } catch (error) {
    console.error('Get Companies Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to retrieve recruiter companies',
      error: error.message
    });
  }
};

/**
 * @desc Add a new company for the recruiter (and optionally create an active job opening)
 * @route POST /api/recruiter/companies
 */
const createCompany = async (req, res) => {
  try {
    const recruiterId = req.user._id ? req.user._id.toString() : req.user.id;
    const {
      name,
      companyName,
      description = '',
      companyDescription,
      website = '',
      companyWebsite,
      size = '',
      companySize,
      industry = '',
      location = '',
      logo = null,
      companyLogo,
      createDefaultJob = true,
      jobTitle,
      jobLocation,
      jobType = 'full-time',
      experienceLevel = 'entry',
      experience = '0-3 years',
      qualification = '',
      jobDescription,
      requirements = '',
      skills = [],
      salaryMin = null,
      salaryMax = null
    } = req.body || {};

    const resolvedName = String(companyName || name || '').trim();
    if (!resolvedName || resolvedName.length < 2) {
      return res.status(400).json({
        status: 'fail',
        message: 'Company name is required and must be at least 2 characters.'
      });
    }

    const existingCompanies = await getRecruiterCompanies(recruiterId);
    const duplicate = existingCompanies.find(
      (c) => (c.name || '').trim().toLowerCase() === resolvedName.toLowerCase()
    );
    if (duplicate) {
      return res.status(400).json({
        status: 'fail',
        message: `Company "${resolvedName}" already exists in your companies list.`
      });
    }

    const resolvedDesc = String(companyDescription ?? description ?? '').trim();
    const resolvedWebsite = String(companyWebsite ?? website ?? '').trim();
    const resolvedSize = String(companySize ?? size ?? '').trim();
    const resolvedLogo = companyLogo ?? logo ?? null;
    const isFirst = existingCompanies.length === 0;

    let savedCompany;
    if (isMongoConnected()) {
      await ensureMongoCompanyIndexCompatible();
      savedCompany = await Company.create({
        recruiterId,
        isPrimary: isFirst,
        name: resolvedName,
        logo: resolvedLogo,
        description: resolvedDesc,
        website: resolvedWebsite,
        size: resolvedSize,
        industry: String(industry || '').trim(),
        location: String(location || '').trim()
      });
      if (isFirst) {
        await User.findByIdAndUpdate(recruiterId, {
          companyName: resolvedName,
          companyId: savedCompany._id
        });
      }
    } else {
      const generatedId = new mongoose.Types.ObjectId().toString();
      savedCompany = localStore.insertOne('companies', {
        _id: generatedId,
        id: generatedId,
        recruiterId,
        isPrimary: isFirst,
        name: resolvedName,
        logo: resolvedLogo,
        description: resolvedDesc,
        website: resolvedWebsite,
        size: resolvedSize,
        industry: String(industry || '').trim(),
        location: String(location || '').trim()
      });
      if (isFirst) {
        localStore.updateOne('users', (u) => localStore.getId(u) === recruiterId, {
          companyName: resolvedName,
          companyId: generatedId
        });
      }
    }

    let createdJob = null;
    if (createDefaultJob !== false) {
      createdJob = await createDefaultJobForCompany({
        recruiterId,
        companyDoc: savedCompany,
        jobTitle,
        jobLocation,
        jobType,
        experienceLevel,
        experience,
        qualification,
        jobDescription,
        requirements,
        skills,
        salaryMin,
        salaryMax
      });
    }

    const cid = (savedCompany._id || savedCompany.id).toString();
    return res.status(201).json({
      status: 'success',
      message: `Company "${savedCompany.name}" added successfully!`,
      company: {
        id: cid,
        recruiterId,
        name: savedCompany.name,
        logo: savedCompany.logo || null,
        description: savedCompany.description || '',
        website: savedCompany.website || '',
        size: savedCompany.size || '',
        industry: savedCompany.industry || '',
        location: savedCompany.location || '',
        isPrimary: Boolean(savedCompany.isPrimary),
        jobsCount: createdJob ? 1 : 0,
        activeJobsCount: createdJob ? 1 : 0,
        applicantsCount: 0,
        createdAt: savedCompany.createdAt
      },
      createdJob: createdJob
        ? {
            id: (createdJob._id || createdJob.id).toString(),
            title: createdJob.title,
            company: createdJob.company,
            companyId: cid,
            location: createdJob.location,
            status: createdJob.status
          }
        : null
    });
  } catch (error) {
    console.error('Create Company Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to add company',
      error: error.message
    });
  }
};

/**
 * @desc Update a specific company managed by the recruiter
 * @route PUT /api/recruiter/companies/:companyId
 */
const updateCompany = async (req, res) => {
  try {
    const recruiterId = req.user._id ? req.user._id.toString() : req.user.id;
    const { companyId } = req.params;
    const {
      name,
      companyName,
      description,
      companyDescription,
      website,
      companyWebsite,
      size,
      companySize,
      industry,
      location,
      logo,
      companyLogo
    } = req.body || {};

    let existing = null;
    if (isMongoConnected()) {
      if (mongoose.Types.ObjectId.isValid(companyId)) {
        existing = await Company.findById(companyId);
      }
    } else {
      existing = localStore.findOne('companies', (c) => localStore.getId(c) === String(companyId));
    }

    if (!existing) {
      return res.status(404).json({ status: 'fail', message: 'Company not found' });
    }
    const ownerId = existing.recruiterId?._id ? existing.recruiterId._id.toString() : String(existing.recruiterId);
    if (req.user.role !== 'admin' && ownerId !== recruiterId) {
      return res.status(403).json({ status: 'fail', message: 'Forbidden: You are not authorized to edit this company' });
    }

    const updates = {};
    const newName = companyName !== undefined ? String(companyName).trim() : (name !== undefined ? String(name).trim() : undefined);
    if (newName) updates.name = newName;
    if (companyDescription !== undefined || description !== undefined) {
      updates.description = String(companyDescription ?? description ?? '').trim();
    }
    if (companyWebsite !== undefined || website !== undefined) {
      updates.website = String(companyWebsite ?? website ?? '').trim();
    }
    if (companySize !== undefined || size !== undefined) {
      updates.size = String(companySize ?? size ?? '').trim();
    }
    if (industry !== undefined) updates.industry = String(industry).trim();
    if (location !== undefined) updates.location = String(location).trim();
    if (companyLogo !== undefined || logo !== undefined) {
      updates.logo = companyLogo ?? logo ?? null;
    }

    let updated;
    if (isMongoConnected()) {
      updated = await Company.findByIdAndUpdate(companyId, { $set: updates }, { new: true, runValidators: true });
      if (updates.name) {
        await Job.updateMany({ recruiterId, companyId }, { $set: { company: updates.name } });
        if (existing.isPrimary) {
          await User.findByIdAndUpdate(recruiterId, { companyName: updates.name });
        }
      }
    } else {
      updated = localStore.updateOne('companies', (c) => localStore.getId(c) === String(companyId), updates);
      if (updates.name) {
        localStore.updateMany(
          'jobs',
          (j) => String(j.recruiterId) === recruiterId && String(j.companyId || '') === String(companyId),
          { company: updates.name }
        );
        if (existing.isPrimary) {
          localStore.updateOne('users', (u) => localStore.getId(u) === recruiterId, { companyName: updates.name });
        }
      }
    }

    return res.status(200).json({
      status: 'success',
      message: 'Company updated successfully',
      company: {
        id: (updated._id || updated.id).toString(),
        name: updated.name,
        logo: updated.logo || null,
        description: updated.description || '',
        website: updated.website || '',
        size: updated.size || '',
        industry: updated.industry || '',
        location: updated.location || '',
        isPrimary: Boolean(updated.isPrimary)
      }
    });
  } catch (error) {
    console.error('Update Company Error:', error);
    return res.status(500).json({ status: 'error', message: 'Failed to update company', error: error.message });
  }
};

/**
 * @desc Delete an added company and its linked jobs/applications (ownership verified)
 * @route DELETE /api/recruiter/companies/:companyId
 */
const deleteCompany = async (req, res) => {
  try {
    const recruiterId = req.user._id ? req.user._id.toString() : req.user.id;
    const { companyId } = req.params;

    let existing = null;
    if (isMongoConnected()) {
      if (mongoose.Types.ObjectId.isValid(companyId)) {
        existing = await Company.findById(companyId);
      }
    } else {
      existing = localStore.findOne('companies', (c) => localStore.getId(c) === String(companyId));
    }

    if (!existing) {
      return res.status(404).json({ status: 'fail', message: 'Company not found' });
    }
    const ownerId = existing.recruiterId?._id ? existing.recruiterId._id.toString() : String(existing.recruiterId);
    if (req.user.role !== 'admin' && ownerId !== recruiterId) {
      return res.status(403).json({ status: 'fail', message: 'Forbidden: You are not authorized to delete this company' });
    }

    if (isMongoConnected()) {
      const compJobs = await Job.find({ recruiterId, companyId });
      const compJobIds = compJobs.map((j) => j._id);
      if (compJobIds.length) {
        await Application.deleteMany({ jobId: { $in: compJobIds } });
        await Job.deleteMany({ _id: { $in: compJobIds } });
      }
      await Company.findByIdAndDelete(companyId);
    } else {
      const compJobs = localStore.findAll(
        'jobs',
        (j) => String(j.recruiterId) === recruiterId && String(j.companyId || '') === String(companyId)
      );
      const compJobIdSet = new Set(compJobs.map((j) => localStore.getId(j)));
      if (compJobIdSet.size > 0) {
        localStore.deleteMany('applications', (a) => compJobIdSet.has(String(a.jobId)));
        localStore.deleteMany('jobs', (j) => compJobIdSet.has(localStore.getId(j)));
      }
      localStore.deleteOne('companies', (c) => localStore.getId(c) === String(companyId));
    }

    return res.status(200).json({
      status: 'success',
      message: `Company "${existing.name}" removed successfully`
    });
  } catch (error) {
    console.error('Delete Company Error:', error);
    return res.status(500).json({ status: 'error', message: 'Failed to delete company', error: error.message });
  }
};

/**
 * @desc Get all applicants who applied to a specific company
 * @route GET /api/recruiter/companies/:companyId/applicants
 */
const getCompanyApplicants = async (req, res) => {
  return getApplicants(req, res, { companyId: req.params.companyId });
};

module.exports = {
  getDashboardOverview,
  getProfile,
  updateProfile,
  uploadCompanyLogo,
  getCompanies,
  createCompany,
  updateCompany,
  deleteCompany,
  getCompanyApplicants,
  getJobs,
  getJobById,
  createJob,
  updateJob,
  deleteJob,
  getApplicants,
  getJobApplicants,
  getApplicationDetail,
  downloadApplicantResume,
  updateApplicationStatus
};
