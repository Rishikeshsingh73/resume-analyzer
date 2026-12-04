const mongoose = require('mongoose');

const resumeAnalysisSchema = new mongoose.Schema(
  {
    resumeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Resume',
      required: [true, 'Resume ID is required']
    },
    jobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Job',
      default: null
    },
    jobRole: {
      type: String,
      default: ''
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
      default: null
    },
    atsScore: {
      type: Number,
      min: 0,
      max: 100,
      default: 0
    },
    matchBreakdown: {
      type: mongoose.Schema.Types.Mixed,
      default: null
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
    recommendations: [
      {
        type: String
      }
    ],
    rawAiResponse: {
      type: mongoose.Schema.Types.Mixed
    }
  },
  {
    timestamps: true,
    collection: 'resume_analysis'
  }
);

module.exports = mongoose.model('ResumeAnalysis', resumeAnalysisSchema);
