-- ==========================================================
-- Smart Job Portal with AI-Based Resume Analyzer
-- Sample Seed Data
-- ==========================================================

USE `resume_analyzer`;

-- 1. SEED SKILLS
INSERT INTO `skills` (`name`, `category`) VALUES
('JavaScript', 'frontend'),
('TypeScript', 'frontend'),
('React.js', 'frontend'),
('HTML/CSS', 'frontend'),
('Tailwind CSS', 'frontend'),
('Node.js', 'backend'),
('Express.js', 'backend'),
('Python', 'backend'),
('FastAPI', 'backend'),
('MySQL', 'database'),
('MongoDB', 'database'),
('PostgreSQL', 'database'),
('Redis', 'database'),
('Docker', 'devops'),
('Kubernetes', 'devops'),
('AWS', 'cloud'),
('Git', 'tools'),
('RESTful APIs', 'backend'),
('Machine Learning', 'ai_ml'),
('Natural Language Processing', 'ai_ml'),
('Pandas & NumPy', 'ai_ml'),
('Problem Solving', 'soft_skills'),
('Communication', 'soft_skills')
ON DUPLICATE KEY UPDATE `name` = VALUES(`name`);

-- 2. SEED USERS
-- Default passwords hashed with bcrypt (cost 10) for 'Password123!'
-- Hash: $2a$10$7R0ZJgI7Fk9kX9rJq9jL9Ou8h0e8B2W4bK0N8k7rJ2H6g8pQ9n1uW
INSERT INTO `users` (`id`, `name`, `email`, `password`, `role`, `phone`, `company_name`, `bio`) VALUES
(1, 'TechCorp Recruiter', 'recruiter@techcorp.com', '$2a$10$7R0ZJgI7Fk9kX9rJq9jL9Ou8h0e8B2W4bK0N8k7rJ2H6g8pQ9n1uW', 'recruiter', '+91 9876543210', 'TechCorp Solutions', 'Senior Technical Recruiter specializing in Full Stack and AI engineering talent.'),
(2, 'Alex Sharma', 'candidate@example.com', '$2a$10$7R0ZJgI7Fk9kX9rJq9jL9Ou8h0e8B2W4bK0N8k7rJ2H6g8pQ9n1uW', 'candidate', '+91 9123456780', NULL, 'Computer Science graduate passionate about Full Stack Web Development and AI systems.')
ON DUPLICATE KEY UPDATE `email` = VALUES(`email`);

-- 3. SEED JOBS
INSERT INTO `jobs` (`id`, `recruiter_id`, `title`, `company`, `location`, `job_type`, `experience_level`, `description`, `requirements`, `salary_min`, `salary_max`, `status`) VALUES
(1, 1, 'Full Stack Web Developer', 'TechCorp Solutions', 'Bengaluru, India (Hybrid)', 'full-time', 'mid', 'We are looking for a skilled Full Stack Developer to build modern web applications using React, Node.js, and SQL/NoSQL databases.', 'Proficiency in React, Node.js, Express, REST APIs, and modern database management.', 600000.00, 1200000.00, 'active'),
(2, 1, 'AI / ML Engineer', 'TechCorp Solutions', 'Remote', 'full-time', 'entry', 'Join our AI team to build intelligent document processing and natural language processing pipelines using Python, FastAPI, and ML models.', 'Hands-on experience with Python, FastAPI, NLP text extraction, and Machine Learning concepts.', 700000.00, 1400000.00, 'active')
ON DUPLICATE KEY UPDATE `title` = VALUES(`title`);

-- 4. SEED JOB_SKILLS
-- Job 1 (Full Stack): React (id 3), Node.js (id 6), Express (id 7), MySQL (id 10), Docker (id 14)
INSERT INTO `job_skills` (`job_id`, `skill_id`, `is_required`, `importance_weight`) VALUES
(1, 3, TRUE, 1.00),   -- React.js
(1, 6, TRUE, 1.00),   -- Node.js
(1, 7, TRUE, 0.90),   -- Express.js
(1, 10, TRUE, 0.85),  -- MySQL
(1, 14, FALSE, 0.70), -- Docker
-- Job 2 (AI/ML): Python (id 8), FastAPI (id 9), ML (id 19), NLP (id 20), Docker (id 14)
(2, 8, TRUE, 1.00),   -- Python
(2, 9, TRUE, 0.95),   -- FastAPI
(2, 19, TRUE, 0.90),  -- Machine Learning
(2, 20, TRUE, 0.85),  -- NLP
(2, 14, FALSE, 0.70)  -- Docker
ON DUPLICATE KEY UPDATE `is_required` = VALUES(`is_required`);

-- 5. SEED RESUMES
INSERT INTO `resumes` (`id`, `user_id`, `file_name`, `file_path`, `file_type`, `file_size`, `extracted_text`) VALUES
(1, 2, 'alex_sharma_resume.pdf', 'uploads/resumes/alex_sharma_resume.pdf', 'application/pdf', 104857, 'Alex Sharma - Full Stack Developer. Experience with React, Node.js, Express, MongoDB, MySQL, Python, and Git. Built multiple web apps and document analyzer projects.')
ON DUPLICATE KEY UPDATE `file_name` = VALUES(`file_name`);

-- 6. SEED RESUME_ANALYSIS
INSERT INTO `resume_analysis` (`id`, `resume_id`, `job_id`, `job_role`, `match_score`, `ats_score`, `matched_skills`, `missing_skills`, `recommendations`, `raw_ai_response`) VALUES
(1, 1, 1, 'Full Stack Web Developer', 85.50, 88.00, 
 JSON_ARRAY('React.js', 'Node.js', 'Express.js', 'MySQL'), 
 JSON_ARRAY('Docker'), 
 JSON_ARRAY('Include containerization projects with Docker', 'Quantify production deployment impact'), 
 JSON_OBJECT('summary', 'Strong match for Full Stack Developer position with solid React and Node background.'))
ON DUPLICATE KEY UPDATE `match_score` = VALUES(`match_score`);

-- 7. SEED APPLICATIONS
INSERT INTO `applications` (`id`, `job_id`, `candidate_id`, `resume_id`, `analysis_id`, `match_score`, `status`, `recruiter_notes`) VALUES
(1, 1, 2, 1, 1, 85.50, 'shortlisted', 'Candidate has strong fundamentals in React and Node.js. Recommended for technical screening.')
ON DUPLICATE KEY UPDATE `status` = VALUES(`status`);
