const mongoose = require('mongoose');

const skillSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Skill name is required'],
      unique: true,
      trim: true
    },
    category: {
      type: String,
      enum: [
        'frontend',
        'backend',
        'database',
        'devops',
        'ai_ml',
        'mobile',
        'cloud',
        'soft_skills',
        'tools',
        'other'
      ],
      default: 'other'
    }
  },
  {
    timestamps: true,
    collection: 'skills'
  }
);

module.exports = mongoose.model('Skill', skillSchema);
