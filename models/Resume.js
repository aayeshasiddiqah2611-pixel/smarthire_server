/**
 * models/Resume.js
 * Mongoose schema & model for uploaded resumes.
 */

const mongoose = require('mongoose');

// ── Sub-schema: AI analysis result ───────────────────────────────────────────
const AnalysisSchema = new mongoose.Schema(
  {
    jobDescription: {
      type:    String,
      default: '',
    },
    skillsDetected: {
      type:    [String],
      default: [],
    },
    missingSkills: {
      type:    [String],
      default: [],
    },
    matchPercentage: {
      type: Number,
      min:  0,
      max:  100,
    },
    suggestions: {
      type:    [String],
      default: [],
    },
    overallFeedback: {
      type:    String,
      default: '',
    },
    analyzedAt: {
      type:    Date,
      default: Date.now,
    },
  },
  { _id: false }  // embedded document — no separate _id needed
);

// ── Main Resume schema ────────────────────────────────────────────────────────
const ResumeSchema = new mongoose.Schema(
  {
    userId: {
      type:     mongoose.Schema.Types.ObjectId,
      ref:      'User',
      required: [true, 'User ID is required'],
      index:    true,
    },

    // Original uploaded filename
    originalName: {
      type:     String,
      required: true,
      trim:     true,
    },

    // Server-side storage path (relative to project root)
    fileUrl: {
      type:     String,
      required: [true, 'File URL is required'],
    },

    // File metadata
    fileType: {
      type:    String,
      enum:    ['pdf', 'docx'],
      required: true,
    },

    fileSize: {
      type: Number,  // bytes
    },

    // Parsed text content extracted from the file
    extractedText: {
      type:    String,
      default: '',
    },

    // Whether parsing succeeded
    parsedSuccessfully: {
      type:    Boolean,
      default: false,
    },

    // Array of analysis results (one per job description tested)
    analyses: {
      type:    [AnalysisSchema],
      default: [],
    },

    // Soft-delete flag
    isDeleted: {
      type:    Boolean,
      default: false,
      select:  false,
    },
  },
  {
    timestamps: true,
  }
);

// ── Indexes ──────────────────────────────────────────────────────────────────
ResumeSchema.index({ userId: 1, createdAt: -1 });
ResumeSchema.index({ userId: 1, isDeleted: 1 });

// ── Query helper: exclude soft-deleted docs by default ───────────────────────
ResumeSchema.pre(/^find/, function (next) {
  // Only add the filter if the query isn't explicitly asking for deleted
  if (!this.getQuery().isDeleted) {
    this.where({ isDeleted: { $ne: true } });
  }
  next();
});

// ── Virtual: count of analyses run on this resume ────────────────────────────
ResumeSchema.virtual('analysisCount').get(function () {
  return this.analyses.length;
});

module.exports = mongoose.model('Resume', ResumeSchema);