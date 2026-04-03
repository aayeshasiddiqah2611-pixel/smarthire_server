/**
 * controllers/authController.js
 * Handles user registration, login, profile retrieval, and logout.
 */

const User                  = require('../models/User');
const { generateTokenResponse } = require('../utils/jwt');

// ── Register ──────────────────────────────────────────────────────────────────
/**
 * POST /api/auth/register
 * Creates a new user account.
 *
 * Body: { name, email, password }
 *
 * Response 201:
 * {
 *   success: true,
 *   message: "Account created successfully.",
 *   data: { token, expiresIn, user: { id, name, email, role, ... } }
 * }
 */
const register = async (req, res, next) => {
  try {
    const { name, email, password } = req.body;

    // Check for existing user (provides a nicer error than the DB unique index)
    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'An account with that email already exists.',
      });
    }

    // Create user — password hashing is handled by the pre-save hook in the model
    const user = await User.create({ name, email, password });

    const authData = generateTokenResponse(user);

    return res.status(201).json({
      success: true,
      message: 'Account created successfully.',
      data:    authData,
    });

  } catch (err) {
    next(err);
  }
};

// ── Login ─────────────────────────────────────────────────────────────────────
/**
 * POST /api/auth/login
 * Authenticates user and returns a JWT token.
 *
 * Body: { email, password }
 *
 * Response 200:
 * {
 *   success: true,
 *   message: "Login successful.",
 *   data: { token, expiresIn, user: { ... } }
 * }
 */
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    // Explicitly select password (it's excluded by default via `select: false`)
    const user = await User.findOne({ email }).select('+password');

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    if (!user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Your account has been deactivated. Please contact support.',
      });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    // Update lastLogin timestamp
    user.lastLogin = new Date();
    await user.save({ validateBeforeSave: false });

    const authData = generateTokenResponse(user);

    return res.status(200).json({
      success: true,
      message: 'Login successful.',
      data:    authData,
    });

  } catch (err) {
    next(err);
  }
};

// ── Get current user (me) ─────────────────────────────────────────────────────
/**
 * GET /api/auth/me
 * Returns the currently authenticated user's profile.
 * Requires: protect middleware
 *
 * Response 200:
 * {
 *   success: true,
 *   data: { user: { id, name, email, role, resumeCount, lastLogin, createdAt } }
 * }
 */
const getMe = async (req, res, next) => {
  try {
    // req.user is attached by the protect middleware
    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    return res.status(200).json({
      success: true,
      data: {
        user: {
          id:          user._id,
          name:        user.name,
          email:       user.email,
          role:        user.role,
          resumeCount: user.resumeCount,
          lastLogin:   user.lastLogin,
          createdAt:   user.createdAt,
        },
      },
    });
  } catch (err) {
    next(err);
  }
};

// ── Update profile ────────────────────────────────────────────────────────────
/**
 * PATCH /api/auth/me
 * Updates the current user's name or password.
 *
 * Body: { name?, currentPassword?, newPassword? }
 */
const updateMe = async (req, res, next) => {
  try {
    const { name, currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user._id).select('+password');

    if (name) {
      if (name.length < 2 || name.length > 80) {
        return res.status(422).json({ success: false, message: 'Name must be 2-80 characters.' });
      }
      user.name = name.trim();
    }

    // Change password flow
    if (newPassword) {
      if (!currentPassword) {
        return res.status(422).json({ success: false, message: 'Current password is required to set a new password.' });
      }
      const isMatch = await user.comparePassword(currentPassword);
      if (!isMatch) {
        return res.status(401).json({ success: false, message: 'Current password is incorrect.' });
      }
      if (newPassword.length < 8) {
        return res.status(422).json({ success: false, message: 'New password must be at least 8 characters.' });
      }
      user.password = newPassword;  // pre-save hook will hash it
    }

    await user.save();

    return res.status(200).json({
      success: true,
      message: 'Profile updated successfully.',
      data: {
        user: {
          id:    user._id,
          name:  user.name,
          email: user.email,
        },
      },
    });
  } catch (err) {
    next(err);
  }
};

// ── Logout (stateless — client drops the token) ───────────────────────────────
/**
 * POST /api/auth/logout
 * Since JWTs are stateless, logout is handled client-side.
 * This endpoint provides a consistent API surface.
 */
const logout = (req, res) => {
  return res.status(200).json({
    success: true,
    message: 'Logged out successfully. Please remove your token from storage.',
  });
};

module.exports = { register, login, getMe, updateMe, logout };