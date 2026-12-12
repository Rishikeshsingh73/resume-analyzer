const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: 6
    },
    role: {
      type: String,
      enum: ['candidate', 'recruiter', 'admin'],
      default: 'candidate'
    },
    phone: {
      type: String,
      default: null,
      trim: true
    },
    companyName: {
      type: String,
      default: null,
      trim: true
    },
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      default: null
    },
    headline: {
      type: String,
      default: null,
      trim: true
    },
    skills: [
      {
        type: String,
        trim: true
      }
    ],
    companyWebsite: {
      type: String,
      default: null,
      trim: true
    },
    companySize: {
      type: String,
      default: null,
      trim: true
    },
    industry: {
      type: String,
      default: null,
      trim: true
    },
    location: {
      type: String,
      default: null,
      trim: true
    },
    bio: {
      type: String,
      default: null
    },
    profileImage: {
      type: String,
      default: null
    },
    emailVerified: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true,
    collection: 'users'
  }
);

module.exports = mongoose.model('User', userSchema);
