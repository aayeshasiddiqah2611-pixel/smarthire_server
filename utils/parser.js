/**
 * utils/parser.js
 * Extracts plain text from uploaded PDF and DOCX resume files.
 */

const fs      = require('fs');
const path    = require('path');
const pdfParse = require('pdf-parse');
const mammoth  = require('mammoth');

/**
 * parseResume — reads a file from disk and extracts its text content.
 *
 * @param {string} filePath  - Absolute path to the uploaded file
 * @param {string} fileType  - 'pdf' or 'docx'
 * @returns {Promise<{ text: string, wordCount: number }>}
 */
const parseResume = async (filePath, fileType) => {
  if (!fs.existsSync(filePath)) {
    throw new Error(`File not found at path: ${filePath}`);
  }

  const buffer = fs.readFileSync(filePath);
  let text = '';

  if (fileType === 'pdf') {
    // ── PDF parsing ──────────────────────────────────────────────────────────
    const data = await pdfParse(buffer, {
      // Limit to first 50 pages to avoid massive files
      max: 50,
    });
    text = data.text || '';

  } else if (fileType === 'docx') {
    // ── DOCX parsing ─────────────────────────────────────────────────────────
    const result = await mammoth.extractRawText({ buffer });
    text = result.value || '';

    if (result.messages.length > 0) {
      console.warn('[parser] mammoth warnings:', result.messages);
    }

  } else {
    throw new Error(`Unsupported file type: ${fileType}. Expected 'pdf' or 'docx'.`);
  }

  // ── Post-process: normalize whitespace ────────────────────────────────────
  text = text
    .replace(/\r\n/g, '\n')       // normalize line endings
    .replace(/[ \t]+/g, ' ')      // collapse horizontal whitespace
    .replace(/\n{3,}/g, '\n\n')   // max two consecutive blank lines
    .trim();

  const wordCount = text.split(/\s+/).filter(Boolean).length;

  return { text, wordCount };
};

/**
 * sanitizeText — trims extracted text to a safe length for AI prompts.
 * OpenAI gpt-4o-mini supports ~128k tokens; we cap resume text at ~6000 words.
 *
 * @param {string} text
 * @param {number} maxWords
 * @returns {string}
 */
const sanitizeText = (text, maxWords = 6000) => {
  const words = text.split(/\s+/);
  if (words.length <= maxWords) return text;
  return words.slice(0, maxWords).join(' ') + '\n\n[... truncated for analysis ...]';
};

module.exports = { parseResume, sanitizeText };