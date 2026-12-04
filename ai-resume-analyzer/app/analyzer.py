"""
Resume analysis and ATS scoring module for extracted resume text.
Extracts contact information, matched skills, calculates ATS score, and suggests recommendations.
"""

import re
from typing import Dict, List, Any, Optional, Set, Tuple, Union

from app.parsers.skill_extractor import (
    extract_skills,
    extract_education,
    extract_experience,
    extract_resume_entities,
    SKILLS_DICTIONARY as SKILLS_MAP
)

# Unified canonical comparison keys for skill matching (aliases -> canonical key)
SKILL_COMPARISON_ALIASES: Dict[str, str] = {
    "js": "javascript",
    "javascript": "javascript",
    "ecmascript": "javascript",
    "ts": "typescript",
    "typescript": "typescript",
    "py": "python",
    "python": "python",
    "python3": "python",
    "react": "react",
    "react.js": "react",
    "reactjs": "react",
    "react js": "react",
    "next": "next.js",
    "next.js": "next.js",
    "nextjs": "next.js",
    "next js": "next.js",
    "vue": "vue.js",
    "vue.js": "vue.js",
    "vuejs": "vue.js",
    "vue js": "vue.js",
    "angular": "angular",
    "angularjs": "angular",
    "node": "node.js",
    "node.js": "node.js",
    "nodejs": "node.js",
    "node js": "node.js",
    "express": "express.js",
    "express.js": "express.js",
    "expressjs": "express.js",
    "express js": "express.js",
    "tailwind": "tailwind css",
    "tailwind css": "tailwind css",
    "tailwindcss": "tailwind css",
    "postgres": "postgresql",
    "postgresql": "postgresql",
    "mongo": "mongodb",
    "mongodb": "mongodb",
    "k8s": "kubernetes",
    "kubernetes": "kubernetes",
    "aws": "aws",
    "amazon web services": "aws",
    "gcp": "gcp",
    "google cloud": "gcp",
    "google cloud platform": "gcp",
    "azure": "azure",
    "microsoft azure": "azure",
    "ci/cd": "ci/cd",
    "cicd": "ci/cd",
    "ci cd": "ci/cd",
    "rest": "restful apis",
    "rest api": "restful apis",
    "rest apis": "restful apis",
    "restful": "restful apis",
    "restful api": "restful apis",
    "restful apis": "restful apis",
    "cpp": "c++",
    "c++": "c++",
    "csharp": "c#",
    "c#": "c#",
    ".net": ".net",
    "dotnet": ".net",
    "dot net": ".net",
    "golang": "go",
    "go": "go",
    "spring": "spring boot",
    "spring boot": "spring boot",
    "springboot": "spring boot",
    "rails": "ruby on rails",
    "ruby on rails": "ruby on rails",
    "ml": "machine learning",
    "machine learning": "machine learning",
    "ai": "ai",
    "artificial intelligence": "ai",
    "nlp": "nlp",
    "natural language processing": "nlp",
    "llm": "llms",
    "llms": "llms",
    "large language models": "llms",
    "genai": "generative ai",
    "generative ai": "generative ai",
    "sklearn": "scikit-learn",
    "scikit-learn": "scikit-learn",
    "huggingface": "hugging face",
    "hugging face": "hugging face",
    "oop": "oop",
    "object-oriented programming": "oop",
    "tdd": "tdd",
    "test-driven development": "tdd",
    "shell": "shell scripting",
    "shell scripting": "shell scripting",
    "html5": "html",
    "html": "html",
    "css3": "css",
    "css": "css",
    "html/css": "html/css",
}


def normalize_skill_keys(skill_name: str) -> Set[str]:
    """
    Return normalized canonical comparison key(s) for a skill string.
    Expands compound entries like 'HTML/CSS' so they match both 'HTML' and 'CSS'
    while keeping 'Java' distinct from 'JavaScript'.
    """
    if not skill_name or not isinstance(skill_name, str):
        return set()

    cleaned = re.sub(r"\s+", " ", skill_name.strip().lower())
    if not cleaned:
        return set()

    keys: Set[str] = set()

    if cleaned in SKILL_COMPARISON_ALIASES:
        canonical = SKILL_COMPARISON_ALIASES[cleaned]
        keys.add(canonical)
        if canonical == "html/css":
            keys.update({"html", "css"})
    elif cleaned in SKILLS_MAP:
        mapped = SKILLS_MAP[cleaned].lower()
        keys.add(SKILL_COMPARISON_ALIASES.get(mapped, mapped))
    else:
        keys.add(cleaned)

    # Handle slash-separated skills like "HTML/CSS" or "SQL/NoSQL"
    if "/" in cleaned and cleaned not in {"ci/cd"}:
        for part in cleaned.split("/"):
            p = part.strip()
            if p:
                keys.add(SKILL_COMPARISON_ALIASES.get(p, p))

    return keys


def extract_contact_info(text: str) -> Dict[str, Any]:
    """Extract email, phone, LinkedIn, and GitHub links from clean resume text."""
    # Email
    email_match = re.search(r"([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})", text)
    email = email_match.group(1).lower() if email_match else None

    # Text without email for phone detection
    text_no_email = text.replace(email, "") if email else text

    # Phone
    phone_match = re.search(
        r"(?:phone|tel|mobile|cell)?[:\s]*(\+?[0-9]{1,3}[-.\s]?(?:\([0-9]{2,4}\)[-.\s]?)?[0-9]{3,5}[-.\s]?[0-9]{3,5})",
        text_no_email,
        re.IGNORECASE
    )
    phone = phone_match.group(1).strip() if phone_match else None

    # LinkedIn
    linkedin_match = re.search(r"linkedin\.com/in/[\w-]+", text, re.IGNORECASE)
    linkedin = f"https://{linkedin_match.group(0)}" if linkedin_match else None

    # GitHub
    github_match = re.search(r"github\.com/[\w-]+", text, re.IGNORECASE)
    github = f"https://{github_match.group(0)}" if github_match else None

    return {
        "email": email,
        "phone": phone,
        "linkedin": linkedin,
        "github": github
    }


def calculate_ats_score(text: str, matched_skills: List[str], contact: Dict[str, Any]) -> Dict[str, Any]:
    """Calculate an ATS readiness score (0-100) with detailed dimensional breakdown."""
    # Skills density (max 30 pts)
    skill_count = len(matched_skills)
    skill_pts = min(30, skill_count * 5)
    skills_feedback = "Strong technical coverage" if skill_pts >= 25 else "Consider adding more relevant technical skills"

    # Contact info completeness (max 20 pts)
    contact_pts = 0
    if contact.get("email"): contact_pts += 10
    if contact.get("phone"): contact_pts += 6
    if contact.get("linkedin") or contact.get("github"): contact_pts += 4
    contact_feedback = "All primary contact info detected" if contact_pts >= 16 else "Ensure email, phone, and professional links are visible"

    # Structure & Sections (max 25 pts)
    lower = text.lower()
    structure_pts = 5  # baseline
    if any(h in lower for h in ["experience", "employment", "work history"]): structure_pts += 7
    if any(h in lower for h in ["education", "academic", "university", "college", "degree"]): structure_pts += 7
    if any(h in lower for h in ["skills", "technical skills", "technologies"]): structure_pts += 6
    structure_feedback = "Standard ATS section headers present" if structure_pts >= 20 else "Add standard sections like Experience, Education, Skills"

    # Experience & Impact (max 25 pts)
    impact_pts = 10
    # Check for metrics (% or numbers or metrics words)
    has_metrics = bool(re.search(r"(\d+%\s*|\$\d+|\b\d+\s+(?:users|clients|projects|ms|seconds|teams)\b)", lower))
    if has_metrics: impact_pts += 10
    if len(text.split()) >= 100: impact_pts += 5
    impact_feedback = "Demonstrates measurable achievements" if impact_pts >= 20 else "Add quantified metrics (e.g., % improvement, revenue growth)"

    total = skill_pts + contact_pts + structure_pts + impact_pts
    rating = "Excellent" if total >= 80 else ("Good" if total >= 65 else "Needs Improvement")

    recommendations = []
    if skill_pts < 25:
        recommendations.append("Expand skill tags with modern tools and frameworks relevant to your target role.")
    if not has_metrics:
        recommendations.append("Quantify your past contributions with percentages, scale metrics, or measurable project outcomes.")
    if not contact.get("linkedin"):
        recommendations.append("Include your LinkedIn profile link in the header.")
    if structure_pts < 20:
        recommendations.append("Use standard ATS section headings like 'Work Experience', 'Education', and 'Skills'.")

    return {
        "atsScore": total,
        "rating": rating,
        "breakdown": {
            "skillsDensity": {"score": skill_pts, "max": 30, "feedback": skills_feedback},
            "contactInfo": {"score": contact_pts, "max": 20, "feedback": contact_feedback},
            "structureAndFormat": {"score": structure_pts, "max": 25, "feedback": structure_feedback},
            "experienceAndImpact": {"score": impact_pts, "max": 25, "feedback": impact_feedback}
        },
        "recommendations": recommendations or ["Your resume follows ATS best practices with strong keyword alignment!"]
    }


def _round_pct(value: float) -> Union[int, float]:
    rounded = round(float(value), 2)
    return int(rounded) if rounded.is_integer() else rounded


def _normalize_job_skills(
    job_skills: Optional[List[Any]] = None,
    job_title: str = "",
    job_description: str = "",
    job_requirements: str = "",
) -> List[Dict[str, Any]]:
    """Normalize job skills from strings/dicts or extract from job text if omitted."""
    raw_items: List[Dict[str, Any]] = []

    if job_skills and isinstance(job_skills, list):
        for item in job_skills:
            if isinstance(item, str):
                name = item.strip()
                if name:
                    raw_items.append({"name": name, "isRequired": True, "importanceWeight": 1.0})
            elif isinstance(item, dict):
                name = str(item.get("name") or item.get("skill") or "").strip()
                if name:
                    is_req = item.get("isRequired", True) is not False
                    weight = item.get("importanceWeight", 1.0)
                    try:
                        weight_val = float(weight)
                    except (TypeError, ValueError):
                        weight_val = 1.0
                    raw_items.append({
                        "name": name,
                        "isRequired": bool(is_req),
                        "importanceWeight": max(0.1, weight_val)
                    })

    if not raw_items:
        combined_job_text = " ".join(
            part for part in [job_title, job_description, job_requirements] if part
        ).strip()
        if combined_job_text:
            for extracted in extract_skills(combined_job_text):
                raw_items.append({"name": extracted, "isRequired": True, "importanceWeight": 1.0})

    # Deduplicate by primary normalized key
    deduped: Dict[str, Dict[str, Any]] = {}
    for item in raw_items:
        keys = normalize_skill_keys(item["name"])
        primary_key = sorted(keys)[0] if keys else item["name"].lower()
        existing = deduped.get(primary_key)
        if not existing:
            deduped[primary_key] = {**item, "_keys": keys}
        else:
            # Prefer required status and higher weight if duplicated
            existing["isRequired"] = existing["isRequired"] or item["isRequired"]
            existing["importanceWeight"] = max(existing["importanceWeight"], item["importanceWeight"])

    return list(deduped.values())


def compare_skills_with_job(
    resume_skills: Optional[List[str]] = None,
    job_skills: Optional[List[Any]] = None,
    job_title: str = "",
    job_description: str = "",
    job_requirements: str = "",
    ats_score: Optional[float] = None,
    resume_text: str = "",
    experience: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """
    Compare candidate resume skills against required/preferred job skills and compute:
      - matchedSkills
      - missingSkills
      - skillMatchPercentage (required skills match %)
      - matchScore (overall explainable 0-100 match score)
      - matchBreakdown (transparent per-component scoring and explanations)
    """
    cand_skills_input = resume_skills if isinstance(resume_skills, list) else []
    if not cand_skills_input and resume_text:
        cand_skills_input = extract_skills(resume_text)

    # Map candidate skills to normalized keys for accurate alias-aware matching
    candidate_entries: List[Tuple[str, Set[str]]] = []
    candidate_key_to_label: Dict[str, str] = {}
    for raw_skill in cand_skills_input:
        label = str(raw_skill).strip()
        if not label:
            continue
        keys = normalize_skill_keys(label)
        candidate_entries.append((label, keys))
        for k in keys:
            candidate_key_to_label.setdefault(k, label)

    normalized_job_skills = _normalize_job_skills(
        job_skills=job_skills,
        job_title=job_title,
        job_description=job_description,
        job_requirements=job_requirements,
    )

    required_items = [s for s in normalized_job_skills if s["isRequired"]]
    preferred_items = [s for s in normalized_job_skills if not s["isRequired"]]

    # If a job only listed optional skills, treat them as the evaluated skill set for skillMatchPercentage
    primary_skill_items = required_items if required_items else preferred_items

    matched_skills: List[str] = []
    missing_required_skills: List[str] = []
    missing_preferred_skills: List[str] = []
    required_matched_skills: List[str] = []
    preferred_matched_skills: List[str] = []
    matched_skill_details: List[Dict[str, Any]] = []
    missing_skill_details: List[Dict[str, Any]] = []

    req_matched_weight = 0.0
    req_total_weight = 0.0
    pref_matched_weight = 0.0
    pref_total_weight = 0.0

    for item in normalized_job_skills:
        job_keys = item["_keys"]
        matched_cand_label = None
        match_type = None

        for cand_label, cand_keys in candidate_entries:
            if job_keys & cand_keys:
                matched_cand_label = cand_label
                match_type = "exact" if cand_label.strip().lower() == item["name"].lower() else "alias"
                break

        weight = item["importanceWeight"]
        if item["isRequired"]:
            req_total_weight += weight
        else:
            pref_total_weight += weight

        if matched_cand_label:
            matched_skills.append(item["name"])
            if item["isRequired"]:
                required_matched_skills.append(item["name"])
                req_matched_weight += weight
            else:
                preferred_matched_skills.append(item["name"])
                pref_matched_weight += weight
            matched_skill_details.append({
                "skill": item["name"],
                "matchedWith": matched_cand_label,
                "isRequired": item["isRequired"],
                "importanceWeight": weight,
                "matchType": match_type,
            })
        else:
            if item["isRequired"]:
                missing_required_skills.append(item["name"])
            else:
                missing_preferred_skills.append(item["name"])
            missing_skill_details.append({
                "skill": item["name"],
                "isRequired": item["isRequired"],
                "importanceWeight": weight,
            })

    missing_skills = missing_required_skills + missing_preferred_skills

    # Skill-match percentage (against required skills, or all listed if none marked required)
    if required_items:
        skill_match_pct = _round_pct((len(required_matched_skills) / len(required_items)) * 100.0)
        weighted_req_pct = _round_pct((req_matched_weight / req_total_weight) * 100.0) if req_total_weight > 0 else 0
    elif preferred_items:
        skill_match_pct = _round_pct((len(preferred_matched_skills) / len(preferred_items)) * 100.0)
        weighted_req_pct = _round_pct((pref_matched_weight / pref_total_weight) * 100.0) if pref_total_weight > 0 else 0
    else:
        skill_match_pct = 0
        weighted_req_pct = 0

    total_job_skills = len(normalized_job_skills)
    overall_skill_coverage_pct = (
        _round_pct((len(matched_skills) / total_job_skills) * 100.0) if total_job_skills > 0 else 0
    )

    total_weighted_all = req_total_weight + (pref_total_weight * 0.5)
    matched_weighted_all = req_matched_weight + (pref_matched_weight * 0.5)
    weighted_skill_match_pct = (
        _round_pct((matched_weighted_all / total_weighted_all) * 100.0) if total_weighted_all > 0 else 0
    )

    # ------------------------------------------------------------------
    # Explainable Multi-Factor Scoring Model (Normalized to 0 - 100)
    # ------------------------------------------------------------------
    active_factors: List[Dict[str, Any]] = []

    if required_items:
        active_factors.append({
            "key": "requiredSkills",
            "label": "Required Skills Match",
            "baseWeight": 60.0,
            "rawPct": (req_matched_weight / req_total_weight) * 100.0 if req_total_weight > 0 else 0.0,
            "details": (
                f"Matched {len(required_matched_skills)} of {len(required_items)} required job skills "
                f"({skill_match_pct}%)."
            ),
        })

    if preferred_items:
        active_factors.append({
            "key": "preferredSkills",
            "label": "Preferred / Bonus Skills",
            "baseWeight": 15.0 if required_items else 75.0,
            "rawPct": (pref_matched_weight / pref_total_weight) * 100.0 if pref_total_weight > 0 else 0.0,
            "details": (
                f"Matched {len(preferred_matched_skills)} of {len(preferred_items)} preferred/optional skills."
            ),
        })

    job_context_text = " ".join(p for p in [job_title, job_description, job_requirements] if p).strip()
    if job_context_text:
        job_context_skills = extract_skills(job_context_text)
        # Also extract meaningful domain keywords (>= 3 chars) from title + requirements
        stop_words = {
            "and", "the", "for", "with", "that", "this", "from", "are", "you", "will",
            "our", "your", "have", "has", "into", "using", "build", "work", "team",
            "role", "seeking", "looking", "strong", "experience", "proficiency", "modern"
        }
        title_tokens = {
            t for t in re.findall(r"[a-zA-Z0-9#+.]{3,}", f"{job_title} {job_requirements}".lower())
            if t not in stop_words
        }

        cand_all_keys: Set[str] = set()
        for _, ks in candidate_entries:
            cand_all_keys.update(ks)
        resume_lower = (resume_text or "").lower()

        context_hits = 0
        context_total = 0

        if job_context_skills:
            context_total += len(job_context_skills)
            for js in job_context_skills:
                js_keys = normalize_skill_keys(js)
                if js_keys & cand_all_keys or (resume_lower and js.lower() in resume_lower):
                    context_hits += 1

        if resume_lower and title_tokens:
            sample_tokens = sorted(title_tokens)[:12]
            context_total += len(sample_tokens)
            for tok in sample_tokens:
                if tok in cand_all_keys or any(tok in ck for ck in cand_all_keys) or tok in resume_lower:
                    context_hits += 1

        # Optional bonus alignment if experience list is provided and non-empty
        if experience is not None and isinstance(experience, list):
            context_total += 1
            if len(experience) > 0:
                context_hits += 1

        context_raw_pct = (context_hits / context_total) * 100.0 if context_total > 0 else overall_skill_coverage_pct
        active_factors.append({
            "key": "roleAndKeywordAlignment",
            "label": "Role & Keyword Alignment",
            "baseWeight": 15.0,
            "rawPct": min(100.0, context_raw_pct),
            "details": (
                f"Aligned {context_hits} of {context_total} role, requirement, and domain context signals."
                if context_total > 0
                else "Evaluated role keyword alignment from job profile."
            ),
        })

    if ats_score is not None:
        clamped_ats = max(0.0, min(100.0, float(ats_score)))
        active_factors.append({
            "key": "resumeAtsQuality",
            "label": "Resume ATS Readiness",
            "baseWeight": 10.0,
            "rawPct": clamped_ats,
            "details": f"Resume ATS readiness score is { _round_pct(clamped_ats) }/100.",
        })

    total_base_weight = sum(f["baseWeight"] for f in active_factors)
    components: List[Dict[str, Any]] = []
    raw_total_score = 0.0

    if total_base_weight > 0:
        for f in active_factors:
            norm_weight = (f["baseWeight"] / total_base_weight) * 100.0
            earned = (f["rawPct"] / 100.0) * norm_weight
            raw_total_score += earned
            components.append({
                "key": f["key"],
                "label": f["label"],
                "score": round(earned, 1),
                "maxScore": round(norm_weight, 1),
                "weightPercentage": round(norm_weight, 1),
                "rawPercentage": _round_pct(f["rawPct"]),
                "details": f["details"],
            })

    overall_match_score = max(0, min(100, int(round(raw_total_score))))

    if overall_match_score >= 85:
        match_rating = "Excellent Match"
    elif overall_match_score >= 70:
        match_rating = "Strong Match"
    elif overall_match_score >= 55:
        match_rating = "Good Match"
    elif overall_match_score >= 35:
        match_rating = "Partial Match"
    else:
        match_rating = "Low Match"

    if total_job_skills > 0:
        summary = (
            f"Overall match score of {overall_match_score}/100 ({match_rating}): "
            f"matched {len(required_matched_skills)}/{len(required_items) if required_items else len(primary_skill_items)} "
            f"required skills ({skill_match_pct}% skill match)."
        )
        if missing_required_skills:
            summary += f" Missing required: {', '.join(missing_required_skills[:5])}."
    else:
        summary = "No job skills were specified for comparison."

    # Human-readable recommendation reasons explaining skill overlap
    recommendation_reasons: List[str] = []
    if required_items:
        match_reason = f"Matches {len(required_matched_skills)} of {len(required_items)} required skills."
        recommendation_reasons.append(match_reason)
        if preferred_matched_skills:
            recommendation_reasons.append(
                f"Also matches {len(preferred_matched_skills)} of {len(preferred_items)} preferred skills "
                f"({', '.join(preferred_matched_skills[:3])})."
            )
        if required_matched_skills:
            recommendation_reasons.append(
                f"Overlapping required skills ({skill_match_pct}%): {', '.join(required_matched_skills[:5])}."
            )
        if 0 < len(missing_required_skills) <= 2 and len(required_matched_skills) > 0:
            skill_word = "skill" if len(missing_required_skills) == 1 else "skills"
            recommendation_reasons.append(
                f"Only missing {len(missing_required_skills)} required {skill_word}: "
                f"{', '.join(missing_required_skills)}."
            )
    elif preferred_items:
        match_reason = f"Matches {len(preferred_matched_skills)} of {len(preferred_items)} listed skills."
        recommendation_reasons.append(match_reason)
        if preferred_matched_skills:
            recommendation_reasons.append(
                f"Overlapping skills ({skill_match_pct}%): {', '.join(preferred_matched_skills[:5])}."
            )
    else:
        match_reason = "Evaluated based on role and keyword alignment."
        recommendation_reasons.append(match_reason)

    if len(matched_skills) == 0:
        overlap_tier = "None"
    elif skill_match_pct >= 60:
        overlap_tier = "High"
    elif skill_match_pct >= 35:
        overlap_tier = "Moderate"
    else:
        overlap_tier = "Low"

    recommendations: List[str] = []
    if missing_required_skills:
        recommendations.append(
            f"Prioritize acquiring or highlighting required skills: {', '.join(missing_required_skills[:4])}."
        )
    if missing_preferred_skills:
        recommendations.append(
            f"Add preferred bonus skills to strengthen competitiveness: {', '.join(missing_preferred_skills[:3])}."
        )
    if job_title:
        recommendations.append(
            f"Tailor project bullet points to demonstrate direct impact relevant to '{job_title}'."
        )
    if not recommendations:
        recommendations.append("Strong alignment across all required skills; emphasize measurable project outcomes.")

    match_breakdown = {
        "overallScore": overall_match_score,
        "rating": match_rating,
        "overlapTier": overlap_tier,
        "matchReason": match_reason,
        "recommendationReasons": recommendation_reasons,
        "skillMatchPercentage": skill_match_pct,
        "weightedSkillMatchPercentage": weighted_skill_match_pct,
        "overallSkillCoveragePercentage": overall_skill_coverage_pct,
        "counts": {
            "totalJobSkills": total_job_skills,
            "requiredSkillsTotal": len(required_items),
            "requiredSkillsMatched": len(required_matched_skills),
            "requiredSkillsMissing": len(missing_required_skills),
            "preferredSkillsTotal": len(preferred_items),
            "preferredSkillsMatched": len(preferred_matched_skills),
            "preferredSkillsMissing": len(missing_preferred_skills),
            "candidateSkillsTotal": len(candidate_entries),
            "matchedSkillsTotal": len(matched_skills),
        },
        "requiredMatchedSkills": required_matched_skills,
        "requiredMissingSkills": missing_required_skills,
        "preferredMatchedSkills": preferred_matched_skills,
        "preferredMissingSkills": missing_preferred_skills,
        "matchedSkillDetails": matched_skill_details,
        "missingSkillDetails": missing_skill_details,
        "components": components,
        "summary": summary,
    }

    return {
        "jobTitle": job_title or None,
        "matchedSkills": matched_skills,
        "missingSkills": missing_skills,
        "requiredMatchedSkills": required_matched_skills,
        "requiredMissingSkills": missing_required_skills,
        "preferredMatchedSkills": preferred_matched_skills,
        "preferredMissingSkills": missing_preferred_skills,
        "requiredMatchedCount": len(required_matched_skills),
        "requiredTotalCount": len(required_items),
        "matchedSkillCount": len(matched_skills),
        "overlapTier": overlap_tier,
        "matchReason": match_reason,
        "recommendationReasons": recommendation_reasons,
        "skillMatchPercentage": skill_match_pct,
        "weightedSkillMatchPercentage": weighted_skill_match_pct,
        "overallSkillCoveragePercentage": overall_skill_coverage_pct,
        "matchScore": overall_match_score,
        "matchRating": match_rating,
        "matchBreakdown": match_breakdown,
        "recommendations": recommendations,
    }


def recommend_jobs_for_candidate(
    resume_skills: Optional[List[str]] = None,
    jobs: Optional[List[Dict[str, Any]]] = None,
    ats_score: Optional[float] = None,
    resume_text: str = "",
    experience: Optional[List[str]] = None,
    min_skill_match_pct: float = 0.0,
    min_matched_skills: int = 1,
    limit: Optional[int] = None,
) -> List[Dict[str, Any]]:
    """
    Evaluate a list of jobs against the candidate's extracted skills and return
    jobs ranked by skill overlap, each with human-readable recommendation reasons
    such as 'Matches 5 of 6 required skills.'.
    """
    if not jobs or not isinstance(jobs, list):
        return []

    cand_skills = list(resume_skills) if isinstance(resume_skills, list) else []
    if not cand_skills and resume_text:
        cand_skills = extract_skills(resume_text)

    has_candidate_skills = len(cand_skills) > 0
    evaluated: List[Dict[str, Any]] = []

    for job in jobs:
        if not isinstance(job, dict):
            continue
        if (job.get("status") or "active").lower() != "active":
            continue

        job_skills = job.get("skills") if job.get("skills") else job.get("requiredSkills")
        comparison = compare_skills_with_job(
            resume_skills=cand_skills,
            job_skills=job_skills,
            job_title=job.get("title") or job.get("jobTitle") or "",
            job_description=job.get("description") or "",
            job_requirements=job.get("requirements") or "",
            ats_score=ats_score,
            resume_text=resume_text,
            experience=experience,
        )

        if has_candidate_skills:
            if comparison["matchedSkillCount"] < max(0, int(min_matched_skills)):
                continue
            if comparison["skillMatchPercentage"] < float(min_skill_match_pct):
                continue
        else:
            comparison["matchReason"] = "Upload your resume to compute skill overlap."
            comparison["recommendationReasons"] = ["Upload your resume to see personalized skill overlap."]

        job_id = job.get("id") or job.get("_id")
        evaluated.append({
            "jobId": str(job_id) if job_id is not None else None,
            "id": str(job_id) if job_id is not None else None,
            "title": job.get("title") or job.get("jobTitle"),
            "company": job.get("company"),
            "location": job.get("location"),
            **comparison,
        })

    evaluated.sort(
        key=lambda item: (
            item["skillMatchPercentage"],
            item["requiredMatchedCount"],
            item["matchedSkillCount"],
            item["matchScore"],
        ),
        reverse=True,
    )

    if limit is not None and limit > 0:
        return evaluated[:limit]
    return evaluated
