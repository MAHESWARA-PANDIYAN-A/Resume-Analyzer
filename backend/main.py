import json
import os
import re
import time
import logging
from pathlib import Path
from typing import Any

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

import google.generativeai as genai

# Setup logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class ResumeText(BaseModel):
    text: str


def load_local_env() -> None:
    env_path = Path(__file__).with_name(".env")
    if not env_path.exists():
        logger.warning(".env file not found. Using default environment variables.")
        return

    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip("'\""))


load_local_env()

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL_NAME = os.getenv("GEMINI_MODEL", "gemini-1.5-flash").strip()

genai_configured = False
model = None

if GEMINI_API_KEY and GEMINI_API_KEY != "your_gemini_api_key_here":
    try:
        genai.configure(api_key=GEMINI_API_KEY)
        model = genai.GenerativeModel(GEMINI_MODEL_NAME)
        genai_configured = True
        logger.info(f"Gemini configured with model: {GEMINI_MODEL_NAME}")
    except Exception as e:
        logger.error(f"Failed to configure Gemini: {e}")
else:
    logger.warning("GEMINI_API_KEY is missing or placeholder. Running in fallback mode.")


def build_fallback_analysis(text: str, reason: str) -> dict[str, Any]:
    """Generates a simple heuristic-based analysis when AI is unavailable."""
    text_lower = text.lower()
    word_count = len(text.split())
    
    # Simple skill detection
    keyword_groups = {
        "languages": ["python", "java", "javascript", "typescript", "sql", "c++", "c#", "ruby"],
        "frontend": ["react", "angular", "vue", "html", "css", "tailwind", "next.js"],
        "backend": ["node", "django", "flask", "fastapi", "postgres", "mongodb", "redis"],
        "devops": ["docker", "kubernetes", "aws", "azure", "gcp", "jenkins", "terraform"],
    }
    
    detected_skills = []
    for group in keyword_groups.values():
        for word in group:
            if word in text_lower:
                detected_skills.append(word)
    
    detected_skills = sorted(list(set(detected_skills)))
    
    score = 4
    if len(detected_skills) >= 8: score += 3
    elif len(detected_skills) >= 4: score += 2
    
    if "experience" in text_lower or "work" in text_lower: score += 1
    if "education" in text_lower: score += 1
    if "projects" in text_lower: score += 1
    
    score = min(score, 9)
    
    strengths = [
        f"Detected {len(detected_skills)} technical keywords." if detected_skills else "Resume text extracted successfully.",
        "Clear section markers found." if "experience" in text_lower and "education" in text_lower else "Document is readable by ATS.",
        "Good word count for a professional resume." if 300 < word_count < 800 else "Standard resume format detected."
    ]
    
    improvements = [
        "Include more quantified achievements (e.g., 'Improved performance by 20%').",
        "Add a clearer focus on results rather than just responsibilities.",
        "Ensure consistent formatting for dates and locations."
    ]
    
    missing = []
    if "portfolio" not in text_lower and "github" not in text_lower: missing.append("Portfolio or GitHub link")
    if "%" not in text and "achieved" not in text_lower: missing.append("Quantified metrics")
    if len(detected_skills) < 5: missing.append("Core technical competencies")

    return {
        "score": score,
        "strengths": strengths[:3],
        "improvements": improvements[:3],
        "missing": missing[:3],
        "summary": f"Fallback analysis: The resume has {word_count} words and several key sections. To improve, focus on adding more specific industry keywords and measurable results.",
        "detected_skills": detected_skills,
        "mode": "fallback",
        "reason": reason,
    }


def analyze_with_gemini(text: str) -> dict[str, Any]:
    if not genai_configured or model is None:
        return build_fallback_analysis(text, "Gemini not configured")

    prompt = f"""
You are an expert ATS (Applicant Tracking System) and Career Coach. 
Analyze the following resume text and provide a detailed JSON response.

RESUME TEXT:
\"\"\"
{text}
\"\"\"

RESPONSE REQUIREMENTS:
- Return ONLY valid JSON.
- "score": A professional ATS score from 0 to 10 (float or int).
- "strengths": Top 3 strengths as specific strings.
- "improvements": Top 3 areas for improvement as specific strings.
- "missing": Top 3 missing elements or keywords for a modern tech role.
- "summary": A 2-3 sentence professional summary of the resume's quality.
- "detected_skills": A list of technical skills found in the text.

JSON SCHEMA:
{{
  "score": number,
  "strengths": [string, string, string],
  "improvements": [string, string, string],
  "missing": [string, string, string],
  "summary": string,
  "detected_skills": [string]
}}
""".strip()

    for attempt in range(3):
        try:
            response = model.generate_content(
                prompt,
                generation_config={
                    "temperature": 0.2,
                    "max_output_tokens": 800,
                },
            )
            
            # Clean response text from potential markdown blocks
            cleaned_text = response.text
            if "```json" in cleaned_text:
                cleaned_text = cleaned_text.split("```json")[1].split("```")[0]
            elif "```" in cleaned_text:
                cleaned_text = cleaned_text.split("```")[1].split("```")[0]
            
            parsed = json.loads(cleaned_text.strip())
            parsed["mode"] = "ai"
            parsed["reason"] = ""
            return parsed
            
        except Exception as exc:
            logger.error(f"Gemini attempt {attempt+1} failed: {exc}")
            if attempt == 2:
                return build_fallback_analysis(text, str(exc))
            time.sleep(1)

    return build_fallback_analysis(text, "Unknown error during AI analysis")


@app.get("/health")
async def health() -> dict[str, Any]:
    return {
        "ok": True,
        "gemini_configured": genai_configured,
        "model": GEMINI_MODEL_NAME,
    }


@app.post("/analyze")
async def analyze_resume(body: ResumeText) -> dict[str, Any]:
    text = body.text.strip()
    logger.info(f"Received analysis request. Text length: {len(text)}")

    if len(text) < 150:
        return {
            "error": "Resume text too short. Please provide a more complete document.",
            "mode": "error",
        }

    return analyze_with_gemini(text)
