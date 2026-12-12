const mongoose = require('mongoose');

const companySchema = new mongoose.Schema(
  {
    recruiterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Recruiter ID is required'],
      index: true
    },
    isPrimary: {
      type: Boolean,
      default: false
    },
    name: {
      type: String,
      required: [true, 'Company name is required'],
      trim: true
    },
    logo: {
      type: String,
      default: null,
      trim: true
    },
    logoContentBase64: {
      type: String,
      default: null,
      select: false
    },
    logoMimeType: {
      type: String,
      default: null,
      select: false
    },
    description: {
      type: String,
      default: '',
      trim: true
    },
    website: {
      type: String,
      default: '',
      trim: true
    },
    size: {
      type: String,
      default: '',
      trim: true
    },
    industry: {
      type: String,
      default: '',
      trim: true
    },
    location: {
      type: String,
      default: '',
      trim: true
    }
  },
  {
    timestamps: true,
    collection: 'companies'
  }
);

module.exports = mongoose.model('Company', companySchema);
