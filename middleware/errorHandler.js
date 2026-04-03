/**
 * middleware/errorHandler.js
 * Centralized error handling for all Express routes.
 * Must be registered LAST in the middleware chain in server.js.
 */

const { NODE_ENV } = process.env;

/**
 * notFound — catches requests to undefined routes (404).
 */
const notFound = (req, res, next) => {
  const err    = new Error(`Route not found: ${req.method} ${req.originalUrl}`);
  err.status   = 404;
  next(err);
};

/**
 * errorHandler — converts any thrown error into a consistent JSON response.
 */
const errorHandler = (err, req, res, next) => {
  // Default to 500 if status not set
  let statusCode = err.status || err.statusCode || 500;
  let message    = err.message || 'Internal Server Error';
  let errors     = null;

  // ── Mongoose: duplicate key (e.g. unique email) ──────────────────────────
  if (err.code === 11000) {
    statusCode = 409;
    const field = Object.keys(err.keyPattern || {})[0] || 'field';
    message = `An account with that ${field} already exists.`;
  }

  // ── Mongoose: validation error ────────────────────────────────────────────
  if (err.name === 'ValidationError') {
    statusCode = 422;
    message    = 'Validation failed.';
    errors     = Object.values(err.errors).map((e) => ({
      field:   e.path,
      message: e.message,
    }));
  }

  // ── Mongoose: bad ObjectId ────────────────────────────────────────────────
  if (err.name === 'CastError') {
    statusCode = 400;
    message    = `Invalid value for field: ${err.path}`;
  }

  // ── JWT errors ────────────────────────────────────────────────────────────
  if (err.name === 'JsonWebTokenError')  { statusCode = 401; message = 'Invalid token.'; }
  if (err.name === 'TokenExpiredError')  { statusCode = 401; message = 'Token expired.'; }

  // ── Build response payload ─────────────────────────────────────────────────
  const payload = {
    success:   false,
    message,
    ...(errors && { errors }),
    // Include stack trace only in development
    ...(NODE_ENV === 'development' && { stack: err.stack }),
  };

  // Log server-side errors (not client errors)
  if (statusCode >= 500) {
    console.error(`[${new Date().toISOString()}] 500 ERROR:`, err);
  }

  res.status(statusCode).json(payload);
};

module.exports = { notFound, errorHandler };