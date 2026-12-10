const mongoose = require('mongoose');

const applicationSchema = new mongoose.Schema(
  {
    jobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Job',
      required: [true, 'Job ID is required']
    },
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
    candidateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Candidate ID is required']
    },
    resumeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Resume',
      required: [true, 'Resume ID is required']
    },
    analysisId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ResumeAnalysis',
      default: null
    },
    matchScore: {
      type: Number,
      min: 0,
      max: 100,
      default: 0
    },
    skillMatchPercentage: {
      type: Number,
      min: 0,
      max: 100,
      default: 0
    },
    matchedSkills: [
      {
        type: String
      }
    ],
    missingSkills: [
      {
        type: String
      }
    ],
    matchBreakdown: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    status: {
      type: String,
      enum: ['pending', 'shortlisted', 'rejected', 'applied', 'under_review', 'selected', 'hired'],
      default: 'pending'
    },
    recruiterNotes: {
      type: String,
      default: ''
    }
  },
  {
    timestamps: true,
    collection: 'applications'
  }
);

// Prevent duplicate applications by the same candidate for the same job
applicationSchema.index({ jobId: 1, candidateId: 1 }, { unique: true });

module.exports = mongoose.model('Application', applicationSchema);
