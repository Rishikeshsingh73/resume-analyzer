# Smart Job Portal Database Layer (Step 5)

This folder contains the core database definition (DDL), sample seed records, and documentation for the **Smart Job Portal with AI-Based Resume Analyzer**.

---

## 1. Core Tables Overview

| # | Table / Collection | Purpose | Key Relationships |
|---|---|---|---|
| 1 | `users` | Candidate and Recruiter accounts, auth, roles, and profiles | Referenced by `jobs`, `applications`, `resumes` |
| 2 | `jobs` | Job postings created by recruiters | References `users(id)` as `recruiter_id` |
| 3 | `skills` | Master library of technical & domain skills | Referenced by `job_skills` |
| 4 | `job_skills` | Many-to-many link between jobs and required skills | References `jobs(id)` and `skills(id)` |
| 5 | `resumes` | Candidate uploaded resume files and extracted text | References `users(id)` as `user_id` |
| 6 | `resume_analysis`| AI-calculated ATS score, match score, skill gaps & recommendations | References `resumes(id)` and optionally `jobs(id)` |
| 7 | `applications` | Job applications submitted by candidates with status tracking | References `jobs(id)`, `users(id)`, `resumes(id)`, `resume_analysis(id)` |

---

## 2. Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
    users ||--o{ jobs : "posts"
    users ||--o{ resumes : "uploads"
    users ||--o{ applications : "submits"
    jobs ||--|{ job_skills : "requires"
    skills ||--o{ job_skills : "is_tagged_in"
    resumes ||--o{ resume_analysis : "evaluated_by"
    jobs ||--o{ resume_analysis : "targeted_by"
    jobs ||--o{ applications : "receives"
    resumes ||--o{ applications : "submitted_with"
    resume_analysis ||--o| applications : "scored_by"

    users {
        int id PK
        string name
        string email
        string password
        enum role "candidate, recruiter, admin"
        string phone
        string company_name
        text bio
        timestamp created_at
    }

    jobs {
        int id PK
        int recruiter_id FK
        string title
        string company
        string location
        enum job_type "full-time, part-time, internship, remote"
        enum experience_level "entry, mid, senior, lead"
        text description
        decimal salary_min
        decimal salary_max
        enum status "active, closed, draft"
        timestamp created_at
    }

    skills {
        int id PK
        string name UK
        enum category "frontend, backend, database, devops, ai_ml, etc."
    }

    job_skills {
        int id PK
        int job_id FK
        int skill_id FK
        boolean is_required
        decimal importance_weight
    }

    resumes {
        int id PK
        int user_id FK
        string file_name
        string file_path
        string file_type
        longtext extracted_text
        timestamp created_at
    }

    resume_analysis {
        int id PK
        int resume_id FK
        int job_id FK
        decimal match_score
        decimal ats_score
        json matched_skills
        json missing_skills
        json recommendations
        json raw_ai_response
        timestamp created_at
    }

    applications {
        int id PK
        int job_id FK
        int candidate_id FK
        int resume_id FK
        int analysis_id FK
        decimal match_score
        enum status "applied, under_review, shortlisted, rejected, hired"
        text recruiter_notes
        timestamp applied_at
    }
```

---

## 3. How to Initialize in MySQL

If you are using MySQL:

1. Open a terminal or MySQL Workbench.
2. Execute the schema script:
   ```bash
   mysql -u root -p < database/schema.sql
   ```
3. (Optional) Load sample demonstration data:
   ```bash
   mysql -u root -p < database/seed.sql
   ```

---

## 4. Backend Mongoose ODM Models

In the Node.js backend (`backend/models/`), all 7 entities are mirrored as Mongoose schemas targeting their respective collections:

- `User.js` -> Collection: `users`
- `Job.js` -> Collection: `jobs`
- `Skill.js` -> Collection: `skills`
- `JobSkill.js` -> Collection: `job_skills`
- `Resume.js` -> Collection: `resumes`
- `ResumeAnalysis.js` -> Collection: `resume_analysis`
- `Application.js` -> Collection: `applications`

You can verify all models at any time by running:
```bash
cd backend
node testModels.js
```
