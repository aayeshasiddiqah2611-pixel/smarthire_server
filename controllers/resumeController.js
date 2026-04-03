/**
 * controllers/resumeController.js
 * Handles resume upload, listing, retrieval, and deletion.
 */

const path    = require('path');
const Resume  = require('../models/Resume');
const User    = require('../models/User');
const { parseResume, sanitizeText } = require('../utils/parser');
const { deleteFile, ALLOWED_MIME_TYPES } = require('../middleware/upload');

// ── Upload resume ─────────────────────────────────────────────────────────────
/**
 * POST /api/resume/upload
 * Accepts a single PDF or DOCX file, parses its text, and stores in DB.
 *
 * Multipart body field: "resume" (file)
 *
 * Response 201:
 * {
 *   success: true,
 *   message: "Resume uploaded and parsed successfully.",
 *   data: { resume: { id, originalName, fileType, wordCount, parsedSuccessfully, createdAt } }
 * }
 */
const uploadResume = async (req, res, next) => {
  // Multer has already placed the file on disk via handleUpload middleware
  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: 'No file uploaded. Please attach a PDF or DOCX file in the "resume" field.',
    });
  }

  const { path: filePath, originalname, mimetype, size } = req.file;

  // Determine file type from MIME
  const fileType = ALLOWED_MIME_TYPES[mimetype];

  let extractedText  = '';
  let wordCount      = 0;
  let parsedOK       = false;

  // ── Parse the file ──────────────────────────────────────────────────────────
  try {
    const parsed = await parseResume(filePath, fileType);
    extractedText = sanitizeText(parsed.text);
    wordCount     = parsed.wordCount;
    parsedOK      = true;
  } catch (parseErr) {
    // Parsing failure is non-fatal — we save the record but flag it
    console.error('[resumeController] parse error:', parseErr.message);
  }

  // ── Save to DB ──────────────────────────────────────────────────────────────
  try {
    const resume = await Resume.create({
      userId:             req.user._id,
      originalName:       originalname,
      fileUrl:            filePath,  // relative to project root
      fileType,
      fileSize:           size,
      extractedText,
      parsedSuccessfully: parsedOK,
    });

    // Increment user's resume counter
    await User.findByIdAndUpdate(req.user._id, { $inc: { resumeCount: 1 } });

    return res.status(201).json({
      success: true,
      message: parsedOK
        ? 'Resume uploaded and parsed successfully.'
        : 'Resume uploaded, but text extraction failed. You can still run analysis manually.',
      data: {
        resume: {
          id:                 resume._id,
          originalName:       resume.originalName,
          fileType:           resume.fileType,
          fileSize:           resume.fileSize,
          wordCount,
          parsedSuccessfully: resume.parsedSuccessfully,
          createdAt:          resume.createdAt,
        },
      },
    });

  } catch (dbErr) {
    // If DB save fails, clean up the uploaded file
    deleteFile(filePath);
    next(dbErr);
  }
};

// ── Get all resumes for current user ──────────────────────────────────────────
/**
 * GET /api/resume
 * Returns a paginated list of the current user's resumes.
 *
 * Query params: page (default 1), limit (default 10)
 *
 * Response 200:
 * {
 *   success: true,
 *   data: {
 *     resumes: [...],
 *     pagination: { total, page, limit, pages }
 *   }
 * }
 */
const getUserResumes = async (req, res, next) => {
  try {
    const page  = Math.max(1, parseInt(req.query.page)  || 1);
    const limit = Math.min(50, parseInt(req.query.limit) || 10);
    const skip  = (page - 1) * limit;

    const [resumes, total] = await Promise.all([
      Resume.find({ userId: req.user._id })
        .select('-extractedText -analyses.jobDescription') // keep response lean
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Resume.countDocuments({ userId: req.user._id }),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        resumes,
        pagination: {
          total,
          page,
          limit,
          pages: Math.ceil(total / limit),
        },
      },
    });

  } catch (err) {
    next(err);
  }
};

// ── Get single resume ─────────────────────────────────────────────────────────
/**
 * GET /api/resume/:id
 * Returns full details of a single resume including extracted text and analyses.
 */
const getResumeById = async (req, res, next) => {
  try {
    const resume = await Resume.findOne({
      _id:    req.params.id,
      userId: req.user._id,
    });

    if (!resume) {
      return res.status(404).json({
        success: false,
        message: 'Resume not found.',
      });
    }

    return res.status(200).json({
      success: true,
      data: { resume },
    });

  } catch (err) {
    next(err);
  }
};

// ── Delete resume ─────────────────────────────────────────────────────────────
/**
 * DELETE /api/resume/:id
 * Soft-deletes a resume record and removes the file from disk.
 */
const deleteResume = async (req, res, next) => {
  try {
    const resume = await Resume.findOne({
      _id:    req.params.id,
      userId: req.user._id,
    });

    if (!resume) {
      return res.status(404).json({
        success: false,
        message: 'Resume not found.',
      });
    }

    // Soft delete in DB
    resume.isDeleted = true;
    await resume.save({ validateBeforeSave: false });

    // Remove physical file from disk
    deleteFile(resume.fileUrl);

    // Decrement user resume counter (floor at 0)
    await User.findByIdAndUpdate(req.user._id, {
      $inc: { resumeCount: -1 },
    });

    return res.status(200).json({
      success: true,
      message: 'Resume deleted successfully.',
    });

  } catch (err) {
    next(err);
  }
};

module.exports = { uploadResume, getUserResumes, getResumeById, deleteResume };