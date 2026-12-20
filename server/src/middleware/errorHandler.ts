import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { IS_PROD } from '../config.js';
import { HttpError } from '../utils/http.js';

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    error: 'not_found',
    message: `No API route matches ${req.method} ${req.originalUrl}`,
  });
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'validation_error',
      message: 'Please correct the highlighted fields.',
      fields: err.issues.map((issue) => ({
        field: issue.path.join('.') || '_form',
        message: issue.message,
      })),
    });
    return;
  }

  if (err instanceof HttpError) {
    res.status(err.status).json({
      error: err.code,
      message: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
    return;
  }

  const message = err instanceof Error ? err.message : 'Unexpected server error';
  console.error('[error]', err);
  res.status(500).json({
    error: 'server_error',
    message: IS_PROD ? 'An unexpected server error occurred.' : message,
  });
}
