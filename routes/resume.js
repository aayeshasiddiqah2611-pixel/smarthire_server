/**
 * routes/resume.js
 * Resume management routes (all protected).
 *
 *   POST   /api/resume/upload     — upload a PDF/DOCX file
 *   GET    /api/resume            — list current user's resumes
 *   GET    /api/resume/:id        — get a single resume (with full text)
 *   DELETE /api/resume/:id        — soft-delete a resume
 */

const express = require('express');
const router  = express.Router();

const {
  uploadResume,
  getUserResumes,
  getResumeById,
  deleteResume,
} = require('../controllers/resumeController');

const { protect }       = require('../middleware/auth');
const { handleUpload }  = require('../middleware/upload');

// All resume routes require authentication
router.use(protect);

router.post('/upload',  handleUpload, uploadResume);
router.get('/',         getUserResumes);
router.get('/:id',      getResumeById);
router.delete('/:id',   deleteResume);

module.exports = router;