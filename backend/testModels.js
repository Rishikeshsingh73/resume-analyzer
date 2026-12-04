const {
  User,
  Job,
  Application,
  Resume,
  ResumeAnalysis,
  Skill,
  JobSkill
} = require('./models');

console.log('==================================================');
console.log('Testing Core Database Models & Schemas (Step 5)');
console.log('==================================================\n');

const entities = [
  { name: 'users', model: User, modelName: 'User' },
  { name: 'jobs', model: Job, modelName: 'Job' },
  { name: 'applications', model: Application, modelName: 'Application' },
  { name: 'resumes', model: Resume, modelName: 'Resume' },
  { name: 'resume_analysis', model: ResumeAnalysis, modelName: 'ResumeAnalysis' },
  { name: 'skills', model: Skill, modelName: 'Skill' },
  { name: 'job_skills', model: JobSkill, modelName: 'JobSkill' }
];

let allValid = true;

entities.forEach(({ name, model, modelName }) => {
  try {
    if (!model || !model.schema) {
      throw new Error(`Model ${modelName} or its schema is undefined!`);
    }

    const fieldCount = Object.keys(model.schema.paths).length;
    const collectionName = model.collection.name;

    console.log(`✅ [${name}] -> Model: ${modelName}`);
    console.log(`   - Target Collection/Table: '${collectionName}'`);
    console.log(`   - Defined Schema Fields: ${fieldCount} fields`);
    console.log(`   - Fields: ${Object.keys(model.schema.paths).join(', ')}\n`);
  } catch (err) {
    allValid = false;
    console.error(`❌ Failed inspecting [${name}]:`, err.message);
  }
});

if (allValid) {
  console.log('✨ SUCCESS: All 7 core database models are loaded and validated correctly!\n');
} else {
  console.error('⚠️ Some models encountered errors. Please check the logs above.\n');
  process.exit(1);
}
