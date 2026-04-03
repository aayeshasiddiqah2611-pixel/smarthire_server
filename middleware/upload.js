/**
 * middleware/upload.js
 * Multer configuration for resume file uploads.
 * Accepts PDF and DOCX files only, enforces size limits.
 */

const multer = require('multer');
const path   = require('path');
const fs     = require('fs');
const { v4: uuidv4 } = require('uuid');

// Allowed MIME types
const ALLOWED_MIME_TYPES = {
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
};

// Max file size from env (default 5 MB)
const MAX_FILE_SIZE = (parseInt(process.env.MAX_FILE_SIZE_MB) || 5) * 1024 * 1024;

// ── Ensure upload directory exists ───────────────────────────────────────────
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// ── Disk storage configuration ────────────────────────────────────────────────
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    // Store files in uploads/<userId>/ sub-folder for organisation
    const userDir = path.join(UPLOAD_DIR, req.user.id.toString());
    if (!fs.existsSync(userDir)) {
      fs.mkdirSync(userDir, { recursive: true });
    }
    cb(null, userDir);
  },

  filename: (req, file, cb) => {
    const ext      = path.extname(file.originalname).toLowerCase();
    const safeName = `${uuidv4()}${ext}`;
    cb(null, safeName);
  },
});

// ── MIME type filter ──────────────────────────────────────────────────────────
const fileFilter = (req, file, cb) => {
  if (ALLOWED_MIME_TYPES[file.mimetype]) {
    cb(null, true);
  } else {
    cb(
      new multer.MulterError(
        'LIMIT_UNEXPECTED_FILE',
        'Only PDF and DOCX files are allowed.'
      ),
      false
    );
  }
};

// ── Multer instance ───────────────────────────────────────────────────────────
const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE,
    files:    1,  // one file per request
  },
});

// ── Error handler wrapper for Multer errors ───────────────────────────────────
/**
 * Wraps multer middleware so its errors are forwarded to Express error handler.
 */
const handleUpload = (req, res, next) => {
  const multerMiddleware = upload.single('resume');

  multerMiddleware(req, res, (err) => {
    if (!err) return next();

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({
          success: false,
          message: `File too large. Maximum allowed size is ${process.env.MAX_FILE_SIZE_MB || 5} MB.`,
        });
      }
      if (err.code === 'LIMIT_UNEXPECTED_FILE') {
        return res.status(415).json({
          success: false,
          message: err.field || 'Only PDF and DOCX files are allowed.',
        });
      }
      return res.status(400).json({ success: false, message: err.message });
    }

    // Unknown errors
    return res.status(500).json({ success: false, message: 'File upload failed.' });
  });
};

// ── Helper: delete a file from disk (for cleanup on error) ───────────────────
const deleteFile = (filePath) => {
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch (err) {
    console.error('Failed to delete file:', filePath, err.message);
  }
};

module.exports = { handleUpload, deleteFile, ALLOWED_MIME_TYPES };