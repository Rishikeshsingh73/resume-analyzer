"""
FastAPI Server for AI-Powered Resume Analyzer.
Exposes endpoints for PDF & DOCX text parsing, cleaning/normalization,
ATS scoring, and skill extraction.
"""

import base64
import binascii
import os
from typing import Optional, Dict, Any, List, Tuple
from fastapi import FastAPI, HTTPException, Request, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from app.parsers.resume_parser import parse_resume_file, parse_resume_bytes, UnsupportedFileTypeError
from app.parsers.pdf_parser import PDFParsingError, PasswordProtectedPDFError
from app.parsers.docx_parser import DOCXParsingError
from app.parsers.cleaner import clean_text
from app.analyzer import (
    extract_contact_info,
    extract_skills,
    extract_education,
    extract_experience,
    extract_resume_entities,
    calculate_ats_score,
    compare_skills_with_job,
    recommend_jobs_for_candidate
)

app = FastAPI(
    title="AI Resume Analyzer Microservice",
    description="High-performance resume parsing (PDF, DOCX) and ATS analysis engine",
    version="1.0.0"
)

# Configurable CORS middleware for local dev and separate cloud deployments
_raw_cors_origins = os.getenv("CORS_ORIGINS", "*").strip()
if _raw_cors_origins == "*" or not _raw_cors_origins:
    _allowed_origins = ["*"]
    _allow_credentials = False
else:
    _allowed_origins = [origin.strip().rstrip("/") for origin in _raw_cors_origins.split(",") if origin.strip()]
    _allow_credentials = True

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=_allow_credentials,
    allow_methods=["*"],
    allow_headers=["*"]
)


def _decode_base64_file(file_content_base64: str) -> bytes:
    """Decode base64 file content (stripping optional data URI prefix)."""
    payload = file_content_base64.strip()
    if "," in payload and payload.lower().startswith("data:"):
        payload = payload.split(",", 1)[1]
    try:
        return base64.b64decode(payload, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise HTTPException(status_code=400, detail=f"Invalid base64 resume file content: {exc}")


def _resolve_resume_content(
    file_path: Optional[str] = None,
    file_content_base64: Optional[str] = None,
    file_name: Optional[str] = None,
    file_type: Optional[str] = None,
    raw_text: Optional[str] = None,
    normalize: bool = True,
) -> Tuple[str, Dict[str, Any], Optional[Dict[str, Any]]]:
    """
    Resolve resume text and metadata from local disk path, base64 file bytes, or raw text.
    Supports both same-host path access and cross-service HTTP byte transfer.
    """
    if file_path and os.path.exists(file_path):
        parse_result = parse_resume_file(
            file_path=file_path,
            mime_type=file_type,
            normalize=normalize,
        )
        return parse_result.get("text", ""), parse_result.get("metadata", {}), parse_result

    if file_content_base64:
        file_bytes = _decode_base64_file(file_content_base64)
        effective_name = file_name or (os.path.basename(file_path) if file_path else "resume.pdf")
        parse_result = parse_resume_bytes(
            file_bytes=file_bytes,
            file_name=effective_name,
            mime_type=file_type,
            normalize=normalize,
        )
        return parse_result.get("text", ""), parse_result.get("metadata", {}), parse_result

    if file_path:
        raise FileNotFoundError(f"File not found at: {file_path}")

    if raw_text:
        cleaned = clean_text(raw_text) if normalize else raw_text
        return cleaned, {}, None

    raise HTTPException(
        status_code=400,
        detail="Either filePath, fileContentBase64, or rawText must be provided"
    )


class ParseRequest(BaseModel):
    filePath: Optional[str] = None
    fileContentBase64: Optional[str] = None
    fileName: Optional[str] = None
    fileType: Optional[str] = None
    rawText: Optional[str] = None
    normalize: Optional[bool] = True


class AnalyzeRequest(BaseModel):
    filePath: Optional[str] = None
    fileContentBase64: Optional[str] = None
    fileName: Optional[str] = None
    fileType: Optional[str] = None
    fileSize: Optional[int] = None
    candidateId: Optional[str] = None
    jobRole: Optional[str] = "General Software Engineer"
    jobId: Optional[str] = None
    rawText: Optional[str] = None
    jobSkills: Optional[List[Any]] = None
    requiredSkills: Optional[List[Any]] = None
    jobDescription: Optional[str] = None
    jobRequirements: Optional[str] = None


class SkillMatchRequest(BaseModel):
    resumeSkills: Optional[List[str]] = None
    filePath: Optional[str] = None
    fileContentBase64: Optional[str] = None
    fileName: Optional[str] = None
    fileType: Optional[str] = None
    rawText: Optional[str] = None
    jobSkills: Optional[List[Any]] = None
    requiredSkills: Optional[List[Any]] = None
    jobTitle: Optional[str] = None
    jobRole: Optional[str] = None
    jobDescription: Optional[str] = None
    jobRequirements: Optional[str] = None
    atsScore: Optional[float] = None


class RecommendJobsRequest(BaseModel):
    resumeSkills: Optional[List[str]] = None
    filePath: Optional[str] = None
    fileContentBase64: Optional[str] = None
    fileName: Optional[str] = None
    fileType: Optional[str] = None
    rawText: Optional[str] = None
    jobs: List[Dict[str, Any]]
    atsScore: Optional[float] = None
    minSkillMatchPercentage: Optional[float] = 0.0
    minMatchedSkills: Optional[int] = 1
    limit: Optional[int] = None


@app.get("/")
def root():
    """Root endpoint for platform health probes."""
    return {
        "status": "ok",
        "service": "ai-resume-analyzer",
        "health": "/health",
        "docs": "/docs"
    }


@app.get("/health")
def health_check():
    """Health check endpoint used by Node.js backend and monitoring."""
    return {
        "status": "ok",
        "service": "ai-resume-analyzer",
        "supported_formats": ["pdf", "docx", "txt"],
        "version": "1.0.0"
    }


@app.post("/api/ai/parse-resume")
@app.post("/parse")
async def parse_resume_endpoint(request: Request):
    """
    Parse an uploaded resume file (PDF, DOCX) or file path on disk,
    extract plain text, normalize whitespace, and remove unnecessary characters.
    Handles both JSON payload (filePath/rawText) and multipart/form-data (file upload).
    """
    try:
        content_type = request.headers.get("content-type", "")

        # 1. Handle multipart/form-data (direct file upload)
        if "multipart/form-data" in content_type:
            form = await request.form()
            file = form.get("file")
            if file and hasattr(file, "read"):
                content = await file.read()
                result = parse_resume_bytes(
                    file_bytes=content,
                    file_name=getattr(file, "filename", "resume"),
                    mime_type=getattr(file, "content_type", None),
                    normalize=True
                )
                return {"status": "success", "data": result}
            raise HTTPException(status_code=400, detail="No file field provided in multipart form")

        # 2. Handle application/json
        try:
            body = await request.json()
        except Exception:
            body = {}

        file_path = body.get("filePath")
        file_content_base64 = body.get("fileContentBase64")
        file_name = body.get("fileName")
        file_type = body.get("fileType")
        raw_text = body.get("rawText")
        normalize = body.get("normalize", True)

        cleaned, _, parse_result = _resolve_resume_content(
            file_path=file_path,
            file_content_base64=file_content_base64,
            file_name=file_name,
            file_type=file_type,
            raw_text=raw_text,
            normalize=normalize,
        )

        if parse_result is not None:
            return {"status": "success", "data": parse_result}

        return {
            "status": "success",
            "data": {
                "text": cleaned,
                "raw_text": raw_text,
                "word_count": len(cleaned.split()),
                "char_count": len(cleaned),
                "format": "text"
            }
        }

    except HTTPException:
        raise
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except (PDFParsingError, DOCXParsingError, UnsupportedFileTypeError) as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Unexpected parsing error: {str(e)}")


@app.post("/api/ai/extract-skills")
@app.post("/extract-skills")
async def extract_skills_endpoint(request: Request):
    """
    Extract technical and relevant professional skills, education, and experience
    from plain text or an uploaded resume document (PDF, DOCX).
    Returns structured JSON such as:
    {
      "skills": ["Python", "SQL", "React"],
      "education": ["B.Tech"],
      "experience": []
    }
    """
    try:
        content_type = request.headers.get("content-type", "")
        extracted_text = ""

        if "multipart/form-data" in content_type:
            form = await request.form()
            file = form.get("file")
            if file and hasattr(file, "read"):
                content = await file.read()
                parse_result = parse_resume_bytes(
                    file_bytes=content,
                    file_name=getattr(file, "filename", "resume"),
                    mime_type=getattr(file, "content_type", None),
                    normalize=True
                )
                extracted_text = parse_result.get("text", "")
            else:
                raise HTTPException(status_code=400, detail="No file field provided in multipart form")
        else:
            try:
                body = await request.json()
            except Exception:
                body = {}

            extracted_text, _, _ = _resolve_resume_content(
                file_path=body.get("filePath"),
                file_content_base64=body.get("fileContentBase64"),
                file_name=body.get("fileName"),
                file_type=body.get("fileType"),
                raw_text=body.get("rawText") or body.get("text"),
                normalize=True,
            )

        entities = extract_resume_entities(extracted_text)

        return {
            "status": "success",
            "data": {
                "skills": entities["skills"],
                "education": entities["education"],
                "experience": entities["experience"]
            }
        }
    except HTTPException:
        raise
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except (PDFParsingError, DOCXParsingError, UnsupportedFileTypeError) as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Skill extraction failed: {str(e)}")


@app.post("/api/ai/analyze-resume")
@app.post("/analyze")
async def analyze_resume_endpoint(request: AnalyzeRequest):
    """
    Full AI analysis endpoint called by Node.js backend.
    Parses resume using PDF/DOCX parser (via local path or base64 bytes), extracts plain text,
    normalizes whitespace, and returns ATS score, matched skills, education, experience,
    contact info, and recommendations.
    """
    try:
        extracted_text, metadata, _ = _resolve_resume_content(
            file_path=request.filePath,
            file_content_base64=request.fileContentBase64,
            file_name=request.fileName,
            file_type=request.fileType,
            raw_text=request.rawText,
            normalize=True,
        )

        contact_info = extract_contact_info(extracted_text)
        entities = extract_resume_entities(extracted_text)
        extracted_skills = entities["skills"]
        ats_data = calculate_ats_score(extracted_text, extracted_skills, contact_info)

        target_job_skills = request.jobSkills if request.jobSkills is not None else request.requiredSkills
        has_job_context = bool(target_job_skills or request.jobDescription or request.jobRequirements)

        if has_job_context:
            match_result = compare_skills_with_job(
                resume_skills=extracted_skills,
                job_skills=target_job_skills,
                job_title=request.jobRole or "",
                job_description=request.jobDescription or "",
                job_requirements=request.jobRequirements or "",
                ats_score=ats_data["atsScore"],
                resume_text=extracted_text,
                experience=entities["experience"],
            )
            matched_skills = match_result["matchedSkills"]
            missing_skills = match_result["missingSkills"]
            skill_match_pct = match_result["skillMatchPercentage"]
            match_score = match_result["matchScore"]
            match_breakdown = match_result["matchBreakdown"]
            recommendations = match_result["recommendations"] + [
                r for r in ats_data["recommendations"] if r not in match_result["recommendations"]
            ]
        else:
            matched_skills = extracted_skills
            standard_expected = ["Docker", "Kubernetes", "AWS", "CI/CD"]
            missing_skills = [s for s in standard_expected if s not in matched_skills]
            skill_match_pct = None
            match_score = None
            match_breakdown = None
            recommendations = ats_data["recommendations"]

        response_data: Dict[str, Any] = {
            "atsScore": ats_data["atsScore"],
            "rating": ats_data["rating"],
            "breakdown": ats_data["breakdown"],
            "matchedSkills": matched_skills,
            "missingSkills": missing_skills,
            "recommendations": recommendations,
            "extractedText": extracted_text,
            "parsedData": {
                "skills": extracted_skills,
                "education": entities["education"],
                "experience": entities["experience"],
                "contactInfo": contact_info,
                "metadata": metadata
            }
        }
        if match_breakdown is not None:
            response_data["skillMatchPercentage"] = skill_match_pct
            response_data["matchScore"] = match_score
            response_data["matchBreakdown"] = match_breakdown

        return {
            "status": "success",
            "data": response_data
        }

    except HTTPException:
        raise
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except (PDFParsingError, DOCXParsingError, UnsupportedFileTypeError) as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Analysis failed: {str(e)}")


@app.post("/api/ai/match-skills")
@app.post("/match")
async def match_skills_endpoint(request: SkillMatchRequest):
    """
    Compare resume skills (or parsed resume file/text) with required job skills.
    Returns matchedSkills, missingSkills, skillMatchPercentage, and overall explainable matchScore.
    """
    try:
        resume_skills = list(request.resumeSkills) if request.resumeSkills else []
        extracted_text = ""
        experience: Optional[List[str]] = None
        ats_score = request.atsScore

        if request.filePath or request.fileContentBase64 or request.rawText:
            extracted_text, _, _ = _resolve_resume_content(
                file_path=request.filePath,
                file_content_base64=request.fileContentBase64,
                file_name=request.fileName,
                file_type=request.fileType,
                raw_text=request.rawText,
                normalize=True,
            )

        if extracted_text:
            entities = extract_resume_entities(extracted_text)
            if not resume_skills:
                resume_skills = entities["skills"]
            experience = entities["experience"]
            if ats_score is None:
                contact_info = extract_contact_info(extracted_text)
                ats_score = calculate_ats_score(extracted_text, resume_skills, contact_info)["atsScore"]

        job_skills = request.jobSkills if request.jobSkills is not None else request.requiredSkills
        if not job_skills and not request.jobDescription and not request.jobRequirements:
            raise HTTPException(
                status_code=400,
                detail="Either jobSkills/requiredSkills or jobDescription/jobRequirements must be provided"
            )

        result = compare_skills_with_job(
            resume_skills=resume_skills,
            job_skills=job_skills,
            job_title=request.jobTitle or request.jobRole or "",
            job_description=request.jobDescription or "",
            job_requirements=request.jobRequirements or "",
            ats_score=ats_score,
            resume_text=extracted_text,
            experience=experience,
        )

        return {
            "status": "success",
            "data": result
        }
    except HTTPException:
        raise
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except (PDFParsingError, DOCXParsingError, UnsupportedFileTypeError) as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Skill matching failed: {str(e)}")


@app.post("/api/ai/recommend-jobs")
@app.post("/recommend-jobs")
async def recommend_jobs_endpoint(request: RecommendJobsRequest):
    """
    Use the candidate's extracted skills (or resume file/rawText) to find and rank
    jobs with high skill overlap, returning human-readable match reasons such as
    'Matches 5 of 6 required skills.'.
    """
    try:
        resume_skills = list(request.resumeSkills) if request.resumeSkills else []
        extracted_text = ""
        experience: Optional[List[str]] = None
        ats_score = request.atsScore

        if request.filePath or request.fileContentBase64 or request.rawText:
            extracted_text, _, _ = _resolve_resume_content(
                file_path=request.filePath,
                file_content_base64=request.fileContentBase64,
                file_name=request.fileName,
                file_type=request.fileType,
                raw_text=request.rawText,
                normalize=True,
            )

        if extracted_text:
            entities = extract_resume_entities(extracted_text)
            if not resume_skills:
                resume_skills = entities["skills"]
            experience = entities["experience"]
            if ats_score is None:
                contact_info = extract_contact_info(extracted_text)
                ats_score = calculate_ats_score(extracted_text, resume_skills, contact_info)["atsScore"]

        recommended = recommend_jobs_for_candidate(
            resume_skills=resume_skills,
            jobs=request.jobs,
            ats_score=ats_score,
            resume_text=extracted_text,
            experience=experience,
            min_skill_match_pct=request.minSkillMatchPercentage or 0.0,
            min_matched_skills=request.minMatchedSkills if request.minMatchedSkills is not None else 1,
            limit=request.limit,
        )

        return {
            "status": "success",
            "data": {
                "extractedSkills": resume_skills,
                "totalRecommended": len(recommended),
                "jobs": recommended,
            }
        }
    except HTTPException:
        raise
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except (PDFParsingError, DOCXParsingError, UnsupportedFileTypeError) as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Job recommendation failed: {str(e)}")


if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("PORT", "8000"))
    host = os.getenv("HOST", "0.0.0.0")
    reload_enabled = os.getenv("ENV", "development").lower() == "development"
    uvicorn.run("main:app", host=host, port=port, reload=reload_enabled)
