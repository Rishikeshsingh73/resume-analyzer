const mongoose = require('mongoose');

const resumeSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required']
    },
    fileName: {
      type: String,
      required: [true, 'File name is required']
    },
    filePath: {
      type: String,
      required: [true, 'File path is required']
    },
    fileType: {
      type: String,
      required: [true, 'File type is required'],
      enum: [
        'application/pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/msword',
        'text/plain'
      ]
    },
    fileSize: {
      type: Number,
      default: null
    },
    fileContentBase64: {
      type: String,
      default: null,
      select: false
    },
    extractedText: {
      type: String,
      default: ''
    },
    parsedData: {
      skills: [{ type: String }],
      education: [{ type: String }],
      experience: [{ type: String }],
      contactInfo: {
        email: String,
        phone: String,
        linkedin: String,
        github: String
      }
    }
  },
  {
    timestamps: true,
    collection: 'resumes'
  }
);

module.exports = mongoose.model('Resume', resumeSchema);
