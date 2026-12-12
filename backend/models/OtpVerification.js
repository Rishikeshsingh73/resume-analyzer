const mongoose = require('mongoose');

const otpVerificationSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },
    purpose: {
      type: String,
      enum: ['register'],
      default: 'register'
    },
    otpHash: {
      type: String,
      required: true
    },
    pendingUser: {
      type: mongoose.Schema.Types.Mixed,
      required: true
    },
    attempts: {
      type: Number,
      default: 0
    },
    resendCount: {
      type: Number,
      default: 0
    },
    lastSentAt: {
      type: Date,
      default: Date.now
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expires: 0 }
    }
  },
  {
    timestamps: true,
    collection: 'otp_verifications'
  }
);

module.exports = mongoose.model('OtpVerification', otpVerificationSchema);
