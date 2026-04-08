import { useState } from "react";
import * as pdfjsLib from "pdfjs-dist";

// Setup worker using cdn for better compatibility in different environments
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;

const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || "http://localhost:8001";

async function extractTextFromPDF(file) {
  const arrayBuffer = await file.arrayBuffer();
  try {
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    let fullText = "";

    for (let i = 1; i <= pdf.numPages; i += 1) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const pageText = content.items
        .map((item) => ("str" in item ? item.str : ""))
        .join(" ");
      fullText += `${pageText}\n`;
    }

    return fullText.trim();
  } catch (err) {
    console.error("PDF Extraction Error:", err);
    throw new Error("Failed to parse PDF. It might be scrambled, encrypted, or a scanned image.");
  }
}

export default function App() {
  const [file, setFile] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  const handleAnalyze = async () => {
    if (!file) {
      setError("Please select a PDF file first.");
      return;
    }

    if (!file.type.includes("pdf")) {
      setError("Only PDF files are supported.");
      return;
    }

    setLoading(true);
    setError("");
    setResult(null);

    try {
      setStatus("Extracting resume content...");
      const text = await extractTextFromPDF(file);

      if (!text || text.length < 150) {
        throw new Error("Extracted text is too short. Try a different PDF format.");
      }

      setStatus("Analyzing with AI...");

      const res = await fetch(`${API_BASE_URL}/analyze`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text: text.slice(0, 8000), // Larger limit for Flash model
        }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || `Server responded with ${res.status}`);
      }

      const data = await res.json();
      setResult(data);
      setStatus("");
    } catch (err) {
      console.error(err);
      setError(err.message || "Failed to analyze resume. Please check your connection.");
      setStatus("");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: 840, margin: "60px auto", padding: "0 20px" }}>
      <header style={{ textAlign: 'center', marginBottom: 48 }}>
        <h1 style={{ fontSize: '3rem', marginBottom: 12, background: 'linear-gradient(90deg, #818cf8, #c084fc)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
          Resume Intelligence
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '1.2rem' }}>
          Instantly optimize your resume for modern Applicant Tracking Systems.
        </p>
      </header>

      <div className="card" style={{ borderStyle: 'dashed', textAlign: 'center', padding: '40px' }}>
        <p style={{ marginBottom: 20, color: 'var(--text-muted)' }}>
          {file ? `Selected: ${file.name}` : "Upload your resume (PDF format only)"}
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
          <input
            type="file"
            accept=".pdf"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            style={{ maxWidth: 300 }}
          />
          <button 
            onClick={handleAnalyze} 
            disabled={loading || !file}
            style={{ minWidth: 200, justifyContent: 'center' }}
          >
            {loading ? (
              <span className="loading-dots">{status}</span>
            ) : "Start AI Analysis"}
          </button>
        </div>
        {error && (
          <p style={{ color: '#f87171', marginTop: 16, fontSize: '0.9rem' }}>
            ⚠️ {error}
          </p>
        )}
      </div>

      {result && (
        <div style={{ opacity: 0, animation: 'fadeIn 0.5s forwards' }}>
          <div className="grid">
            <div className="card" style={{ textAlign: 'center' }}>
              <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginBottom: 8 }}>ATS MATCH SCORE</p>
              <div className="score-badge" style={{ borderColor: result.score > 7 ? '#34d399' : result.score > 4 ? '#fbbf24' : '#f87171' }}>
                {result.score}
              </div>
              <p style={{ fontSize: '0.9rem' }}>
                Mode: <span style={{ textTransform: 'uppercase', fontStyle: 'italic', color: result.mode === 'ai' ? '#c084fc' : '#94a3b8' }}>{result.mode}</span>
                {result.reason && <span style={{ display: 'block', fontSize: '0.8rem', color: '#f87171' }}>{result.reason}</span>}
              </p>
            </div>

            <div className="card">
              <h3>Professional Summary</h3>
              <p style={{ color: 'var(--text-muted)', marginTop: 12, fontSize: '0.95rem', lineHeight: 1.6 }}>{result.summary}</p>
              <div style={{ marginTop: 24, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {(result.detected_skills || []).slice(0, 10).map((skill, index) => (
                  <span key={index} className="tag">{skill}</span>
                ))}
              </div>
            </div>
          </div>

          <div className="grid">
            <div className="card">
              <h3 style={{ color: '#34d399', display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>✨</span> Core Strengths
              </h3>
              <ul style={{ listStyle: 'none', marginTop: 16 }}>
                {(result.strengths || []).map((item, index) => (
                  <li key={index} style={{ marginBottom: 12, borderLeft: '2px solid #34d399', paddingLeft: 12 }}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="card">
              <h3 style={{ color: '#fbbf24', display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>🚀</span> Areas for Improvement
              </h3>
              <ul style={{ listStyle: 'none', marginTop: 16 }}>
                {(result.improvements || []).map((item, index) => (
                  <li key={index} style={{ marginBottom: 12, borderLeft: '2px solid #fbbf24', paddingLeft: 12 }}>{item}</li>
                ))}
              </ul>
            </div>
          </div>

          {Array.isArray(result.missing) && result.missing.length > 0 && (
            <div className="card">
              <h3 style={{ color: '#f87171', display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>🎯</span> Critical Missing Elements
              </h3>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 16 }}>
                {result.missing.map((item, index) => (
                  <div key={index} style={{ background: 'rgba(248, 113, 113, 0.1)', padding: '12px 16px', borderRadius: 8, border: '1px solid rgba(248, 113, 113, 0.2)', fontSize: '0.9rem' }}>
                    {item}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
}
