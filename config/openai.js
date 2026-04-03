/**
 * config/openai.js
 * Initializes and exports a shared OpenAI client instance.
 */

const OpenAI = require('openai');

let openaiClient = null;

/**
 * Returns a singleton OpenAI client.
 * Throws if OPENAI_API_KEY is not set.
 */
const getOpenAIClient = () => {
  if (!openaiClient) {
    if (!process.env.OPENAI_API_KEY) {
      throw new Error('OPENAI_API_KEY is not defined in environment variables.');
    }
    openaiClient = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });
  }
  return openaiClient;
};

module.exports = { getOpenAIClient };