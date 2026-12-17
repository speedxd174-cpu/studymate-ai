// An error we expect and know how to explain.
//
//   status   the HTTP status code sent to the website (400, 429, 503, ...)
//   code     a short machine-readable name, e.g. "EMPTY_QUESTION"
//   message  a friendly sentence that is safe to show to a student
//   hint     extra detail for the developer. It is printed in the backend
//            terminal, and only sent to the website outside production.

export class AppError extends Error {
  constructor(status, code, message, { hint, retryAfterSeconds } = {}) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.hint = hint;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}
