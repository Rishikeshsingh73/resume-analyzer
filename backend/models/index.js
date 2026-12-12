const User = require('./User');
const Company = require('./Company');
const Job = require('./Job');
const Application = require('./Application');
const Resume = require('./Resume');
const ResumeAnalysis = require('./ResumeAnalysis');
const Skill = require('./Skill');
const JobSkill = require('./JobSkill');
const OtpVerification = require('./OtpVerification');

module.exports = {
  User,
  Company,
  Job,
  Application,
  Resume,
  ResumeAnalysis,
  Analysis: ResumeAnalysis, // Backward compatibility alias
  Skill,
  JobSkill,
  OtpVerification
};
