/**
 * controllers/analyzeController.js
 * AI-powered resume analysis using OpenAI.
 */

const Resume        = require('../models/Resume');
const { analyzeResume }  = require('../utils/aiAnalyzer');
const { sanitizeText }   = require('../utils/parser');

// ── Analyze by raw text ────────────────────────────────────────────────────────
/**
 * POST /api/analyze
 *
 * Accepts resume text + job description directly in the request body.
 * Use this when the client sends text without a prior upload.
 *
 * Body:
 * {
 *   resumeText:     "Full resume text here...",
 *   jobDescription: "Software Engineer at Acme Corp..."
 * }
 *
 * Response 200:
 * {
 *   success: true,
 *   data: {
 *     analysis: {
 *       skillsDetected:  ["JavaScript", "React", "Node.js"],
 *       missingSkills:   ["Docker", "Kubernetes"],
 *       matchPercentage: 76,
 *       suggestions:     ["Add measurable achievements...", ...],
 *       overallFeedback: "Strong candidate with...",
 *       strengthAreas:   ["Frontend development", "API design"],
 *       experienceLevel: "mid",
 *       keywordDensity:  "medium",
 *       tokensUsed:      820,
 *       model:           "gpt-4o-mini"
 *     }
 *   }
 * }
 */
const analyzeText = async (req, res, next) => {
  try {
    const { resumeText, jobDescription } = req.body;

    // Sanitize inputs (cap to ~6000 words to stay within token limits)
    const cleanResume = sanitizeText(resumeText);
    const cleanJD     = sanitizeText(jobDescription, 2000);

    const analysis = await analyzeResume(cleanResume, cleanJD);

    return res.status(200).json({
      success: true,
      data: { analysis },
    });

  } catch (err) {
    // OpenAI API errors
    if (err?.status === 429) {
      return res.status(429).json({
        success: false,
        message: 'AI service rate limit reached. Please wait a moment and try again.',
      });
    }
    if (err?.status === 401) {
      return res.status(500).json({
        success: false,
        message: 'AI service authentication failed. Please contact support.',
      });
    }
    next(err);
  }
};

// ── Analyze a stored resume ────────────────────────────────────────────────────
/**
 * POST /api/analyze/resume/:resumeId
 *
 * Fetches a previously uploaded resume from the DB, then runs AI analysis.
 * Saves the result back into the resume's `analyses` array.
 *
 * Body:
 * {
 *   jobDescription: "Senior Backend Engineer at Stripe..."
 * }
 *
 * Response 200:
 * {
 *   success: true,
 *   data: {
 *     resumeId: "...",
 *     analysis: { ... }
 *   }
 * }
 */
const analyzeResumById = async (req, res, next) => {
  try {
    const { resumeId } = req.params;
    const { jobDescription } = req.body;

    if (!jobDescription?.trim()) {
      return res.status(422).json({
        success: false,
        message: 'jobDescription is required.',
      });
    }

    // Fetch the resume and verify ownership
    const resume = await Resume.findOne({
      _id:    resumeId,
      userId: req.user._id,
    });

    if (!resume) {
      return res.status(404).json({
        success: false,
        message: 'Resume not found.',
      });
    }

    if (!resume.parsedSuccessfully || !resume.extractedText) {
      return res.status(422).json({
        success: false,
        message: 'This resume could not be parsed. Please re-upload or use the text-based endpoint.',
      });
    }

    const cleanJD = sanitizeText(jobDescription, 2000);

    // Run AI analysis
    const analysis = await analyzeResume(resume.extractedText, cleanJD);

    // Persist the analysis result in the resume document
    resume.analyses.push({
      jobDescription: cleanJD,
      skillsDetected:  analysis.skillsDetected,
      missingSkills:   analysis.missingSkills,
      matchPercentage: analysis.matchPercentage,
      suggestions:     analysis.suggestions,
      overallFeedback: analysis.overallFeedback,
      analyzedAt:      new Date(),
    });

    // Keep only the 10 most recent analyses per resume
    if (resume.analyses.length > 10) {
      resume.analyses = resume.analyses.slice(-10);
    }

    await resume.save({ validateBeforeSave: false });

    return res.status(200).json({
      success: true,
      data: {
        resumeId: resume._id,
        analysis,
      },
    });

  } catch (err) {
    if (err?.status === 429) {
      return res.status(429).json({
        success: false,
        message: 'AI service rate limit reached. Please wait a moment and try again.',
      });
    }
    next(err);
  }
};

// ── Get analysis history for a resume ────────────────────────────────────────
/**
 * GET /api/analyze/resume/:resumeId/history
 * Returns all saved analysis results for a given resume.
 */
const getAnalysisHistory = async (req, res, next) => {
  try {
    const resume = await Resume.findOne({
      _id:    req.params.resumeId,
      userId: req.user._id,
    }).select('originalName analyses createdAt');

    if (!resume) {
      return res.status(404).json({ success: false, message: 'Resume not found.' });
    }

    return res.status(200).json({
      success: true,
      data: {
        resumeName: resume.originalName,
        analyses:   resume.analyses.sort((a, b) => new Date(b.analyzedAt) - new Date(a.analyzedAt)),
      },
    });

  } catch (err) {
    next(err);
  }
};

module.exports = { analyzeText, analyzeResumById, getAnalysisHistory };