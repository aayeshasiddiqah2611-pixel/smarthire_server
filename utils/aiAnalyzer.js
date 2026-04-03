/**
 * utils/aiAnalyzer.js
 * Builds OpenAI prompts and parses structured AI responses for resume analysis.
 */

const { getOpenAIClient } = require('../config/openai');

// Default model from env (falls back to gpt-4o-mini for cost efficiency)
const AI_MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';

/**
 * SYSTEM_PROMPT — instructs the model to act as an expert HR analyst
 * and return a strict JSON object (no markdown, no extra text).
 */
const SYSTEM_PROMPT = `You are SmartHire, an expert AI recruitment analyst with 15+ years of HR experience.
Your job is to analyze resumes against job descriptions and provide precise, actionable feedback.

You MUST respond with ONLY a valid JSON object — no markdown code blocks, no extra text, no explanations outside the JSON.

The JSON must follow this exact schema:
{
  "skillsDetected": ["skill1", "skill2"],
  "missingSkills": ["skill1", "skill2"],
  "matchPercentage": 78,
  "suggestions": ["suggestion1", "suggestion2", "suggestion3"],
  "overallFeedback": "2-3 sentence summary of the candidate's fit",
  "strengthAreas": ["area1", "area2"],
  "experienceLevel": "junior|mid|senior|lead|executive",
  "keywordDensity": "low|medium|high"
}

Rules:
- matchPercentage must be an integer between 0 and 100
- skillsDetected: all technical and soft skills found in the resume (max 20)
- missingSkills: important skills in the job description not found in resume (max 15)
- suggestions: specific, actionable improvements the candidate should make (3-6 items)
- overallFeedback: balanced, professional, constructive tone
- strengthAreas: top 2-4 areas where the candidate excels relative to the role
- experienceLevel: your best estimate of the candidate's seniority level
- keywordDensity: how well the resume uses relevant ATS keywords from the job description`;

/**
 * buildUserPrompt — formats the resume + JD into the user message.
 */
const buildUserPrompt = (resumeText, jobDescription) => `
RESUME:
${resumeText}

---

JOB DESCRIPTION:
${jobDescription}

---

Analyze this resume against the job description and return the JSON analysis.`;

/**
 * analyzeResume — calls OpenAI and returns the parsed analysis object.
 *
 * @param {string} resumeText      - Extracted resume text
 * @param {string} jobDescription  - Target job description
 * @returns {Promise<object>}      - Structured analysis result
 */
const analyzeResume = async (resumeText, jobDescription) => {
  if (!process.env.OPENAI_API_KEY || process.env.OPENAI_API_KEY.trim() === '') {
    console.warn('[aiAnalyzer] OPENAI_API_KEY is missing. Returning mock data.');
    return {
      skillsDetected: ["JavaScript", "React", "Node.js", "Project Management"],
      missingSkills: ["Python", "Docker"],
      matchPercentage: 85,
      suggestions: [
        "Add more quantifiable achievements in your work experience.",
        "Include a clear summary section at the top."
      ],
      overallFeedback: "The candidate has a solid foundation for the role, especially in frontend technologies.",
      strengthAreas: ["Web Development", "UI/UX understanding"],
      experienceLevel: "mid",
      keywordDensity: "medium",
      tokensUsed: 0,
      model: "mock-model"
    };
  }

  const client = getOpenAIClient();

  const response = await client.chat.completions.create({
    model:       AI_MODEL,
    temperature: 0.3,   // low temperature for consistent, structured output
    max_tokens:  1500,
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user',   content: buildUserPrompt(resumeText, jobDescription) },
    ],
    response_format: { type: 'json_object' },  // force JSON mode
  });

  const rawContent = response.choices[0]?.message?.content;

  if (!rawContent) {
    throw new Error('OpenAI returned an empty response.');
  }

  // Parse and validate the JSON response
  const analysis = parseAIResponse(rawContent);

  return {
    ...analysis,
    tokensUsed: response.usage?.total_tokens || 0,
    model:      AI_MODEL,
  };
};

/**
 * parseAIResponse — safely parses the AI JSON string and validates required fields.
 */
const parseAIResponse = (rawContent) => {
  let parsed;

  try {
    parsed = JSON.parse(rawContent);
  } catch {
    // Try to extract JSON if wrapped in markdown code blocks
    const jsonMatch = rawContent.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch) {
      try {
        parsed = JSON.parse(jsonMatch[1].trim());
      } catch {
        throw new Error('Failed to parse AI response as JSON.');
      }
    } else {
      throw new Error('AI response was not valid JSON.');
    }
  }

  // Validate and sanitize required fields
  return {
    skillsDetected:   Array.isArray(parsed.skillsDetected)  ? parsed.skillsDetected  : [],
    missingSkills:    Array.isArray(parsed.missingSkills)    ? parsed.missingSkills   : [],
    matchPercentage:  validatePercentage(parsed.matchPercentage),
    suggestions:      Array.isArray(parsed.suggestions)      ? parsed.suggestions     : [],
    overallFeedback:  typeof parsed.overallFeedback === 'string' ? parsed.overallFeedback : '',
    strengthAreas:    Array.isArray(parsed.strengthAreas)    ? parsed.strengthAreas   : [],
    experienceLevel:  parsed.experienceLevel || 'unknown',
    keywordDensity:   parsed.keywordDensity  || 'medium',
  };
};

const validatePercentage = (value) => {
  const num = parseInt(value, 10);
  if (isNaN(num)) return 0;
  return Math.min(100, Math.max(0, num));
};

module.exports = { analyzeResume };