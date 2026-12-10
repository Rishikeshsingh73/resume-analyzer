const mongoose = require('mongoose');

const jobSchema = new mongoose.Schema(
  {
    recruiterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Recruiter ID is required']
    },
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      default: null
    },
    title: {
      type: String,
      required: [true, 'Job title is required'],
      trim: true
    },
    company: {
      type: String,
      required: [true, 'Company name is required'],
      trim: true
    },
    location: {
      type: String,
      required: [true, 'Job location is required'],
      trim: true
    },
    jobType: {
      type: String,
      enum: ['full-time', 'part-time', 'internship', 'contract', 'remote'],
      default: 'full-time'
    },
    experienceLevel: {
      type: String,
      enum: ['entry', 'mid', 'senior', 'lead'],
      default: 'entry'
    },
    experience: {
      type: String,
      default: '',
      trim: true
    },
    qualification: {
      type: String,
      default: '',
      trim: true
    },
    description: {
      type: String,
      required: [true, 'Job description is required']
    },
    requirements: {
      type: String,
      default: ''
    },
    salary: {
      type: String,
      default: '',
      trim: true
    },
    salaryMin: {
      type: Number,
      default: null
    },
    salaryMax: {
      type: Number,
      default: null
    },
    status: {
      type: String,
      enum: ['active', 'closed', 'draft'],
      default: 'active'
    },
    skills: [
      {
        skillId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Skill'
        },
        name: {
          type: String,
          required: true
        },
        isRequired: {
          type: Boolean,
          default: true
        },
        importanceWeight: {
          type: Number,
          default: 1.0
        }
      }
    ]
  },
  {
    timestamps: true,
    collection: 'jobs'
  }
);

module.exports = mongoose.model('Job', jobSchema);
