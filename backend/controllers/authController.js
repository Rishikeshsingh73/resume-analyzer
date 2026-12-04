const mongoose = require('mongoose');
const User = require('../models/User');
const { hashPassword, comparePassword, generateToken } = require('../utils/auth');

// In-memory fallback cache if MongoDB is offline or in local dev/testing
const memoryUsers = new Map();

/**
 * Helper to check if Mongoose is currently connected to MongoDB Atlas
 */
const isMongoConnected = () => {
  return mongoose.connection.readyState === 1;
};

/**
 * Register a new user (Candidate or Recruiter)
 * @route POST /api/auth/register
 */
const register = async (req, res) => {
  try {
    const {
      name,
      email,
      password,
      role = 'candidate',
      phone,
      companyName,
      bio,
      profileImage
    } = req.body;

    // Validate required fields
    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({
        status: 'fail',
        message: 'Name is required and must be a non-empty string'
      });
    }

    if (!email || typeof email !== 'string' || !email.trim()) {
      return res.status(400).json({
        status: 'fail',
        message: 'Email is required'
      });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const normalizedEmail = email.trim().toLowerCase();
    if (!emailRegex.test(normalizedEmail)) {
      return res.status(400).json({
        status: 'fail',
        message: 'Please provide a valid email address'
      });
    }

    if (!password || typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({
        status: 'fail',
        message: 'Password is required and must be at least 6 characters long'
      });
    }

    const validRoles = ['candidate', 'recruiter', 'admin'];
    const assignedRole = validRoles.includes(role) ? role : 'candidate';

    // Hash password with bcryptjs
    const hashedPassword = await hashPassword(password);

    let savedUser;

    if (isMongoConnected()) {
      // Check if user already exists in MongoDB Atlas
      const existingUser = await User.findOne({ email: normalizedEmail });
      if (existingUser) {
        return res.status(400).json({
          status: 'fail',
          message: 'A user with this email address is already registered'
        });
      }

      // Create new user in MongoDB Atlas
      savedUser = await User.create({
        name: name.trim(),
        email: normalizedEmail,
        password: hashedPassword,
        role: assignedRole,
        phone: phone ? String(phone).trim() : null,
        companyName: companyName ? String(companyName).trim() : null,
        bio: bio ? String(bio).trim() : null,
        profileImage: profileImage || null
      });
    } else {
      // Development fallback if MongoDB Atlas is disconnected / IP pending whitelist
      if (memoryUsers.has(normalizedEmail)) {
        return res.status(400).json({
          status: 'fail',
          message: 'A user with this email address is already registered'
        });
      }

      const generatedId = new mongoose.Types.ObjectId().toString();
      savedUser = {
        _id: generatedId,
        id: generatedId,
        name: name.trim(),
        email: normalizedEmail,
        password: hashedPassword,
        role: assignedRole,
        phone: phone ? String(phone).trim() : null,
        companyName: companyName ? String(companyName).trim() : null,
        bio: bio ? String(bio).trim() : null,
        profileImage: profileImage || null,
        createdAt: new Date().toISOString()
      };
      memoryUsers.set(normalizedEmail, savedUser);
    }

    const userId = savedUser._id ? savedUser._id.toString() : savedUser.id;

    // Generate JWT token
    const token = generateToken({
      id: userId,
      email: savedUser.email,
      role: savedUser.role,
      name: savedUser.name,
      companyName: savedUser.companyName || null
    });

    return res.status(201).json({
      status: 'success',
      message: 'User registered successfully',
      token,
      user: {
        id: userId,
        name: savedUser.name,
        email: savedUser.email,
        role: savedUser.role,
        phone: savedUser.phone,
        companyName: savedUser.companyName,
        bio: savedUser.bio,
        createdAt: savedUser.createdAt
      }
    });
  } catch (error) {
    console.error('Registration Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'An error occurred during registration',
      error: error.message
    });
  }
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
    let user;

    if (isMongoConnected()) {
      user = await User.findOne({ email: normalizedEmail });
    } else {
      user = memoryUsers.get(normalizedEmail);
    }

    if (!user) {
      return res.status(401).json({
        status: 'fail',
        message: 'Invalid email or password'
      });
    }

    // Verify password with bcryptjs
    const isPasswordValid = await comparePassword(password, user.password);
    if (!isPasswordValid) {
      return res.status(401).json({
        status: 'fail',
        message: 'Invalid email or password'
      });
    }

    const userId = user._id ? user._id.toString() : user.id;

    // Generate JWT token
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
        bio: user.bio,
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
  login,
  getMe,
  memoryUsers
};
