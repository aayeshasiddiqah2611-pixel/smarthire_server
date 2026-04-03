/**
 * utils/jwt.js
 * Helpers for signing and verifying JWT tokens.
 */

const jwt = require('jsonwebtoken');

/**
 * generateToken — signs a JWT for the given user ID.
 * @param {string} userId - MongoDB ObjectId of the user
 * @returns {string} signed JWT token
 */
const generateToken = (userId) => {
  return jwt.sign(
    { id: userId },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
};

/**
 * verifyToken — verifies and decodes a JWT.
 * @param {string} token
 * @returns {object} decoded payload
 */
const verifyToken = (token) => {
  return jwt.verify(token, process.env.JWT_SECRET);
};

/**
 * generateTokenResponse — builds a standard auth response object.
 * @param {object} user - Mongoose user document
 * @returns {object} { token, user: safeUser }
 */
const generateTokenResponse = (user) => {
  const token = generateToken(user._id);
  return {
    token,
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
    user: {
      id:          user._id,
      name:        user.name,
      email:       user.email,
      role:        user.role,
      resumeCount: user.resumeCount,
      createdAt:   user.createdAt,
    },
  };
};

module.exports = { generateToken, verifyToken, generateTokenResponse };