// Checks the question before we spend an AI request on it.

import { AppError } from '../utils/AppError.js';
import { LEVELS, SUBJECTS } from '../config/systemPrompt.js';

const MIN_LENGTH = 3;

// Optional AI provider/model selection (both or neither; the controller
// checks the pair against the verified catalogue).
function readSelectionField(value) {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string') {
    throw new AppError(400, 'INVALID_MODEL_SELECTION', 'AI provider and model must be text.');
  }
  const trimmed = value.trim();
  // Cloudflare model IDs start with "@cf/", so allow a leading "@" too.
  if (trimmed.length > 100 || !/^[A-Za-z0-9@][A-Za-z0-9._\-/:@~]*$/.test(trimmed)) {
    throw new AppError(400, 'INVALID_MODEL_SELECTION', 'AI provider and model must be text.');
  }
  return trimmed;
}

export function createQuestionValidator({ maxQuestionLength }) {
  return function validateQuestion(req, res, next) {
    const body = req.body ?? {};

    if (body.question === undefined || body.question === null) {
      throw new AppError(400, 'EMPTY_QUESTION', 'Type a question first.');
    }
    if (typeof body.question !== 'string') {
      throw new AppError(400, 'INVALID_QUESTION', 'The question must be text.');
    }

    // Remove invisible control characters, then spaces at both ends.
    const question = body.question.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim();

    if (question.length === 0) {
      throw new AppError(400, 'EMPTY_QUESTION', 'Type a question first.');
    }
    if (question.length < MIN_LENGTH) {
      throw new AppError(400, 'QUESTION_TOO_SHORT', 'Add a little more detail so StudyMate can help.');
    }
    if (question.length > maxQuestionLength) {
      throw new AppError(400, 'QUESTION_TOO_LONG', `Questions can be up to ${maxQuestionLength} characters. Yours has ${question.length}.`);
    }

    let level;
    if (body.level !== undefined && body.level !== null && body.level !== '') {
      if (typeof body.level !== 'string' || !Object.hasOwn(LEVELS, body.level)) {
        throw new AppError(400, 'INVALID_LEVEL', `Level must be one of: ${Object.keys(LEVELS).join(', ')}.`);
      }
      level = body.level;
    }

    let subject;
    if (body.subject !== undefined && body.subject !== null && body.subject !== '') {
      if (typeof body.subject !== 'string' || !Object.hasOwn(SUBJECTS, body.subject)) {
        throw new AppError(400, 'INVALID_SUBJECT', `Subject must be one of: ${Object.keys(SUBJECTS).join(', ')}.`);
      }
      subject = body.subject;
    }

    const provider = readSelectionField(body.provider);
    const model = readSelectionField(body.model);

    req.validated = { question, level, subject, provider, model };
    next();
  };
}
