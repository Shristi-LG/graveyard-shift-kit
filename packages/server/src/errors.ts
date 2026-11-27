import { QueueFullError } from '@gsk/core';
import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export const notFound = (what: string) =>
  new HttpError(404, 'NOT_FOUND', `${what} not found`);

/** Keeps every error in the same JSON shape and never leaks stack traces. */
export const handleError: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) return next(err);

  let error: HttpError;
  if (err instanceof HttpError) {
    error = err;
  } else if (err instanceof ZodError) {
    const issue = err.issues[0];
    const path = issue?.path.join('.');
    error = new HttpError(
      400,
      'INVALID_INPUT',
      `${path ? `${path}: ` : ''}${issue?.message ?? 'Invalid input'}`,
    );
  } else if (err instanceof QueueFullError) {
    error = new HttpError(503, 'QUEUE_FULL', err.message);
  } else if (typeof err?.status === 'number' && err.status < 500) {
    error = new HttpError(err.status, 'BAD_REQUEST', 'The request could not be read');
  } else {
    console.error(err);
    error = new HttpError(500, 'INTERNAL', 'Something went wrong');
  }

  res.status(error.status).json({
    error: { code: error.code, message: error.message },
  });
};
