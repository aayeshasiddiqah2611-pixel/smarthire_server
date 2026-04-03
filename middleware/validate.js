/**
 * middleware/validate.js
 * Reusable validation chains using express-validator.
 */

const { body, validationResult } = require('express-validator');

/**
 * runValidation — runs after a chain of check() calls.
 * Returns 422 with structured errors if any check fails.
 */
const runValidation = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({
      success: false,
      message: 'Validation failed.',
      errors:  errors.array().map((e) => ({
        field:   e.path,
        message: e.msg,
      })),
    });
  }
  next();
};

// ── Auth validation chains ────────────────────────────────────────────────────
const validateRegister = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Name is required.')
    .isLength({ min: 2, max: 80 })
    .withMessage('Name must be between 2 and 80 characters.'),

  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email is required.')
    .isEmail()
    .withMessage('Please enter a valid email address.')
    .normalizeEmail(),

  body('password')
    .notEmpty()
    .withMessage('Password is required.')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters.')
    .matches(/[A-Z]/)
    .withMessage('Password must contain at least one uppercase letter.')
    .matches(/[0-9]/)
    .withMessage('Password must contain at least one number.'),

  runValidation,
];

const validateLogin = [
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email is required.')
    .isEmail()
    .withMessage('Please enter a valid email address.')
    .normalizeEmail(),

  body('password')
    .notEmpty()
    .withMessage('Password is required.'),

  runValidation,
];

// ── Analyze validation chain ──────────────────────────────────────────────────
const validateAnalyze = [
  body('resumeText')
    .trim()
    .notEmpty()
    .withMessage('Resume text is required.')
    .isLength({ min: 50 })
    .withMessage('Resume text is too short. Please provide at least 50 characters.'),

  body('jobDescription')
    .trim()
    .notEmpty()
    .withMessage('Job description is required.')
    .isLength({ min: 20 })
    .withMessage('Job description is too short. Please provide at least 20 characters.'),

  runValidation,
];

module.exports = {
  runValidation,
  validateRegister,
  validateLogin,
  validateAnalyze,
};