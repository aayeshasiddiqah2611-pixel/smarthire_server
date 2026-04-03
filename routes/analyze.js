/**
 * routes/analyze.js
 * AI resume analysis routes (all protected).
 *
 *   POST /api/analyze                            — analyze raw text directly
 *   POST /api/analyze/resume/:resumeId           — analyze a stored resume
 *   GET  /api/analyze/resume/:resumeId/history   — get all analyses for a resume
 */

const express = require('express');
const router  = express.Router();

const {
  analyzeText,
  analyzeResumById,
  getAnalysisHistory,
} = require('../controllers/analyzeController');

const { protect }         = require('../middleware/auth');
const { validateAnalyze } = require('../middleware/validate');

// All analyze routes require authentication
router.use(protect);

// POST /api/analyze — analyze raw resume text + job description
router.post('/', validateAnalyze, analyzeText);

// POST /api/analyze/resume/:resumeId — analyze a previously uploaded resume
router.post('/resume/:resumeId', analyzeResumById);

// GET /api/analyze/resume/:resumeId/history — list past analyses
router.get('/resume/:resumeId/history', getAnalysisHistory);

module.exports = router;