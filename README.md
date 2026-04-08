# AI Resume Analyzer

A professional, high-fidelity AI-powered platform designed to optimize resumes for Applicant Tracking Systems (ATS). This project uses a FastAPI backend powered by Gemini 1.5 Flash and a modern React frontend.

## 🚀 Key Features
- **Intelligent ATS Scoring**: Detailed 0-10 match score based on full resume context.
- **Actionable Insights**: Precise strengths, improvements, and missing keywords detection.
- **Premium Design**: Modern aesthetic with glassmorphism, responsive dashboard, and dark mode.
- **Real-time Extraction**: Fast PDF text parsing using `pdfjs-dist`.

## 🛠️ Tech Stack
- **Frontend**: React, Vanilla CSS (Glassmorphic design).
- **Backend**: FastAPI (Python), Uvicorn.
- **AI**: Google Generative AI (Gemini 1.5 Flash).

## 📦 Setup & Installation

### Backend
1. Create a virtual environment: `python -m venv venv`
2. Activate it: `source venv/bin/activate` (or `.\venv\Scripts\activate` on Windows)
3. Install dependencies: `pip install -r requirements.txt`
4. Create a `.env` file with your `GEMINI_API_KEY`.
5. Run server: `uvicorn main:app --reload --port 8001`

### Frontend
1. Install dependencies: `npm install`
2. Start development server: `npm start` (it will use Port 3001 if 3000 is taken).

## 🛡️ License
MIT
