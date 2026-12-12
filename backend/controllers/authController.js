const crypto = require('crypto');
const mongoose = require('mongoose');
const User = require('../models/User');
const Company = require('../models/Company');
const OtpVerification = require('../models/OtpVerification');
const localStore = require('../utils/localStore');
const { hashPassword, comparePassword, generateToken, JWT_SECRET } = require('../utils/auth');
const { sendRegistrationOtpEmail } = require('../services/emailService');

const isMongoConnected = () => mongoose.connection.readyState === 1;

const parsedExpiry = parseInt(process.env.OTP_EXPIRY_MINUTES, 10);
const OTP_EXPIRY_MINUTES = Number.isFinite(parsedExpiry) && parsedExpiry > 0 ? parsedExpiry : 10;
const OTP_MAX_ATTEMPTS = 5;
const parsedCooldown = parseInt(process.env.OTP_RESEND_COOLDOWN_SECONDS, 10);
const OTP_RESEND_COOLDOWN_SECONDS =
  Number.isFinite(parsedCooldown) && parsedCooldown >= 0 ? parsedCooldown : 30;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const generateSixDigitOtp = () => crypto.randomInt(100000, 1000000).toString();

const hashOtp = (email, otp) =>
  crypto.createHmac('sha256', JWT_SECRET).update(`${email}:${otp}`).digest('hex');

const verifyOtpHash = (email, otp, expectedHash) => {
  const actualHex = hashOtp(email, otp);
  const actualBuf = Buffer.from(actualHex, 'hex');
  const expectedBuf = Buffer.from(String(expectedHash || ''), 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
};

const findUserByEmail = async (normalizedEmail) => {
  if (isMongoConnected()) {
    return await User.findOne({ email: normalizedEmail });
  }
  return localStore.findOne('users', (u) => u.email === normalizedEmail);
};

const findOtpRecord = async (normalizedEmail) => {
  if (isMongoConnected()) {
    return await OtpVerification.findOne({ email: normalizedEmail, purpose: 'register' });
  }
  return localStore.findOne(
    'otpVerifications',
    (item) => item.email === normalizedEmail && item.purpose === 'register'
  );
};

const upsertOtpRecord = async (normalizedEmail, data) => {
  if (isMongoConnected()) {
    return await OtpVerification.findOneAndUpdate(
      { email: normalizedEmail, purpose: 'register' },
      { $set: { ...data, email: normalizedEmail, purpose: 'register' } },
      { upsert: true, returnDocument: 'after' }
    );
  }

  const existing = localStore.findOne(
    'otpVerifications',
    (item) => item.email === normalizedEmail && item.purpose === 'register'
  );

  if (existing) {
    return localStore.updateOne(
      'otpVerifications',
      (item) => item.email === normalizedEmail && item.purpose === 'register',
      data
    );
  }

  const generatedId = new mongoose.Types.ObjectId().toString();
  return localStore.insertOne('otpVerifications', {
    _id: generatedId,
    id: generatedId,
    email: normalizedEmail,
    purpose: 'register',
    ...data
  });
};

const updateOtpRecord = async (normalizedEmail, patch) => {
  if (isMongoConnected()) {
    return await OtpVerification.findOneAndUpdate(
      { email: normalizedEmail, purpose: 'register' },
      { $set: patch },
      { returnDocument: 'after' }
    );
  }
  return localStore.updateOne(
    'otpVerifications',
    (item) => item.email === normalizedEmail && item.purpose === 'register',
    patch
  );
};

const deleteOtpRecord = async (normalizedEmail) => {
  if (isMongoConnected()) {
    await OtpVerification.deleteMany({ email: normalizedEmail, purpose: 'register' });
  } else {
    localStore.deleteMany(
      'otpVerifications',
      (item) => item.email === normalizedEmail && item.purpose === 'register'
    );
  }
};

const getCooldownRemainingSeconds = (lastSentAt) => {
  if (!lastSentAt) return 0;
  const elapsedSeconds = Math.floor((Date.now() - new Date(lastSentAt).getTime()) / 1000);
  return Math.max(0, OTP_RESEND_COOLDOWN_SECONDS - elapsedSeconds);
};

const validateRegistrationPayload = (body) => {
  const {
    name,
    email,
    password,
    role = 'candidate',
    phone,
    companyName,
    companyDescription,
    bio,
    profileImage
  } = body || {};

  if (!name || typeof name !== 'string' || !name.trim()) {
    return { error: 'Name is required and must be a non-empty string' };
  }

  if (!email || typeof email !== 'string' || !email.trim()) {
    return { error: 'Email is required' };
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (!EMAIL_REGEX.test(normalizedEmail)) {
    return { error: 'Please provide a valid email address' };
  }

  if (!password || typeof password !== 'string' || password.length < 6) {
    return { error: 'Password is required and must be at least 6 characters long' };
  }

  const validRoles = ['candidate', 'recruiter'];
  const assignedRole = validRoles.includes(role) ? role : 'candidate';
  const trimmedCompany = companyName ? String(companyName).trim() : null;

  return {
    data: {
      name: name.trim(),
      email: normalizedEmail,
      password,
      role: assignedRole,
      phone: phone ? String(phone).trim() : null,
      companyName: trimmedCompany,
      companyDescription: companyDescription ? String(companyDescription).trim() : null,
      bio: bio ? String(bio).trim() : null,
      profileImage: profileImage || null
    }
  };
};

const createVerifiedUser = async (pendingUser) => {
  const {
    name,
    email,
    passwordHash,
    role,
    phone,
    companyName,
    companyDescription,
    bio,
    profileImage
  } = pendingUser;

  let savedUser;
  let companyId = null;

  if (isMongoConnected()) {
    savedUser = await User.create({
      name,
      email,
      password: passwordHash,
      role,
      phone: phone || null,
      companyName: companyName || null,
      bio: bio || null,
      profileImage: profileImage || null,
      emailVerified: true
    });

    if (role === 'recruiter' && companyName) {
      try {
        await Company.collection.dropIndex('recruiterId_1');
      } catch (idxErr) {
        // Ignore if unique index does not exist
      }
      const company = await Company.create({
        recruiterId: savedUser._id,
        isPrimary: true,
        name: companyName,
        description: companyDescription || bio || ''
      });
      companyId = company._id;
      savedUser.companyId = company._id;
      await savedUser.save();
    }
  } else {
    const generatedId = new mongoose.Types.ObjectId().toString();
    if (role === 'recruiter' && companyName) {
      const generatedCompanyId = new mongoose.Types.ObjectId().toString();
      localStore.insertOne('companies', {
        _id: generatedCompanyId,
        id: generatedCompanyId,
        recruiterId: generatedId,
        name: companyName,
        logo: null,
        description: companyDescription || bio || '',
        website: '',
        size: '',
        industry: '',
        location: ''
      });
      companyId = generatedCompanyId;
    }

    savedUser = localStore.insertOne('users', {
      _id: generatedId,
      id: generatedId,
      name,
      email,
      password: passwordHash,
      role,
      phone: phone || null,
      companyName: companyName || null,
      companyId,
      bio: bio || null,
      profileImage: profileImage || null,
      emailVerified: true
    });
  }

  const userId = savedUser._id ? savedUser._id.toString() : savedUser.id;
  const token = generateToken({
    id: userId,
    email: savedUser.email,
    role: savedUser.role,
    name: savedUser.name,
    companyName: savedUser.companyName || null
  });

  return {
    token,
    user: {
      id: userId,
      name: savedUser.name,
      email: savedUser.email,
      role: savedUser.role,
      phone: savedUser.phone,
      companyName: savedUser.companyName,
      companyId: companyId ? companyId.toString() : null,
      bio: savedUser.bio,
      emailVerified: true,
      createdAt: savedUser.createdAt
    }
  };
};

/**
 * Step 1 of Registration: Validate details and send a 6-digit OTP to the user's Gmail/email.
 * Does NOT create the user account until the OTP is verified.
 * @route POST /api/auth/register/send-otp
 */
const sendRegistrationOtp = async (req, res) => {
  try {
    const { error, data } = validateRegistrationPayload(req.body);
    if (error) {
      return res.status(400).json({
        status: 'fail',
        message: error
      });
    }

    const existingUser = await findUserByEmail(data.email);
    if (existingUser) {
      return res.status(400).json({
        status: 'fail',
        message: 'A user with this email address is already registered'
      });
    }

    const existingOtp = await findOtpRecord(data.email);
    if (existingOtp) {
      const waitSeconds = getCooldownRemainingSeconds(existingOtp.lastSentAt);
      if (waitSeconds > 0) {
        return res.status(429).json({
          status: 'fail',
          code: 'OTP_COOLDOWN',
          retryAfterSeconds: waitSeconds,
          message: `Please wait ${waitSeconds} seconds before requesting another OTP.`
        });
      }
    }

    const otp = generateSixDigitOtp();
    const otpHash = hashOtp(data.email, otp);
    const passwordHash = await hashPassword(data.password);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + OTP_EXPIRY_MINUTES * 60 * 1000);

    await sendRegistrationOtpEmail({
      to: data.email,
      name: data.name,
      role: data.role,
      otp,
      expiresInMinutes: OTP_EXPIRY_MINUTES
    });

    await upsertOtpRecord(data.email, {
      otpHash,
      pendingUser: {
        name: data.name,
        email: data.email,
        passwordHash,
        role: data.role,
        phone: data.phone,
        companyName: data.companyName,
        companyDescription: data.companyDescription,
        bio: data.bio,
        profileImage: data.profileImage
      },
      attempts: 0,
      resendCount: existingOtp ? (existingOtp.resendCount || 0) + 1 : 0,
      lastSentAt: now,
      expiresAt
    });

    return res.status(200).json({
      status: 'success',
      message: `Verification OTP sent to ${data.email}. Please check your Gmail inbox and verify to create your account.`,
      email: data.email,
      expiresInMinutes: OTP_EXPIRY_MINUTES,
      resendCooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS
    });
  } catch (err) {
    console.error('Send Registration OTP Error:', err);
    const statusCode = err.statusCode || 500;
    return res.status(statusCode).json({
      status: statusCode >= 500 ? 'error' : 'fail',
      code: err.code || 'OTP_SEND_ERROR',
      message: err.message || 'Unable to send OTP verification email'
    });
  }
};

/**
 * Resend OTP for an already-initiated pending registration.
 * @route POST /api/auth/register/resend-otp
 */
const resendRegistrationOtp = async (req, res) => {
  try {
    const rawEmail = req.body?.email;
    if (!rawEmail || typeof rawEmail !== 'string' || !EMAIL_REGEX.test(rawEmail.trim().toLowerCase())) {
      return res.status(400).json({
        status: 'fail',
        message: 'Please provide a valid email address'
      });
    }

    const normalizedEmail = rawEmail.trim().toLowerCase();
    const existingUser = await findUserByEmail(normalizedEmail);
    if (existingUser) {
      await deleteOtpRecord(normalizedEmail);
      return res.status(400).json({
        status: 'fail',
        message: 'A user with this email address is already registered'
      });
    }

    const record = await findOtpRecord(normalizedEmail);
    if (!record || !record.pendingUser) {
      return res.status(404).json({
        status: 'fail',
        code: 'OTP_SESSION_NOT_FOUND',
        message: 'No pending registration found for this email. Please fill out the registration form again.'
      });
    }

    const waitSeconds = getCooldownRemainingSeconds(record.lastSentAt);
    if (waitSeconds > 0) {
      return res.status(429).json({
        status: 'fail',
        code: 'OTP_COOLDOWN',
        retryAfterSeconds: waitSeconds,
        message: `Please wait ${waitSeconds} seconds before requesting another OTP.`
      });
    }

    const otp = generateSixDigitOtp();
    const otpHash = hashOtp(normalizedEmail, otp);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + OTP_EXPIRY_MINUTES * 60 * 1000);

    await sendRegistrationOtpEmail({
      to: normalizedEmail,
      name: record.pendingUser.name,
      role: record.pendingUser.role,
      otp,
      expiresInMinutes: OTP_EXPIRY_MINUTES
    });

    await updateOtpRecord(normalizedEmail, {
      otpHash,
      attempts: 0,
      resendCount: (record.resendCount || 0) + 1,
      lastSentAt: now,
      expiresAt
    });

    return res.status(200).json({
      status: 'success',
      message: `A new verification OTP has been sent to ${normalizedEmail}.`,
      email: normalizedEmail,
      expiresInMinutes: OTP_EXPIRY_MINUTES,
      resendCooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS
    });
  } catch (err) {
    console.error('Resend Registration OTP Error:', err);
    const statusCode = err.statusCode || 500;
    return res.status(statusCode).json({
      status: statusCode >= 500 ? 'error' : 'fail',
      code: err.code || 'OTP_RESEND_ERROR',
      message: err.message || 'Unable to resend OTP verification email'
    });
  }
};

/**
 * Step 2 of Registration: Verify the 6-digit Gmail OTP and create the User (+ Company for recruiters).
 * @route POST /api/auth/register/verify-otp
 */
const verifyRegistrationOtp = async (req, res) => {
  try {
    const rawEmail = req.body?.email;
    const rawOtp = req.body?.otp;

    if (!rawEmail || typeof rawEmail !== 'string' || !EMAIL_REGEX.test(rawEmail.trim().toLowerCase())) {
      return res.status(400).json({
        status: 'fail',
        message: 'Please provide a valid email address'
      });
    }

    const otp = String(rawOtp || '').trim();
    if (!/^\d{6}$/.test(otp)) {
      return res.status(400).json({
        status: 'fail',
        message: 'Please enter a valid 6-digit OTP code'
      });
    }

    const normalizedEmail = rawEmail.trim().toLowerCase();
    const existingUser = await findUserByEmail(normalizedEmail);
    if (existingUser) {
      await deleteOtpRecord(normalizedEmail);
      return res.status(400).json({
        status: 'fail',
        message: 'A user with this email address is already registered'
      });
    }

    const record = await findOtpRecord(normalizedEmail);
    if (!record || !record.pendingUser) {
      return res.status(400).json({
        status: 'fail',
        code: 'OTP_NOT_FOUND',
        message: 'No pending OTP found for this email. Please request a verification code first.'
      });
    }

    if (new Date(record.expiresAt).getTime() < Date.now()) {
      await deleteOtpRecord(normalizedEmail);
      return res.status(400).json({
        status: 'fail',
        code: 'OTP_EXPIRED',
        message: 'This OTP has expired. Please request a new verification code.'
      });
    }

    if ((record.attempts || 0) >= OTP_MAX_ATTEMPTS) {
      return res.status(429).json({
        status: 'fail',
        code: 'OTP_MAX_ATTEMPTS',
        message: 'Maximum incorrect OTP attempts reached. Please click Resend OTP to get a new code.'
      });
    }

    const isMatch = verifyOtpHash(normalizedEmail, otp, record.otpHash);
    if (!isMatch) {
      const nextAttempts = (record.attempts || 0) + 1;
      await updateOtpRecord(normalizedEmail, { attempts: nextAttempts });
      const remaining = Math.max(0, OTP_MAX_ATTEMPTS - nextAttempts);
      return res.status(400).json({
        status: 'fail',
        code: 'INVALID_OTP',
        remainingAttempts: remaining,
        message:
          remaining > 0
            ? `Invalid OTP code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
            : 'Invalid OTP code. Maximum attempts reached — please request a new OTP.'
      });
    }

    const { token, user } = await createVerifiedUser(record.pendingUser);
    await deleteOtpRecord(normalizedEmail);

    return res.status(201).json({
      status: 'success',
      message: 'Email verified and account created successfully',
      token,
      user
    });
  } catch (err) {
    console.error('Verify Registration OTP Error:', err);
    return res.status(500).json({
      status: 'error',
      message: 'An error occurred while verifying OTP and creating account',
      error: err.message
    });
  }
};

/**
 * Legacy / direct register endpoint — enforces OTP verification before creating any account.
 * @route POST /api/auth/register
 */
const register = async (req, res) => {
  if (req.body && req.body.otp) {
    return verifyRegistrationOtp(req, res);
  }

  return res.status(400).json({
    status: 'fail',
    code: 'OTP_REQUIRED',
    message:
      'Email OTP verification is required before creating an account. Request an OTP via /api/auth/register/send-otp first.'
  });
};

/**
 * Authenticate existing user and return JWT
 * @route POST /api/auth/login
 */
const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        status: 'fail',
        message: 'Please provide both email and password'
      });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await findUserByEmail(normalizedEmail);

    if (!user) {
      return res.status(401).json({
        status: 'fail',
        message: 'Invalid email or password'
      });
    }

    const isPasswordValid = await comparePassword(password, user.password);
    if (!isPasswordValid) {
      return res.status(401).json({
        status: 'fail',
        message: 'Invalid email or password'
      });
    }

    const userId = user._id ? user._id.toString() : user.id;

    const token = generateToken({
      id: userId,
      email: user.email,
      role: user.role,
      name: user.name,
      companyName: user.companyName || null
    });

    return res.status(200).json({
      status: 'success',
      message: 'Login successful',
      token,
      user: {
        id: userId,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
        companyName: user.companyName,
        companyId: user.companyId ? user.companyId.toString() : null,
        bio: user.bio,
        emailVerified: Boolean(user.emailVerified),
        createdAt: user.createdAt
      }
    });
  } catch (error) {
    console.error('Login Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'An error occurred during login',
      error: error.message
    });
  }
};

/**
 * Get current authenticated user profile
 * @route GET /api/auth/me
 */
const getMe = async (req, res) => {
  return res.status(200).json({
    status: 'success',
    user: req.user
  });
};

module.exports = {
  register,
  sendRegistrationOtp,
  resendRegistrationOtp,
  verifyRegistrationOtp,
  login,
  getMe
};
