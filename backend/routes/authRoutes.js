const express = require('express');
const router = express.Router();
const {
  register,
  sendRegistrationOtp,
  resendRegistrationOtp,
  verifyRegistrationOtp,
  login,
  getMe
} = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');

// Public authentication & OTP registration routes
router.post('/register/send-otp', sendRegistrationOtp);
router.post('/register/resend-otp', resendRegistrationOtp);
router.post('/register/verify-otp', verifyRegistrationOtp);
router.post('/send-otp', sendRegistrationOtp);
router.post('/resend-otp', resendRegistrationOtp);
router.post('/verify-otp', verifyRegistrationOtp);
router.post('/register', register);
router.post('/login', login);

// Protected authentication routes
router.get('/me', protect, getMe);
router.get('/profile', protect, getMe);

module.exports = router;
