CREATE DATABASE IF NOT EXISTS `resume_analyzer`
CHARACTER SET utf8mb4
COLLATE utf8mb4_unicode_ci;

USE `resume_analyzer`;

DROP TABLE IF EXISTS `applications`;
DROP TABLE IF EXISTS `resume_analysis`;
DROP TABLE IF EXISTS `resumes`;
DROP TABLE IF EXISTS `job_skills`;
DROP TABLE IF EXISTS `skills`;
DROP TABLE IF EXISTS `jobs`;
DROP TABLE IF EXISTS `companies`;
DROP TABLE IF EXISTS `users`;

CREATE TABLE `users` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `name` VARCHAR(100) NOT NULL,
    `email` VARCHAR(150) NOT NULL UNIQUE,
    `password` VARCHAR(255) NOT NULL,
    `role` ENUM('candidate', 'recruiter', 'admin') NOT NULL DEFAULT 'candidate',
    `phone` VARCHAR(20) DEFAULT NULL,
    `company_name` VARCHAR(150) DEFAULT NULL,
    `headline` VARCHAR(200) DEFAULT NULL,
    `bio` TEXT DEFAULT NULL,
    `profile_image` VARCHAR(255) DEFAULT NULL,
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX `idx_users_email` (`email`),
    INDEX `idx_users_role` (`role`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------
-- 2. COMPANIES TABLE
-- Stores company profiles managed by recruiters
-- ----------------------------------------------------------
CREATE TABLE `companies` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `recruiter_id` INT NOT NULL UNIQUE,
    `name` VARCHAR(150) NOT NULL,
    `logo` VARCHAR(500) DEFAULT NULL,
    `description` TEXT DEFAULT NULL,
    `website` VARCHAR(255) DEFAULT NULL,
    `size` VARCHAR(100) DEFAULT NULL,
    `industry` VARCHAR(150) DEFAULT NULL,
    `location` VARCHAR(150) DEFAULT NULL,
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT `fk_companies_recruiter`
        FOREIGN KEY (`recruiter_id`) REFERENCES `users` (`id`)
        ON DELETE CASCADE ON UPDATE CASCADE,
    INDEX `idx_companies_recruiter` (`recruiter_id`),
    INDEX `idx_companies_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------
-- 3. JOBS TABLE
-- Stores job postings created by recruiters and linked to companies
-- ----------------------------------------------------------
CREATE TABLE `jobs` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `recruiter_id` INT NOT NULL,
    `company_id` INT DEFAULT NULL,
    `title` VARCHAR(150) NOT NULL,
    `company` VARCHAR(150) NOT NULL,
    `location` VARCHAR(150) NOT NULL,
    `job_type` ENUM('full-time', 'part-time', 'internship', 'contract', 'remote') NOT NULL DEFAULT 'full-time',
    `experience_level` ENUM('entry', 'mid', 'senior', 'lead') NOT NULL DEFAULT 'entry',
    `experience` VARCHAR(150) DEFAULT NULL,
    `qualification` VARCHAR(255) DEFAULT NULL,
    `description` LONGTEXT NOT NULL,
    `requirements` TEXT DEFAULT NULL,
    `salary` VARCHAR(150) DEFAULT NULL,
    `salary_min` DECIMAL(10, 2) DEFAULT NULL,
    `salary_max` DECIMAL(10, 2) DEFAULT NULL,
    `status` ENUM('active', 'closed', 'draft') NOT NULL DEFAULT 'active',
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT `fk_jobs_recruiter`
        FOREIGN KEY (`recruiter_id`) REFERENCES `users` (`id`)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `fk_jobs_company`
        FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`)
        ON DELETE SET NULL ON UPDATE CASCADE,
    INDEX `idx_jobs_recruiter` (`recruiter_id`),
    INDEX `idx_jobs_company` (`company_id`),
    INDEX `idx_jobs_status` (`status`),
    INDEX `idx_jobs_job_type` (`job_type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------
-- 4. SKILLS TABLE
-- Master repository of technical & professional skills
-- ----------------------------------------------------------
CREATE TABLE `skills` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `name` VARCHAR(100) NOT NULL UNIQUE,
    `category` ENUM(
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
    ) NOT NULL DEFAULT 'other',
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX `idx_skills_name` (`name`),
    INDEX `idx_skills_category` (`category`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------
-- 5. JOB_SKILLS TABLE
-- Mapping table linking jobs with required/preferred skills
-- ----------------------------------------------------------
CREATE TABLE `job_skills` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `job_id` INT NOT NULL,
    `skill_id` INT NOT NULL,
    `is_required` BOOLEAN NOT NULL DEFAULT TRUE,
    `importance_weight` DECIMAL(3, 2) NOT NULL DEFAULT 1.00,
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT `fk_job_skills_job`
        FOREIGN KEY (`job_id`) REFERENCES `jobs` (`id`)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `fk_job_skills_skill`
        FOREIGN KEY (`skill_id`) REFERENCES `skills` (`id`)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `uq_job_skill` UNIQUE (`job_id`, `skill_id`),
    INDEX `idx_job_skills_job` (`job_id`),
    INDEX `idx_job_skills_skill` (`skill_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------
-- 6. RESUMES TABLE
-- Stores uploaded resume documents & extracted plain text
-- ----------------------------------------------------------
CREATE TABLE `resumes` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `user_id` INT NOT NULL,
    `file_name` VARCHAR(255) NOT NULL,
    `file_path` VARCHAR(500) NOT NULL,
    `file_type` VARCHAR(100) NOT NULL,
    `file_size` INT DEFAULT NULL,
    `extracted_text` LONGTEXT DEFAULT NULL,
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT `fk_resumes_user`
        FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
        ON DELETE CASCADE ON UPDATE CASCADE,
    INDEX `idx_resumes_user` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------
-- 7. RESUME_ANALYSIS TABLE
-- Stores AI-generated match analysis, ATS scores, and skill gaps
-- ----------------------------------------------------------
CREATE TABLE `resume_analysis` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `resume_id` INT NOT NULL,
    `job_id` INT DEFAULT NULL,
    `job_role` VARCHAR(150) DEFAULT NULL,
    `match_score` DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
    `ats_score` DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
    `matched_skills` JSON DEFAULT NULL,
    `missing_skills` JSON DEFAULT NULL,
    `recommendations` JSON DEFAULT NULL,
    `raw_ai_response` JSON DEFAULT NULL,
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT `fk_analysis_resume`
        FOREIGN KEY (`resume_id`) REFERENCES `resumes` (`id`)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `fk_analysis_job`
        FOREIGN KEY (`job_id`) REFERENCES `jobs` (`id`)
        ON DELETE SET NULL ON UPDATE CASCADE,
    INDEX `idx_analysis_resume` (`resume_id`),
    INDEX `idx_analysis_job` (`job_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------
-- 8. APPLICATIONS TABLE
-- Stores job applications linking candidate, recruiter, company, job, and resume
-- ----------------------------------------------------------
CREATE TABLE `applications` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `job_id` INT NOT NULL,
    `recruiter_id` INT NOT NULL,
    `company_id` INT DEFAULT NULL,
    `candidate_id` INT NOT NULL,
    `resume_id` INT NOT NULL,
    `analysis_id` INT DEFAULT NULL,
    `match_score` DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
    `status` ENUM(
        'pending',
        'shortlisted',
        'rejected',
        'applied',
        'under_review',
        'selected',
        'hired'
    ) NOT NULL DEFAULT 'pending',
    `recruiter_notes` TEXT DEFAULT NULL,
    `applied_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT `fk_app_job`
        FOREIGN KEY (`job_id`) REFERENCES `jobs` (`id`)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `fk_app_recruiter`
        FOREIGN KEY (`recruiter_id`) REFERENCES `users` (`id`)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `fk_app_company`
        FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`)
        ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT `fk_app_candidate`
        FOREIGN KEY (`candidate_id`) REFERENCES `users` (`id`)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `fk_app_resume`
        FOREIGN KEY (`resume_id`) REFERENCES `resumes` (`id`)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `fk_app_analysis`
        FOREIGN KEY (`analysis_id`) REFERENCES `resume_analysis` (`id`)
        ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT `uq_candidate_job_application` UNIQUE (`job_id`, `candidate_id`),
    INDEX `idx_applications_job` (`job_id`),
    INDEX `idx_applications_recruiter` (`recruiter_id`),
    INDEX `idx_applications_candidate` (`candidate_id`),
    INDEX `idx_applications_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
