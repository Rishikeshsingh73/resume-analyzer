const User = require('./User');
const Job = require('./Job');
const Application = require('./Application');
const Resume = require('./Resume');
const ResumeAnalysis = require('./ResumeAnalysis');
const Skill = require('./Skill');
const JobSkill = require('./JobSkill');

module.exports = {
  User,
  Job,
  Application,
  Resume,
  ResumeAnalysis,
  Analysis: ResumeAnalysis, // Backward compatibility alias
  Skill,
  JobSkill
};
