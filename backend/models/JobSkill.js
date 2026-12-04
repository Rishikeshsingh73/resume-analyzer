const mongoose = require('mongoose');

const jobSkillSchema = new mongoose.Schema(
  {
    jobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Job',
      required: [true, 'Job ID is required']
    },
    skillId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Skill',
      required: [true, 'Skill ID is required']
    },
    isRequired: {
      type: Boolean,
      default: true
    },
    importanceWeight: {
      type: Number,
      default: 1.0
    }
  },
  {
    timestamps: true,
    collection: 'job_skills'
  }
);

jobSkillSchema.index({ jobId: 1, skillId: 1 }, { unique: true });

module.exports = mongoose.model('JobSkill', jobSkillSchema);
