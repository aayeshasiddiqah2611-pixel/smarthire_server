/**
 * routes/auth.js
 * Authentication routes.
 *
 * Public:
 *   POST /api/auth/register
 *   POST /api/auth/login
 *
 * Protected (requires JWT):
 *   GET    /api/auth/me
 *   PATCH  /api/auth/me
 *   POST   /api/auth/logout
 */

const express = require('express');
const router  = express.Router();

const {
  register,
  login,
  getMe,
  updateMe,
  logout,
} = require('../controllers/authController');

const { protect }                     = require('../middleware/auth');
const { validateRegister, validateLogin } = require('../middleware/validate');

// ── Public routes ─────────────────────────────────────────────────────────────
router.post('/register', validateRegister, register);
router.post('/login',    validateLogin,    login);

// ── Protected routes ──────────────────────────────────────────────────────────
router.get('/me',    protect, getMe);
router.patch('/me',  protect, updateMe);
router.post('/logout', protect, logout);

module.exports = router;